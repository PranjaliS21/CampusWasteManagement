from flask import Blueprint, jsonify, request
from models import db, Notification
from routes.auth import token_required

notifications_bp = Blueprint('notifications', __name__, url_prefix='/api/notifications')


@notifications_bp.route('', methods=['GET'])
@token_required()
def get_notifications():
    user = request.current_user
    if user.role in ('admin', 'super_admin'):
        query = Notification.query.filter(
            (Notification.user_id == user.id) | (Notification.user_id.is_(None))
        )
    else:
        query = Notification.query.filter(Notification.user_id == user.id)

    notifications = query.order_by(Notification.created_at.desc()).limit(50).all()
    return jsonify({'notifications': [n.to_dict() for n in notifications]}), 200


@notifications_bp.route('/<int:notif_id>/read', methods=['PATCH'])
@token_required()
def mark_read(notif_id):
    user = request.current_user
    notif = db.session.get(Notification, notif_id)
    if not notif:
        return jsonify({'error': 'Notification not found'}), 404

    if notif.user_id is not None and notif.user_id != user.id and user.role not in ('admin', 'super_admin'):
        return jsonify({'error': 'Access forbidden.'}), 403
    if notif.user_id is None and user.role not in ('admin', 'super_admin'):
        return jsonify({'error': 'Access forbidden.'}), 403

    notif.is_read = True
    db.session.commit()
    return jsonify({'message': 'Notification marked as read', 'notification': notif.to_dict()}), 200


@notifications_bp.route('/mark-all-read', methods=['POST'])
@token_required()
def mark_all_read():
    user = request.current_user
    if user.role in ('admin', 'super_admin'):
        Notification.query.filter(
            (Notification.user_id == user.id) | (Notification.user_id.is_(None))
        ).update({Notification.is_read: True}, synchronize_session=False)
    else:
        Notification.query.filter(
            Notification.user_id == user.id
        ).update({Notification.is_read: True}, synchronize_session=False)
    db.session.commit()
    return jsonify({'message': 'All notifications marked as read'}), 200
