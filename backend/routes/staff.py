import secrets
from flask import Blueprint, request, jsonify
from models import db, MaintenanceStaff, StaffSkill, User, MaintenanceTask
from routes.auth import token_required, _validate_password_strength
from services.assignment import recommend_staff_for_complaint, compute_staff_workload

staff_bp = Blueprint('staff', __name__, url_prefix='/api/staff')


@staff_bp.route('', methods=['GET'])
@token_required(allowed_roles=['admin'])
def get_all_staff():
    staff_members = MaintenanceStaff.query.all()
    results = []
    for s in staff_members:
        d = s.to_dict()
        d['workload_breakdown'] = compute_staff_workload(s)
        results.append(d)
    return jsonify({'staff': results}), 200


@staff_bp.route('/<int:staff_id>', methods=['GET'])
@token_required(allowed_roles=['admin'])
def get_staff_by_id(staff_id):
    staff = db.session.get(MaintenanceStaff, staff_id)
    if not staff:
        return jsonify({'error': f'Staff member {staff_id} not found'}), 404
    d = staff.to_dict()
    d['workload_breakdown'] = compute_staff_workload(staff)
    return jsonify({'staff': d}), 200


@staff_bp.route('/<int:staff_id>/history', methods=['GET'])
@token_required(allowed_roles=['admin'])
def get_staff_history(staff_id):
    staff = db.session.get(MaintenanceStaff, staff_id)
    if not staff:
        return jsonify({'error': f'Staff member {staff_id} not found'}), 404

    tasks = staff.tasks.order_by(MaintenanceTask.created_at.desc()).all()
    total_cost = sum(float(i.actual_cost or 0) for t in tasks for i in t.items)
    d = staff.to_dict()
    d['workload_breakdown'] = compute_staff_workload(staff)
    return jsonify({
        'staff': d,
        'tasks': [t.to_dict() for t in tasks],
        'total_maintenance_cost': round(total_cost, 2)
    }), 200


@staff_bp.route('/recommendations', methods=['GET'])
@token_required(allowed_roles=['admin'])
def get_staff_recommendations():
    category = request.args.get('category', 'General')
    priority = request.args.get('priority', 'Moderate')
    ranked = recommend_staff_for_complaint(category, priority=priority)
    return jsonify({
        'category': category,
        'priority': priority,
        'recommendations': [
            {
                'staff': r['staff'].to_dict(),
                'score': r['score'],
                'matched_skills': r['matched_skills'],
                'active_workload': r['active_workload'],
                'workload_breakdown': r['workload_breakdown'],
                'reason': r['recommendation_reason']
            } for r in ranked
        ]
    }), 200


@staff_bp.route('', methods=['POST'])
@token_required(allowed_roles=['admin'])
def create_staff():
    """
    Admin creates a new Maintenance Staff account.
    SECURITY: Role is strictly fixed to 'staff'; Admin cannot create Admin or Super Admin accounts.
    """
    data = request.get_json() or {}
    name = (data.get('name') or '').strip()
    email = (data.get('email') or '').strip().lower()
    department = (data.get('department') or 'General Maintenance').strip()
    specialization = (data.get('specialization') or '').strip()
    phone = (data.get('phone') or '').strip() or None
    skills = data.get('skills', [])
    initial_password = (data.get('initial_password') or '').strip()

    if not name or not email:
        return jsonify({'error': 'Name and Email are required.'}), 400

    existing_staff = MaintenanceStaff.query.filter_by(email=email).first()
    existing_user = User.query.filter_by(email=email).first()
    if existing_staff or existing_user:
        return jsonify({'error': 'An account with this email already exists.'}), 409

    if initial_password:
        pw_err = _validate_password_strength(initial_password)
        if pw_err:
            return jsonify({'error': pw_err}), 400

    try:
        # Create User account with strict role='staff'
        user = User(
            name=name,
            email=email,
            role='staff',
            department=department,
            phone=phone,
            account_status='active',
            auth_provider='local'
        )
        user.set_password(initial_password or (secrets.token_urlsafe(12) + '1a'))
        db.session.add(user)
        db.session.flush()

        skill_list = [s.strip() for s in skills if isinstance(s, str) and s.strip()]
        if specialization and specialization not in skill_list:
            skill_list.insert(0, specialization)

        new_staff = MaintenanceStaff(
            user_id=user.id,
            name=name,
            email=email,
            department=department,
            specialization=specialization or (skill_list[0] if skill_list else department),
            phone=phone,
            availability=data.get('availability', 'Available')
        )
        db.session.add(new_staff)
        db.session.flush()

        for skill in skill_list:
            db.session.add(StaffSkill(staff_id=new_staff.id, skill_name=skill))

        db.session.commit()
        return jsonify({
            'message': 'Maintenance staff account created successfully.',
            'staff': new_staff.to_dict()
        }), 201
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': f'Failed to create staff member: {str(e)}'}), 500


@staff_bp.route('/<int:staff_id>', methods=['PATCH'])
@token_required(allowed_roles=['admin'])
def update_staff(staff_id):
    staff = db.session.get(MaintenanceStaff, staff_id)
    if not staff:
        return jsonify({'error': 'Staff not found'}), 404

    data = request.get_json() or {}
    if 'name' in data and (data['name'] or '').strip():
        staff.name = data['name'].strip()
        if staff.user_account:
            staff.user_account.name = staff.name
    if 'availability' in data and data['availability'] in ('Available', 'Busy', 'On Leave'):
        staff.availability = data['availability']
    if 'department' in data and (data['department'] or '').strip():
        staff.department = data['department'].strip()
        if staff.user_account:
            staff.user_account.department = staff.department
    if 'specialization' in data:
        staff.specialization = (data['specialization'] or '').strip()
    if 'phone' in data:
        staff.phone = (data['phone'] or '').strip() or None
        if staff.user_account:
            staff.user_account.phone = staff.phone
    if 'account_status' in data and data['account_status'] in ('active', 'disabled'):
        if staff.user_account:
            staff.user_account.account_status = data['account_status']
    if 'skills' in data and isinstance(data['skills'], list):
        StaffSkill.query.filter_by(staff_id=staff.id).delete()
        for sk in data['skills']:
            if isinstance(sk, str) and sk.strip():
                db.session.add(StaffSkill(staff_id=staff.id, skill_name=sk.strip()))

    db.session.commit()
    return jsonify({'message': 'Staff details updated', 'staff': staff.to_dict()}), 200
