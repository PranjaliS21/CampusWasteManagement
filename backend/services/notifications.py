"""Helper for creating persistent, role-scoped notifications."""

from models import db, Notification, User


def notify_user(user_id, title, message, notif_type='info', complaint_id=None):
    """Send a persistent notification to a specific user."""
    if not user_id:
        return None
    notif = Notification(
        user_id=user_id,
        complaint_id=complaint_id,
        title=title,
        message=message,
        type=notif_type,
        is_read=False
    )
    db.session.add(notif)
    return notif


def notify_admins(title, message, notif_type='info', complaint_id=None):
    """Send a persistent notification to all active admins and super admins."""
    admins = User.query.filter(
        User.role.in_(['admin', 'super_admin']),
        User.account_status == 'active'
    ).all()
    created = []
    for admin in admins:
        n = Notification(
            user_id=admin.id,
            complaint_id=complaint_id,
            title=title,
            message=message,
            type=notif_type,
            is_read=False
        )
        db.session.add(n)
        created.append(n)
    return created
