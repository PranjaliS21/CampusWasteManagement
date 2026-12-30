from datetime import datetime, timezone
from flask import Blueprint, request, jsonify
from models import (
    db, MaintenanceTask, MaintenanceItem, Complaint,
    MaintenanceStaff, ComplaintHistory
)
from routes.auth import token_required
from services.assignment import recommend_staff_for_complaint, compute_staff_workload
from services.notifications import notify_user, notify_admins

tasks_bp = Blueprint('tasks', __name__, url_prefix='/api/tasks')

VALID_ACTIONS = {'Pending', 'Repaired', 'Replaced', 'Disposed', 'Not Required'}
VALID_TASK_STATUSES = {
    'Not Yet Started',
    'Assigned',
    'In Progress',
    'Pending',
    'Awaiting Admin Verification',
    'Resolved',
    'Cancelled'
}
ACTIVE_TASK_STATUSES = {'Not Yet Started', 'Assigned', 'In Progress', 'Pending'}


def _get_staff_profile_for_user(user):
    return MaintenanceStaff.query.filter_by(user_id=user.id).first()


def _sync_staff_availability(staff):
    load = compute_staff_workload(staff)
    if staff.availability != 'On Leave':
        staff.availability = 'Busy' if load['active_count'] >= 4 else 'Available'


@tasks_bp.route('', methods=['GET'])
@token_required(allowed_roles=['admin', 'staff'])
def get_tasks():
    user = request.current_user
    status = request.args.get('status')
    staff_id = request.args.get('staff_id', type=int)

    query = MaintenanceTask.query
    if user.role == 'staff':
        profile = _get_staff_profile_for_user(user)
        if not profile:
            return jsonify({'tasks': []}), 200
        query = query.filter(MaintenanceTask.staff_id == profile.id)
    elif staff_id:
        query = query.filter_by(staff_id=staff_id)

    if status and status != 'All':
        query = query.filter_by(status=status)

    tasks = query.order_by(MaintenanceTask.created_at.desc()).all()
    return jsonify({'tasks': [t.to_dict() for t in tasks]}), 200


@tasks_bp.route('', methods=['POST'])
@token_required(allowed_roles=['admin'])
def create_task():
    """Assign a verified/accepted complaint to a maintenance staff member."""
    data = request.get_json() or {}
    complaint_id = data.get('complaint_id')
    staff_id = data.get('staff_id')
    work_notes = (data.get('work_notes') or '').strip()
    estimated_hours = float(data.get('estimated_hours') or 2.0)

    if not complaint_id or not staff_id:
        return jsonify({'error': 'complaint_id and staff_id are required'}), 400

    complaint = db.session.get(Complaint, complaint_id)
    if not complaint:
        return jsonify({'error': f'Complaint {complaint_id} not found'}), 404

    # Only verified and accepted complaints may enter the maintenance workflow
    if complaint.status in ('Submitted', 'Under Review', 'Rejected'):
        return jsonify({
            'error': f'Complaint {complaint_id} must be verified and accepted as genuine before staff assignment (current status: {complaint.status}).'
        }), 400

    staff = db.session.get(MaintenanceStaff, staff_id)
    if not staff:
        return jsonify({'error': f'Staff member {staff_id} not found'}), 404
    if staff.user_account and staff.user_account.account_status != 'active':
        return jsonify({'error': f'Staff member {staff.name} is deactivated and cannot receive tasks.'}), 400

    # Handle manual override reassignment if an active task already exists
    existing_active = MaintenanceTask.query.filter_by(
        complaint_id=complaint_id
    ).filter(MaintenanceTask.status.in_(list(ACTIVE_TASK_STATUSES))).first()

    try:
        if existing_active:
            if str(existing_active.staff_id) == str(staff_id):
                return jsonify({'error': f'Task #{existing_active.id} is already assigned to {staff.name}.'}), 400
            prev_staff = existing_active.assigned_staff
            existing_active.staff_id = staff.id
            existing_active.assigned_date = datetime.now(timezone.utc).date()
            if work_notes:
                existing_active.work_notes = work_notes
            task_obj = existing_active
            action_label = 'Task Reassigned'
            remark_txt = f"Reassigned from {prev_staff.name if prev_staff else 'previous tech'} to {staff.name} ({staff.department}). {work_notes}".strip()
            if prev_staff:
                _sync_staff_availability(prev_staff)
        else:
            task_obj = MaintenanceTask(
                complaint_id=complaint_id,
                staff_id=staff.id,
                status='Not Yet Started',
                assigned_date=datetime.now(timezone.utc).date(),
                work_notes=work_notes,
                estimated_hours=estimated_hours or complaint.estimated_effort_hours or 2.0
            )
            db.session.add(task_obj)
            action_label = 'Task Created & Assigned'
            remark_txt = f"Assigned to {staff.name} ({staff.department}). {work_notes}".strip()

        complaint.status = 'Assigned'
        _sync_staff_availability(staff)

        history = ComplaintHistory(
            complaint_id=complaint_id,
            changed_by_user_id=request.current_user.id,
            action=action_label,
            new_status='Assigned',
            remarks=remark_txt
        )
        db.session.add(history)

        # Notify student and assigned staff member
        notify_user(
            complaint.user_id,
            f"Staff Assigned to {complaint_id}",
            f"Complaint {complaint_id} ({complaint.title}) has been assigned to {staff.name} ({staff.department}).",
            'assignment',
            complaint_id=complaint_id
        )
        if staff.user_id:
            notify_user(
                staff.user_id,
                f"New Work Order: {complaint_id}",
                f"You have been assigned {complaint.priority}-priority complaint {complaint_id} ({complaint.title}) at {complaint.to_dict().get('location_display')}.",
                'assignment',
                complaint_id=complaint_id
            )

        db.session.commit()
        return jsonify({
            'message': 'Task assigned successfully',
            'task': task_obj.to_dict(),
            'complaint': complaint.to_dict()
        }), 201

    except Exception as e:
        db.session.rollback()
        return jsonify({'error': f'Failed to create task: {str(e)}'}), 500


@tasks_bp.route('/auto-assign', methods=['POST'])
@token_required(allowed_roles=['admin'])
def auto_assign_complaint():
    """Fair and balanced automatic staff assignment based on specialization, availability, priority, and workload."""
    data = request.get_json() or {}
    complaint_id = data.get('complaint_id')
    if not complaint_id:
        return jsonify({'error': 'complaint_id is required'}), 400

    complaint = db.session.get(Complaint, complaint_id)
    if not complaint:
        return jsonify({'error': f'Complaint {complaint_id} not found'}), 404

    if complaint.status in ('Submitted', 'Under Review', 'Rejected'):
        return jsonify({
            'error': f'Complaint {complaint_id} must be verified and accepted as genuine before balanced assignment.'
        }), 400

    ranked = recommend_staff_for_complaint(complaint.category, priority=complaint.priority, available_only=True)
    if not ranked:
        return jsonify({'error': 'No active/available maintenance staff found for assignment.'}), 400

    best = ranked[0]
    chosen_staff = best['staff']

    existing_active = MaintenanceTask.query.filter_by(
        complaint_id=complaint_id
    ).filter(MaintenanceTask.status.in_(list(ACTIVE_TASK_STATUSES))).first()

    if existing_active:
        existing_active.staff_id = chosen_staff.id
        existing_active.assigned_date = datetime.now(timezone.utc).date()
        task_obj = existing_active
    else:
        task_obj = MaintenanceTask(
            complaint_id=complaint_id,
            staff_id=chosen_staff.id,
            status='Not Yet Started',
            assigned_date=datetime.now(timezone.utc).date(),
            estimated_hours=complaint.estimated_effort_hours or 2.0,
            work_notes=f"Auto-assigned via balanced algorithm: {best['recommendation_reason']}"
        )
        db.session.add(task_obj)

    complaint.status = 'Assigned'
    _sync_staff_availability(chosen_staff)

    db.session.add(ComplaintHistory(
        complaint_id=complaint_id,
        changed_by_user_id=request.current_user.id,
        action='Balanced Auto-Assignment',
        new_status='Assigned',
        remarks=f"Assigned to {chosen_staff.name} (Score {best['score']}: {best['recommendation_reason']})"
    ))

    notify_user(
        complaint.user_id,
        f"Staff Assigned to {complaint_id}",
        f"Complaint {complaint_id} has been assigned to {chosen_staff.name}.",
        'assignment',
        complaint_id=complaint_id
    )
    if chosen_staff.user_id:
        notify_user(
            chosen_staff.user_id,
            f"New Assigned Complaint: {complaint_id}",
            f"Balanced dispatch assigned {complaint.priority}-priority {complaint_id} ({complaint.title}) to you.",
            'assignment',
            complaint_id=complaint_id
        )

    db.session.commit()
    return jsonify({
        'message': f"Assigned fairly to {chosen_staff.name}",
        'task': task_obj.to_dict(),
        'complaint': complaint.to_dict(),
        'recommendation': {
            'staff': chosen_staff.to_dict(),
            'score': best['score'],
            'reason': best['recommendation_reason'],
            'workload_breakdown': best['workload_breakdown']
        }
    }), 201


@tasks_bp.route('/<int:task_id>/status', methods=['PATCH'])
@token_required(allowed_roles=['admin', 'staff'])
def update_task_status(task_id):
    user = request.current_user
    task = db.session.get(MaintenanceTask, task_id)
    if not task:
        return jsonify({'error': 'Task not found'}), 404

    if user.role == 'staff':
        profile = _get_staff_profile_for_user(user)
        if not profile or task.staff_id != profile.id:
            return jsonify({'error': 'Access forbidden: you can only update tasks assigned to you.'}), 403

    data = request.get_json() or {}
    new_status = data.get('status')
    work_notes = (data.get('work_notes') or '').strip()
    pending_reason = (data.get('pending_reason') or '').strip()
    required_materials = (data.get('required_materials') or '').strip()
    proof_url = (data.get('proof_url') or '').strip() or None
    resolution_summary = (data.get('resolution_summary') or '').strip()
    time_taken_hours = data.get('time_taken_hours')

    if new_status not in VALID_TASK_STATUSES:
        return jsonify({'error': f'Invalid status. Allowed: {sorted(VALID_TASK_STATUSES)}'}), 400

    old_status = task.status
    # When staff marks work Resolved/Completed, move to Awaiting Admin Verification!
    effective_task_status = new_status
    if new_status == 'Resolved' and user.role == 'staff':
        effective_task_status = 'Awaiting Admin Verification'

    task.status = effective_task_status
    if work_notes:
        task.work_notes = work_notes
    if pending_reason:
        task.pending_reason = pending_reason
    if required_materials:
        task.required_materials = required_materials
    if proof_url:
        task.proof_url = proof_url
    if resolution_summary:
        task.resolution_summary = resolution_summary
    elif effective_task_status in ('Awaiting Admin Verification', 'Resolved') and work_notes and not task.resolution_summary:
        task.resolution_summary = work_notes
    if time_taken_hours is not None:
        try:
            task.time_taken_hours = max(0.0, float(time_taken_hours))
        except (TypeError, ValueError):
            pass

    complaint = task.complaint
    if complaint:
        old_c_status = complaint.status
        if effective_task_status == 'Awaiting Admin Verification':
            task.completion_date = datetime.now(timezone.utc).date()
            complaint.status = 'Awaiting Admin Verification'
            if task.resolution_summary:
                complaint.resolution_summary = task.resolution_summary
            if task.proof_url:
                complaint.resolution_proof_url = task.proof_url

            db.session.add(ComplaintHistory(
                complaint_id=task.complaint_id,
                changed_by_user_id=user.id,
                action='Work Completed (Awaiting Admin Verification)',
                previous_status=old_c_status,
                new_status='Awaiting Admin Verification',
                remarks=f"Completed by {task.assigned_staff.name}. {task.resolution_summary or work_notes}".strip()
            ))
            notify_admins(
                f"Resolution Verification Needed: {task.complaint_id}",
                f"{task.assigned_staff.name} marked {task.complaint_id} ({complaint.title}) as completed. Please review evidence and confirm.",
                'alert',
                complaint_id=task.complaint_id
            )
            notify_user(
                complaint.user_id,
                f"Work Completed on {task.complaint_id}",
                f"Maintenance staff completed work on {task.complaint_id}. It is awaiting Admin verification.",
                'info',
                complaint_id=task.complaint_id
            )
        elif effective_task_status == 'Resolved':
            task.completion_date = datetime.now(timezone.utc).date()
            complaint.status = 'Resolved'
            complaint.resolved_at = datetime.now(timezone.utc)
            if task.resolution_summary:
                complaint.resolution_summary = task.resolution_summary
            if task.proof_url:
                complaint.resolution_proof_url = task.proof_url

            db.session.add(ComplaintHistory(
                complaint_id=task.complaint_id,
                changed_by_user_id=user.id,
                action='Resolved',
                previous_status=old_c_status,
                new_status='Resolved',
                remarks=f"Work completed and verified. {task.resolution_summary or work_notes}".strip()
            ))
            notify_user(
                complaint.user_id,
                f"Complaint {task.complaint_id} Resolved",
                f"Complaint {task.complaint_id} ({complaint.title}) has been resolved. Summary: {task.resolution_summary or 'Completed.'}",
                'resolution',
                complaint_id=task.complaint_id
            )
        else:
            # Not Yet Started / Assigned / In Progress / Pending
            complaint_status_map = {
                'Not Yet Started': 'Not Yet Started',
                'Assigned': 'Assigned',
                'In Progress': 'In Progress',
                'Pending': 'Pending',
                'Cancelled': 'Approved'
            }
            new_c_status = complaint_status_map.get(effective_task_status, complaint.status)
            complaint.status = new_c_status
            remark_parts = [p for p in [work_notes, f"Pending reason: {pending_reason}" if pending_reason else "", f"Materials needed: {required_materials}" if required_materials else ""] if p]
            db.session.add(ComplaintHistory(
                complaint_id=task.complaint_id,
                changed_by_user_id=user.id,
                action=f"Task Status: {effective_task_status}",
                previous_status=old_c_status,
                new_status=new_c_status,
                remarks=" | ".join(remark_parts) or f"Updated by {user.name} from {old_status} to {effective_task_status}"
            ))
            notify_user(
                complaint.user_id,
                f"Complaint {task.complaint_id} Status: {new_c_status}",
                f"Your complaint {task.complaint_id} is now '{new_c_status}'." + (f" Note: {pending_reason or work_notes}" if (pending_reason or work_notes) else ""),
                'info',
                complaint_id=task.complaint_id
            )

    if task.assigned_staff:
        _sync_staff_availability(task.assigned_staff)

    db.session.commit()
    return jsonify({'message': 'Task status updated', 'task': task.to_dict()}), 200


@tasks_bp.route('/<int:task_id>/items', methods=['POST'])
@token_required(allowed_roles=['admin', 'staff'])
def add_task_item(task_id):
    user = request.current_user
    task = db.session.get(MaintenanceTask, task_id)
    if not task:
        return jsonify({'error': 'Task not found'}), 404

    if user.role == 'staff':
        profile = _get_staff_profile_for_user(user)
        if not profile or task.staff_id != profile.id:
            return jsonify({'error': 'Access forbidden: you can only record items on tasks assigned to you.'}), 403

    data = request.get_json() or {}
    item_name = (data.get('item_name') or '').strip()
    quantity = int(data.get('quantity') or 1)
    action = data.get('action', 'Pending')
    estimated_cost = float(data.get('estimated_cost') or 0.0)
    actual_cost = float(data.get('actual_cost') or 0.0)
    remarks = (data.get('remarks') or '').strip()

    if not item_name:
        return jsonify({'error': 'item_name is required'}), 400
    if quantity < 1:
        return jsonify({'error': 'Quantity must be at least 1'}), 400
    if action not in VALID_ACTIONS:
        return jsonify({'error': f'Invalid action. Allowed: {list(VALID_ACTIONS)}'}), 400
    if estimated_cost < 0 or actual_cost < 0:
        return jsonify({'error': 'Costs cannot be negative'}), 400

    item = MaintenanceItem(
        task_id=task_id,
        item_name=item_name,
        quantity=quantity,
        action=action,
        estimated_cost=estimated_cost,
        actual_cost=actual_cost,
        remarks=remarks,
        completion_date=datetime.now(timezone.utc).date() if action in ('Repaired', 'Replaced', 'Disposed') else None
    )

    db.session.add(item)
    db.session.commit()

    return jsonify({'message': 'Maintenance item recorded successfully', 'item': item.to_dict()}), 201
