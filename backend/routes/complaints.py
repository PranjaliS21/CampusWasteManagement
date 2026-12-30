from datetime import datetime, timezone
from flask import Blueprint, request, jsonify
from models import db, Complaint, ComplaintHistory, MaintenanceTask, MaintenanceStaff, User
from routes.auth import token_required
from services.notifications import notify_user, notify_admins
from services.priority import recommend_priority, validate_priority, VALID_PRIORITIES
from services.locations import (
    CAMPUS_LOCATIONS,
    CUSTOM_LOCATION,
    is_valid_location,
    resolve_canonical_location,
)

complaints_bp = Blueprint('complaints', __name__, url_prefix='/api/complaints')

VALID_CATEGORIES = {'Waste', 'Furniture', 'Electrical', 'Plumbing', 'Infrastructure', 'Other'}
VALID_STATUSES = {
    'Submitted',
    'Under Review',
    'Approved',
    'Assigned',
    'Not Yet Started',
    'In Progress',
    'Pending',
    'Awaiting Admin Verification',
    'Resolved',
    'Rejected'
}

PRIORITY_RANK = {'Low': 1, 'Moderate': 2, 'Medium': 2, 'High': 3, 'Critical': 4}
VALID_SORT_FIELDS = {'location', 'reported_at', 'priority'}
VALID_SORT_ORDERS = {'asc', 'desc'}


def _staff_visible_complaints(user):
    """Complaints that have a maintenance task assigned to this staff user's profile."""
    profile = MaintenanceStaff.query.filter_by(user_id=user.id).first()
    if not profile:
        return Complaint.query.filter(db.false())
    return Complaint.query.join(
        MaintenanceTask, MaintenanceTask.complaint_id == Complaint.id
    ).filter(MaintenanceTask.staff_id == profile.id)


def _location_display_expr():
    return db.case(
        (db.and_(Complaint.is_manual_address == True, Complaint.address_building.isnot(None)),
         'Manual Address — ' + Complaint.address_building),
        (db.and_(Complaint.location == CUSTOM_LOCATION, Complaint.custom_location.isnot(None)),
         'Other — ' + Complaint.custom_location),
        else_=Complaint.location
    )


def _generate_next_complaint_id():
    all_ids = [r[0] for r in db.session.query(Complaint.id).all()]
    max_num = 0
    for cid in all_ids:
        if cid and cid.startswith('CW'):
            try:
                num = int(cid[2:])
                if num > max_num:
                    max_num = num
            except ValueError:
                pass
    return f"CW{max_num + 1:03d}"


@complaints_bp.route('', methods=['GET'])
@token_required()
def get_complaints():
    category = request.args.get('category')
    status = request.args.get('status')
    priority = request.args.get('priority')
    location = request.args.get('location')
    search = request.args.get('search', '').strip()
    sort_by = request.args.get('sort_by', 'reported_at')
    sort_order = request.args.get('sort_order', 'desc')

    if category and category != 'All' and category not in VALID_CATEGORIES:
        return jsonify({'error': f'Invalid category filter. Allowed: {sorted(VALID_CATEGORIES)}'}), 400
    if status and status != 'All' and status not in VALID_STATUSES:
        return jsonify({'error': f'Invalid status filter. Allowed: {sorted(VALID_STATUSES)}'}), 400
    if priority and priority != 'All' and priority not in VALID_PRIORITIES:
        return jsonify({'error': f'Invalid priority filter. Allowed: {sorted(VALID_PRIORITIES)}'}), 400
    if location and location != 'All' and not is_valid_location(location):
        return jsonify({'error': f'Invalid location filter. Allowed: {CAMPUS_LOCATIONS}'}), 400
    if sort_by not in VALID_SORT_FIELDS:
        return jsonify({'error': f'Invalid sort_by. Allowed: {sorted(VALID_SORT_FIELDS)}'}), 400
    if sort_order not in VALID_SORT_ORDERS:
        return jsonify({'error': f'Invalid sort_order. Allowed: {sorted(VALID_SORT_ORDERS)}'}), 400

    user = request.current_user

    if user.role == 'student':
        query = Complaint.query.filter(Complaint.user_id == user.id)
    elif user.role == 'staff':
        query = _staff_visible_complaints(user)
    else:
        query = Complaint.query

    if category and category != 'All':
        query = query.filter(Complaint.category == category)
    if status and status != 'All':
        query = query.filter(Complaint.status == status)
    if priority and priority != 'All':
        query = query.filter(Complaint.priority == priority)
    if location and location != 'All':
        query = query.filter(Complaint.location == location)
    if search:
        like = f'%{search}%'
        query = query.filter(
            (Complaint.id.ilike(like)) |
            (Complaint.title.ilike(like)) |
            (Complaint.location.ilike(like)) |
            (Complaint.custom_location.ilike(like)) |
            (Complaint.description.ilike(like)) |
            (Complaint.address_building.ilike(like)) |
            (Complaint.address_floor.ilike(like)) |
            (Complaint.address_room.ilike(like)) |
            (Complaint.address_landmark.ilike(like)) |
            (Complaint.address_directions.ilike(like))
        )

    total_count = query.count()

    loc_expr = _location_display_expr()
    if sort_by == 'location':
        order_col = loc_expr.asc() if sort_order == 'asc' else loc_expr.desc()
    elif sort_by == 'priority':
        rank = db.case(PRIORITY_RANK, value=Complaint.priority, else_=0)
        order_col = rank.asc() if sort_order == 'asc' else rank.desc()
    else:
        order_col = Complaint.created_at.asc() if sort_order == 'asc' else Complaint.created_at.desc()

    complaints = query.order_by(order_col).all()
    return jsonify({
        'complaints': [c.to_dict() for c in complaints],
        'total_count': total_count
    }), 200


@complaints_bp.route('/<complaint_id>', methods=['GET'])
@token_required()
def get_complaint(complaint_id):
    user = request.current_user
    complaint = db.session.get(Complaint, complaint_id)
    if not complaint:
        return jsonify({'error': f'Complaint {complaint_id} not found'}), 404

    if user.role == 'student' and complaint.user_id != user.id:
        return jsonify({'error': 'Access forbidden: you can only view your own complaints.'}), 403
    if user.role == 'staff':
        profile = MaintenanceStaff.query.filter_by(user_id=user.id).first()
        assigned_ids = {t.complaint_id for t in profile.tasks} if profile else set()
        if complaint.id not in assigned_ids:
            return jsonify({'error': 'Access forbidden: this complaint is not assigned to you.'}), 403

    res = complaint.to_dict()
    res['history'] = [h.to_dict() for h in complaint.history.all()]
    return jsonify({'complaint': res}), 200


@complaints_bp.route('', methods=['POST'])
@token_required()
def create_complaint():
    data = request.get_json() or {}
    user = request.current_user

    title = (data.get('title') or '').strip()
    category = (data.get('category') or 'Furniture').strip()
    location = (data.get('location') or '').strip()
    custom_location = (data.get('custom_location') or '').strip()
    description = (data.get('description') or '').strip()

    is_manual_address = bool(data.get('is_manual_address', False))
    address_building = (data.get('address_building') or '').strip()
    address_floor = (data.get('address_floor') or '').strip()
    address_room = (data.get('address_room') or '').strip()
    address_landmark = (data.get('address_landmark') or '').strip()
    address_directions = (data.get('address_directions') or '').strip()

    if is_manual_address:
        if not title or not description:
            return jsonify({'error': 'Title and description are required fields.'}), 400
        if not address_building:
            return jsonify({'error': 'Building / Block is required for manual address entry.'}), 400
        if not address_floor:
            return jsonify({'error': 'Floor is required for manual address entry.'}), 400
        if not address_landmark:
            return jsonify({'error': 'Specific Area / Landmark is required for manual address entry.'}), 400

        location = resolve_canonical_location(address_building)
        custom_location = address_building
    else:
        if not title or not location or not description:
            return jsonify({'error': 'Title, location, and description are required fields.'}), 400

        if not is_valid_location(location):
            return jsonify({'error': f'Invalid location. Allowed: {CAMPUS_LOCATIONS}'}), 400

        if location == CUSTOM_LOCATION and not custom_location:
            return jsonify({'error': 'Specify Location is required when the location is "Other".'}), 400

    if category not in VALID_CATEGORIES:
        return jsonify({'error': f'Invalid category. Allowed: {list(VALID_CATEGORIES)}'}), 400

    # Only admins / super_admin may file on behalf of someone else
    user_id = user.id
    if user.role in ('admin', 'super_admin') and data.get('user_id'):
        requested = db.session.get(User, data['user_id'])
        if requested:
            user_id = requested.id

    recom = recommend_priority(title, description, category)
    if user.role in ('admin', 'super_admin') and data.get('priority') and validate_priority(data.get('priority')):
        priority = data.get('priority')
    else:
        # Students cannot manipulate priority or verification status on submission
        priority = data.get('priority') if (data.get('priority') and validate_priority(data.get('priority')) and user.role != 'student') else recom['priority']

    complaint_id = _generate_next_complaint_id()
    photo_url = data.get('photo_url') or data.get('photo_filename') or None

    try:
        new_complaint = Complaint(
            id=complaint_id,
            user_id=user_id,
            category=category,
            title=title,
            description=description,
            location=location,
            custom_location=custom_location if (location == CUSTOM_LOCATION or is_manual_address) else None,
            is_manual_address=is_manual_address,
            address_building=address_building if is_manual_address else None,
            address_floor=address_floor if is_manual_address else None,
            address_room=address_room if is_manual_address else None,
            address_landmark=address_landmark if is_manual_address else None,
            address_directions=address_directions if is_manual_address else None,
            priority=priority,
            status='Submitted',
            verification_status='Submitted',
            photo_url=photo_url
        )
        db.session.add(new_complaint)

        history = ComplaintHistory(
            complaint_id=complaint_id,
            changed_by_user_id=user.id,
            action='Submitted',
            new_status='Submitted',
            remarks=f"Logged via portal. Recommended Priority: {recom['priority']} ({recom['reason']})"
        )
        db.session.add(history)

        disp_loc = new_complaint.to_dict().get('location_display') or location
        notify_user(
            user_id,
            f"Complaint {complaint_id} Submitted",
            f"Your complaint '{title}' at {disp_loc} has been registered (ID: {complaint_id}) and is awaiting Admin verification.",
            'info',
            complaint_id=complaint_id
        )
        notify_admins(
            "Critical Hazard Alert" if priority == 'Critical' else f"New Complaint {complaint_id}",
            f"New {priority}-priority complaint {complaint_id} ({category}) logged at {disp_loc}: {title}",
            'alert' if priority in ('Critical', 'High') else 'info',
            complaint_id=complaint_id
        )

        db.session.commit()

        return jsonify({
            'message': 'Complaint registered successfully',
            'complaint': new_complaint.to_dict(),
            'recommendation': recom
        }), 201

    except Exception as e:
        db.session.rollback()
        return jsonify({'error': f'Failed to create complaint: {str(e)}'}), 500


@complaints_bp.route('/<complaint_id>/priority', methods=['PATCH'])
@token_required(allowed_roles=['admin'])
def update_priority(complaint_id):
    complaint = db.session.get(Complaint, complaint_id)
    if not complaint:
        return jsonify({'error': 'Complaint not found'}), 404

    data = request.get_json() or {}
    new_priority = data.get('priority')
    remarks = (data.get('remarks') or 'Priority adjusted by administrator.').strip()

    if not validate_priority(new_priority):
        return jsonify({'error': f'Invalid priority. Allowed: {sorted(VALID_PRIORITIES)}'}), 400

    old_priority = complaint.priority
    complaint.priority = new_priority

    history = ComplaintHistory(
        complaint_id=complaint.id,
        changed_by_user_id=request.current_user.id,
        action='Priority Updated',
        remarks=f"Priority changed from {old_priority} to {new_priority}. Reason: {remarks}"
    )
    db.session.add(history)
    db.session.commit()

    return jsonify({'message': 'Priority updated', 'complaint': complaint.to_dict()}), 200


@complaints_bp.route('/<complaint_id>/status', methods=['PATCH'])
@token_required(allowed_roles=['admin', 'staff'])
def update_status(complaint_id):
    complaint = db.session.get(Complaint, complaint_id)
    if not complaint:
        return jsonify({'error': 'Complaint not found'}), 404

    user = request.current_user
    data = request.get_json() or {}
    new_status = data.get('status')
    remarks = (data.get('remarks') or '').strip()

    if new_status not in VALID_STATUSES:
        return jsonify({'error': f'Invalid status. Allowed: {sorted(VALID_STATUSES)}'}), 400

    if user.role == 'staff':
        profile = MaintenanceStaff.query.filter_by(user_id=user.id).first()
        assigned_ids = {t.complaint_id for t in profile.tasks} if profile else set()
        if complaint.id not in assigned_ids:
            return jsonify({'error': 'Access forbidden: this complaint is not assigned to you.'}), 403
        if new_status not in ('Not Yet Started', 'In Progress', 'Pending', 'Resolved', 'Awaiting Admin Verification'):
            return jsonify({'error': 'Staff may only set status to Not Yet Started, In Progress, Pending, or Resolved.'}), 403
        # Staff marking Resolved must always transition to Awaiting Admin Verification
        if new_status == 'Resolved':
            new_status = 'Awaiting Admin Verification'

    old_status = complaint.status
    complaint.status = new_status

    if new_status == 'Under Review':
        complaint.verification_status = 'Under Verification'
    elif new_status == 'Approved':
        complaint.verification_status = 'Accepted as Genuine'
        complaint.verified_at = datetime.now(timezone.utc)
        complaint.verified_by = user.id
    elif new_status == 'Rejected':
        complaint.verification_status = 'Rejected'
        if remarks:
            complaint.rejection_reason = remarks
    elif new_status == 'Resolved':
        complaint.resolved_at = datetime.now(timezone.utc)

    history = ComplaintHistory(
        complaint_id=complaint.id,
        changed_by_user_id=user.id,
        action='Status Updated',
        previous_status=old_status,
        new_status=new_status,
        remarks=remarks or f"Status shifted to {new_status}"
    )
    db.session.add(history)

    if new_status == 'Awaiting Admin Verification':
        notify_admins(
            f"Resolution Awaiting Verification: {complaint.id}",
            f"Staff marked complaint {complaint.id} ({complaint.title}) as completed. Please review and confirm resolution.",
            'alert',
            complaint_id=complaint.id
        )
        notify_user(
            complaint.user_id,
            f"Work Completed on {complaint.id}",
            f"Maintenance staff completed work on {complaint.id}. It is now awaiting final Admin verification.",
            'info',
            complaint_id=complaint.id
        )
    elif new_status == 'Resolved':
        summary = complaint.resolution_summary or remarks or 'Resolved and confirmed by Admin.'
        notify_user(
            complaint.user_id,
            f"Complaint {complaint.id} Resolved",
            f"Your complaint {complaint.id} ({complaint.title}) has been verified and confirmed resolved. Summary: {summary}",
            'resolution',
            complaint_id=complaint.id
        )
    elif new_status in ('In Progress', 'Pending', 'Under Review', 'Approved', 'Rejected'):
        msg = f"Complaint {complaint.id} status changed to {new_status}."
        if new_status == 'Rejected' and (complaint.rejection_reason or remarks):
            msg += f" Reason: {complaint.rejection_reason or remarks}"
        elif remarks:
            msg += f" Note: {remarks}"
        notify_user(
            complaint.user_id,
            f"Update on Complaint {complaint.id}: {new_status}",
            msg,
            'alert' if new_status == 'Rejected' else 'info',
            complaint_id=complaint.id
        )

    db.session.commit()
    return jsonify({'message': 'Status updated', 'complaint': complaint.to_dict()}), 200


@complaints_bp.route('/<complaint_id>/review', methods=['POST'])
@token_required(allowed_roles=['admin'])
def review_complaint(complaint_id):
    """Admin genuine complaint verification: Under Review, Accept as Genuine, or Reject."""
    complaint = db.session.get(Complaint, complaint_id)
    if not complaint:
        return jsonify({'error': 'Complaint not found'}), 404

    data = request.get_json() or {}
    action = (data.get('action') or '').strip()  # 'Approve', 'Reject', 'Review'
    remarks = (data.get('remarks') or '').strip()
    rejection_reason = (data.get('rejection_reason') or remarks).strip()
    priority = data.get('priority')

    if action not in ('Approve', 'Reject', 'Review'):
        return jsonify({'error': 'Action must be Approve, Reject, or Review.'}), 400

    if action == 'Reject' and not rejection_reason:
        return jsonify({'error': 'A rejection reason is required when rejecting a complaint.'}), 400

    old_status = complaint.status
    if action == 'Approve':
        complaint.status = 'Approved'
        complaint.verification_status = 'Accepted as Genuine'
        complaint.verification_remarks = remarks or 'Verified as genuine complaint.'
        complaint.rejection_reason = None
        complaint.verified_at = datetime.now(timezone.utc)
        complaint.verified_by = request.current_user.id
    elif action == 'Reject':
        complaint.status = 'Rejected'
        complaint.verification_status = 'Rejected'
        complaint.rejection_reason = rejection_reason
        complaint.verification_remarks = remarks or rejection_reason
        complaint.verified_at = datetime.now(timezone.utc)
        complaint.verified_by = request.current_user.id
    elif action == 'Review':
        complaint.status = 'Under Review'
        complaint.verification_status = 'Under Verification'
        complaint.verification_remarks = remarks or 'Under admin verification.'

    if priority and validate_priority(priority):
        complaint.priority = priority

    if data.get('estimated_effort_hours') is not None:
        try:
            complaint.estimated_effort_hours = max(0.5, float(data.get('estimated_effort_hours')))
        except (TypeError, ValueError):
            pass

    history = ComplaintHistory(
        complaint_id=complaint.id,
        changed_by_user_id=request.current_user.id,
        action=f"Admin {action}",
        previous_status=old_status,
        new_status=complaint.status,
        remarks=rejection_reason if action == 'Reject' else (remarks or f"Complaint marked {complaint.verification_status}")
    )
    db.session.add(history)

    if action == 'Approve':
        notify_user(
            complaint.user_id,
            f"Complaint {complaint.id} Accepted as Genuine",
            f"Your complaint {complaint.id} ({complaint.title}) has been verified as genuine (Priority: {complaint.priority}) and queued for maintenance.",
            'info',
            complaint_id=complaint.id
        )
    elif action == 'Reject':
        notify_user(
            complaint.user_id,
            f"Complaint {complaint.id} Rejected",
            f"Your complaint {complaint.id} ({complaint.title}) was rejected. Reason: {rejection_reason}",
            'alert',
            complaint_id=complaint.id
        )
    else:
        notify_user(
            complaint.user_id,
            f"Complaint {complaint.id} Under Verification",
            f"Your complaint {complaint.id} ({complaint.title}) is currently under Admin verification.",
            'info',
            complaint_id=complaint.id
        )

    db.session.commit()
    return jsonify({'message': f'Complaint reviewed: {action}', 'complaint': complaint.to_dict()}), 200


@complaints_bp.route('/<complaint_id>/verify-resolution', methods=['POST'])
@token_required(allowed_roles=['admin'])
def verify_resolution(complaint_id):
    """Admin confirms resolution or rejects/reopens incomplete maintenance work."""
    complaint = db.session.get(Complaint, complaint_id)
    if not complaint:
        return jsonify({'error': 'Complaint not found'}), 404

    data = request.get_json() or {}
    action = (data.get('action') or '').strip()  # 'Confirm' or 'Reopen'
    remarks = (data.get('remarks') or '').strip()

    if action not in ('Confirm', 'Reopen'):
        return jsonify({'error': 'Action must be Confirm or Reopen.'}), 400

    if action == 'Reopen' and not remarks:
        return jsonify({'error': 'Remarks are required when rejecting resolution and reopening a complaint.'}), 400

    old_status = complaint.status
    active_task = complaint.tasks.order_by(MaintenanceTask.id.desc()).first()

    if action == 'Confirm':
        complaint.status = 'Resolved'
        complaint.resolved_at = datetime.now(timezone.utc)
        summary = remarks or complaint.resolution_summary or (active_task.resolution_summary if active_task else None) or (active_task.work_notes if active_task else None) or 'Work verified and confirmed complete by Admin.'
        complaint.resolution_summary = summary

        if active_task:
            active_task.status = 'Resolved'
            active_task.completion_date = active_task.completion_date or datetime.now(timezone.utc).date()

        history = ComplaintHistory(
            complaint_id=complaint.id,
            changed_by_user_id=request.current_user.id,
            action='Resolution Confirmed by Admin',
            previous_status=old_status,
            new_status='Resolved',
            remarks=summary
        )
        db.session.add(history)

        notify_user(
            complaint.user_id,
            f"Complaint {complaint.id} Confirmed Resolved",
            f"Complaint {complaint.id} ({complaint.title}) has been verified and confirmed resolved. Resolution Summary: {summary}",
            'resolution',
            complaint_id=complaint.id
        )
        if active_task and active_task.assigned_staff and active_task.assigned_staff.user_id:
            notify_user(
                active_task.assigned_staff.user_id,
                f"Resolution Confirmed: {complaint.id}",
                f"Admin confirmed your resolution for complaint {complaint.id} ({complaint.title}).",
                'resolution',
                complaint_id=complaint.id
            )
    else:
        # Reopen incomplete work
        complaint.status = 'In Progress'
        complaint.resolved_at = None
        if active_task:
            active_task.status = 'In Progress'
            active_task.completion_date = None

        history = ComplaintHistory(
            complaint_id=complaint.id,
            changed_by_user_id=request.current_user.id,
            action='Resolution Rejected & Reopened',
            previous_status=old_status,
            new_status='In Progress',
            remarks=remarks
        )
        db.session.add(history)

        if active_task and active_task.assigned_staff and active_task.assigned_staff.user_id:
            notify_user(
                active_task.assigned_staff.user_id,
                f"Complaint {complaint.id} Reopened by Admin",
                f"Admin rejected the resolution for {complaint.id} ({complaint.title}). Remarks: {remarks}",
                'alert',
                complaint_id=complaint.id
            )
        notify_user(
            complaint.user_id,
            f"Complaint {complaint.id} Reopened for Further Work",
            f"Admin requested additional work on complaint {complaint.id}. Remarks: {remarks}",
            'info',
            complaint_id=complaint.id
        )

    db.session.commit()
    return jsonify({'message': f'Resolution {action.lower()}ed', 'complaint': complaint.to_dict()}), 200
