from collections import defaultdict
from datetime import datetime, timedelta, timezone
from flask import Blueprint, jsonify, request
from sqlalchemy import func
from models import (
    db, Complaint, MaintenanceTask, MaintenanceItem, MaintenanceStaff,
    SparePart, PurchaseRequest, ComplaintHistory, InventoryTransaction
)
from routes.auth import token_required
from services.assignment import compute_staff_workload

analytics_bp = Blueprint('analytics', __name__, url_prefix='/api/analytics')


def _month_key(dt):
    return dt.strftime('%Y-%m')


def _month_label(dt):
    return dt.strftime('%b %Y')


def _last_n_months(n=6):
    now = datetime.utcnow().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    months = []
    cur = now
    for _ in range(n):
        months.append(cur)
        cur = (cur - timedelta(days=1)).replace(day=1)
    months.reverse()
    return months


@analytics_bp.route('/locations', methods=['GET'])
@token_required(allowed_roles=['admin'])
def get_location_analytics():
    from services.locations import CAMPUS_LOCATIONS, CUSTOM_LOCATION

    requested = request.args.get('location')
    base_query = Complaint.query
    if requested:
        if requested not in CAMPUS_LOCATIONS:
            return jsonify({'error': f'Invalid location filter. Allowed: {CAMPUS_LOCATIONS}'}), 400
        base_query = base_query.filter(Complaint.location == requested)

    pending_statuses = ('Submitted', 'Under Review', 'Approved')

    rows = base_query.with_entities(
        Complaint.location,
        func.count(Complaint.id).label('total'),
        func.sum(db.case((Complaint.status.in_(pending_statuses), 1), else_=0)).label('pending'),
        func.sum(db.case((Complaint.status == 'Resolved', 1), else_=0)).label('resolved'),
        func.sum(db.case((Complaint.priority.in_(['Critical', 'High']), 1), else_=0)).label('critical'),
    ).group_by(Complaint.location).all()

    stats_map = {}
    other_totals = {'total': 0, 'pending': 0, 'resolved': 0, 'critical': 0}
    for loc, total, pending, resolved, critical in rows:
        if loc in CAMPUS_LOCATIONS and loc != CUSTOM_LOCATION:
            stats_map[loc] = {
                'total': int(total or 0),
                'pending': int(pending or 0),
                'resolved': int(resolved or 0),
                'critical': int(critical or 0),
            }
        else:
            other_totals['total'] += int(total or 0)
            other_totals['pending'] += int(pending or 0)
            other_totals['resolved'] += int(resolved or 0)
            other_totals['critical'] += int(critical or 0)
    stats_map[CUSTOM_LOCATION] = other_totals

    locations_out = []
    counts = []
    for loc in CAMPUS_LOCATIONS:
        if loc == CUSTOM_LOCATION:
            if not requested or requested == CUSTOM_LOCATION:
                custom_rows = db.session.query(
                    Complaint.custom_location,
                    func.count(Complaint.id)
                ).filter(
                    Complaint.location == CUSTOM_LOCATION,
                    Complaint.custom_location.isnot(None)
                ).group_by(Complaint.custom_location).all()
                for label, cnt in custom_rows:
                    locations_out.append(f"Other — {label}")
                    counts.append(int(cnt or 0))
        else:
            counts.append(stats_map.get(loc, {}).get('total', 0))
            locations_out.append(loc)

    summary = []
    for loc in CAMPUS_LOCATIONS:
        if loc == CUSTOM_LOCATION and requested and requested != CUSTOM_LOCATION:
            continue
        s = stats_map.get(loc, {'total': 0, 'pending': 0, 'resolved': 0, 'critical': 0})
        summary.append({
            'location': loc,
            'total_complaints': s['total'],
            'pending_complaints': s['pending'],
            'resolved_complaints': s['resolved'],
            'critical_complaints': s['critical'],
        })

    most_reported = max(summary, key=lambda s: s['total_complaints']) if summary else None
    if most_reported and most_reported['total_complaints'] == 0:
        most_reported = None

    total_all = sum(s['total_complaints'] for s in summary)
    pending_all = sum(s['pending_complaints'] for s in summary)

    return jsonify({
        'locations': locations_out,
        'counts': counts,
        'summary': summary,
        'most_reported': most_reported,
        'total_complaints': total_all,
        'pending_complaints': pending_all,
        'filtered_by': requested or 'All'
    }), 200


@analytics_bp.route('/summary', methods=['GET'])
@token_required(allowed_roles=['admin'])
def get_summary():
    all_complaints = Complaint.query.all()
    total_complaints = len(all_complaints)
    pending_verification = sum(1 for c in all_complaints if c.status in ('Submitted', 'Under Review'))
    rejected_complaints = sum(1 for c in all_complaints if c.status == 'Rejected')
    genuine_accepted = sum(1 for c in all_complaints if c.status not in ('Submitted', 'Under Review', 'Rejected'))
    not_yet_started = sum(1 for c in all_complaints if c.status in ('Approved', 'Assigned', 'Not Yet Started'))
    in_progress = sum(1 for c in all_complaints if c.status == 'In Progress')
    pending_maintenance = sum(1 for c in all_complaints if c.status == 'Pending')
    awaiting_verification = sum(1 for c in all_complaints if c.status == 'Awaiting Admin Verification')
    resolved_complaints = sum(1 for c in all_complaints if c.status == 'Resolved')
    critical_complaints = sum(1 for c in all_complaints if c.priority in ('Critical', 'High'))

    resolution_rate = round((resolved_complaints / total_complaints * 100), 1) if total_complaints > 0 else 0

    resolved_list = [c for c in all_complaints if c.status == 'Resolved' and c.resolved_at and c.created_at]
    avg_resolution_hours = 0
    if resolved_list:
        total_seconds = sum((c.resolved_at.replace(tzinfo=None) - c.created_at.replace(tzinfo=None)).total_seconds() for c in resolved_list)
        avg_resolution_hours = round(max(0, total_seconds / len(resolved_list)) / 3600, 1)

    # Expenditure from DB (MaintenanceItems + Received PurchaseRequests)
    items_actual = sum(float(i.actual_cost or 0) for i in MaintenanceItem.query.all())
    prs = PurchaseRequest.query.all()
    pr_received_actual = sum(float(p.actual_total_cost or 0) for p in prs if p.status == 'Received')
    total_expenditure = round(items_actual + pr_received_actual, 2)

    pending_pr_count = sum(1 for p in prs if p.status in ('Submitted', 'Under Review'))
    approved_pr_count = sum(1 for p in prs if p.status in ('Approved', 'Ordered', 'Received'))
    rejected_pr_count = sum(1 for p in prs if p.status == 'Rejected')

    return jsonify({
        'total_complaints': total_complaints,
        'pending_verification': pending_verification,
        'genuine_accepted': genuine_accepted,
        'rejected_complaints': rejected_complaints,
        'not_yet_started': not_yet_started,
        'in_progress_complaints': in_progress,
        'pending_maintenance': pending_maintenance,
        'awaiting_verification': awaiting_verification,
        'resolved_complaints': resolved_complaints,
        'pending_complaints': pending_verification,
        'critical_complaints': critical_complaints,
        'resolution_rate': resolution_rate,
        'avg_resolution_hours': avg_resolution_hours,
        'total_maintenance_expenditure': total_expenditure,
        'pending_purchase_requests': pending_pr_count,
        'approved_purchase_requests': approved_pr_count,
        'rejected_purchase_requests': rejected_pr_count,
    }), 200


@analytics_bp.route('/monthly', methods=['GET'])
@token_required(allowed_roles=['admin'])
def get_monthly():
    """Real monthly reported versus resolved complaints over the past 6 months from DB."""
    months = _last_n_months(6)
    keys = [_month_key(m) for m in months]
    labels = [_month_label(m) for m in months]
    rep_map = {k: 0 for k in keys}
    res_map = {k: 0 for k in keys}

    for c in Complaint.query.all():
        if c.created_at:
            k = _month_key(c.created_at)
            if k in rep_map:
                rep_map[k] += 1
        if c.status == 'Resolved' and c.resolved_at:
            k = _month_key(c.resolved_at)
            if k in res_map:
                res_map[k] += 1

    return jsonify({
        'labels': labels,
        'reported': [rep_map[k] for k in keys],
        'resolved': [res_map[k] for k in keys]
    }), 200


@analytics_bp.route('/categories', methods=['GET'])
@token_required(allowed_roles=['admin'])
def get_categories():
    categories = ["Waste", "Furniture", "Electrical", "Plumbing", "Infrastructure", "Other"]
    results = db.session.query(
        Complaint.category,
        func.count(Complaint.id)
    ).group_by(Complaint.category).all()

    counts_dict = {cat: 0 for cat in categories}
    for cat, count in results:
        if cat in counts_dict:
            counts_dict[cat] = count

    return jsonify({
        'categories': list(counts_dict.keys()),
        'counts': list(counts_dict.values())
    }), 200


@analytics_bp.route('/repairs', methods=['GET'])
@token_required(allowed_roles=['admin'])
def get_repairs():
    item_stats = db.session.query(
        MaintenanceItem.action,
        func.coalesce(func.sum(MaintenanceItem.quantity), 0),
        func.coalesce(func.sum(MaintenanceItem.actual_cost), 0.0)
    ).group_by(MaintenanceItem.action).all()

    stats_map = {action: {'quantity': 0, 'cost': 0.0} for action in ['Repaired', 'Replaced', 'Disposed', 'Pending']}
    for action, qty, cost in item_stats:
        if action in stats_map:
            stats_map[action] = {'quantity': int(qty), 'cost': float(cost)}

    return jsonify({
        'actions': list(stats_map.keys()),
        'quantities': [v['quantity'] for v in stats_map.values()],
        'costs': [v['cost'] for v in stats_map.values()]
    }), 200


@analytics_bp.route('/staff-workload', methods=['GET'])
@token_required(allowed_roles=['admin'])
def get_staff_workload():
    staff_members = MaintenanceStaff.query.all()
    names = []
    active_tasks = []
    high_counts = []
    moderate_counts = []
    low_counts = []
    effort_hours = []

    for s in staff_members:
        load = compute_staff_workload(s)
        names.append(s.name)
        active_tasks.append(load['active_count'])
        high_counts.append(load['high_count'])
        moderate_counts.append(load['moderate_count'])
        low_counts.append(load['low_count'])
        effort_hours.append(load['effort_hours'])

    return jsonify({
        'staff_names': names,
        'active_tasks': active_tasks,
        'high_priority': high_counts,
        'moderate_priority': moderate_counts,
        'low_priority': low_counts,
        'effort_hours': effort_hours,
    }), 200


@analytics_bp.route('/financials', methods=['GET'])
@token_required(allowed_roles=['admin'])
def get_financial_analysis():
    """Comprehensive cost & financial analytics calculated strictly from DB records."""
    start_date = (request.args.get('start_date') or '').strip()
    end_date = (request.args.get('end_date') or '').strip()
    department = (request.args.get('department') or '').strip()
    staff_id = request.args.get('staff_id', type=int)
    category = (request.args.get('category') or '').strip()

    dt_start = None
    dt_end = None
    if start_date:
        try:
            dt_start = datetime.strptime(start_date, '%Y-%m-%d')
        except ValueError:
            return jsonify({'error': 'Invalid start_date format (expected YYYY-MM-DD)'}), 400
    if end_date:
        try:
            dt_end = datetime.strptime(end_date, '%Y-%m-%d').replace(hour=23, minute=59, second=59)
        except ValueError:
            return jsonify({'error': 'Invalid end_date format (expected YYYY-MM-DD)'}), 400

    def _in_range(dt):
        if not dt:
            return not (dt_start or dt_end)
        naive = dt.replace(tzinfo=None)
        if dt_start and naive < dt_start:
            return False
        if dt_end and naive > dt_end:
            return False
        return True

    items = MaintenanceItem.query.all()
    prs = PurchaseRequest.query.all()
    parts = SparePart.query.all()

    estimated_maintenance_cost = 0.0
    actual_maintenance_cost = 0.0
    approved_expenditure = 0.0
    pending_purchase_expenditure = 0.0
    total_purchase_cost = 0.0

    cost_by_complaint = defaultdict(lambda: {'complaint_id': '', 'title': '', 'category': '', 'location': '', 'estimated': 0.0, 'approved': 0.0, 'actual': 0.0})
    cost_by_category = defaultdict(lambda: {'estimated': 0.0, 'approved': 0.0, 'actual': 0.0})
    cost_by_location = defaultdict(lambda: {'estimated': 0.0, 'approved': 0.0, 'actual': 0.0})
    cost_by_staff = defaultdict(lambda: {'staff_name': '', 'department': '', 'estimated': 0.0, 'approved': 0.0, 'actual': 0.0})
    monthly_exp = defaultdict(lambda: {'estimated': 0.0, 'approved': 0.0, 'actual': 0.0})
    yearly_exp = defaultdict(lambda: {'estimated': 0.0, 'approved': 0.0, 'actual': 0.0})

    for item in items:
        task = item.task
        comp = task.complaint if task else None
        st = task.assigned_staff if task else None
        if not _in_range(item.created_at or (comp.created_at if comp else None)):
            continue
        if category and category != 'All' and (not comp or comp.category != category):
            continue
        if department and department != 'All' and (not st or st.department != department):
            continue
        if staff_id and (not st or st.id != staff_id):
            continue

        est = float(item.estimated_cost or 0)
        act = float(item.actual_cost or 0)
        estimated_maintenance_cost += est
        actual_maintenance_cost += act

        cid = comp.id if comp else f"TASK-{item.task_id}"
        cost_by_complaint[cid]['complaint_id'] = cid
        cost_by_complaint[cid]['title'] = comp.title if comp else 'Maintenance Task'
        cost_by_complaint[cid]['category'] = comp.category if comp else 'General'
        cost_by_complaint[cid]['location'] = comp.location if comp else 'Campus'
        cost_by_complaint[cid]['estimated'] += est
        cost_by_complaint[cid]['actual'] += act

        cat_key = comp.category if comp else 'Other'
        cost_by_category[cat_key]['estimated'] += est
        cost_by_category[cat_key]['actual'] += act

        loc_key = comp.location if comp else 'Campus'
        cost_by_location[loc_key]['estimated'] += est
        cost_by_location[loc_key]['actual'] += act

        if st:
            cost_by_staff[st.id]['staff_name'] = st.name
            cost_by_staff[st.id]['department'] = st.department
            cost_by_staff[st.id]['estimated'] += est
            cost_by_staff[st.id]['actual'] += act

        dt_ref = item.created_at or datetime.utcnow()
        monthly_exp[dt_ref.strftime('%Y-%m')]['estimated'] += est
        monthly_exp[dt_ref.strftime('%Y-%m')]['actual'] += act
        yearly_exp[dt_ref.strftime('%Y')]['estimated'] += est
        yearly_exp[dt_ref.strftime('%Y')]['actual'] += act

    approved_pr_count = 0
    for pr in prs:
        comp = pr.complaint
        st = pr.staff
        if not _in_range(pr.created_at):
            continue
        if category and category != 'All' and (not comp or comp.category != category):
            continue
        if department and department != 'All' and (not st or st.department != department):
            continue
        if staff_id and pr.staff_id != staff_id:
            continue

        est = float(pr.estimated_total_cost or 0)
        act = float(pr.actual_total_cost or 0) if pr.actual_total_cost is not None else 0.0
        estimated_maintenance_cost += est

        if pr.status in ('Submitted', 'Under Review'):
            pending_purchase_expenditure += est
        elif pr.status in ('Approved', 'Ordered'):
            approved_pr_count += 1
            approved_expenditure += (act if act > 0 else est)
        elif pr.status == 'Received':
            approved_pr_count += 1
            approved_expenditure += act
            total_purchase_cost += act
            actual_maintenance_cost += act

        cid = pr.complaint_id
        cost_by_complaint[cid]['complaint_id'] = cid
        cost_by_complaint[cid]['title'] = comp.title if comp else pr.part_name
        cost_by_complaint[cid]['category'] = comp.category if comp else 'General'
        cost_by_complaint[cid]['location'] = comp.location if comp else 'Campus'
        cost_by_complaint[cid]['estimated'] += est
        if pr.status in ('Approved', 'Ordered', 'Received'):
            cost_by_complaint[cid]['approved'] += (act if act > 0 else est)
        if pr.status == 'Received':
            cost_by_complaint[cid]['actual'] += act

        cat_key = comp.category if comp else 'Other'
        cost_by_category[cat_key]['estimated'] += est
        if pr.status in ('Approved', 'Ordered', 'Received'):
            cost_by_category[cat_key]['approved'] += (act if act > 0 else est)
        if pr.status == 'Received':
            cost_by_category[cat_key]['actual'] += act

        loc_key = comp.location if comp else 'Campus'
        cost_by_location[loc_key]['estimated'] += est
        if pr.status in ('Approved', 'Ordered', 'Received'):
            cost_by_location[loc_key]['approved'] += (act if act > 0 else est)
        if pr.status == 'Received':
            cost_by_location[loc_key]['actual'] += act

        if st:
            cost_by_staff[st.id]['staff_name'] = st.name
            cost_by_staff[st.id]['department'] = st.department
            cost_by_staff[st.id]['estimated'] += est
            if pr.status in ('Approved', 'Ordered', 'Received'):
                cost_by_staff[st.id]['approved'] += (act if act > 0 else est)
            if pr.status == 'Received':
                cost_by_staff[st.id]['actual'] += act

        dt_ref = pr.created_at or datetime.utcnow()
        mk = dt_ref.strftime('%Y-%m')
        yk = dt_ref.strftime('%Y')
        monthly_exp[mk]['estimated'] += est
        yearly_exp[yk]['estimated'] += est
        if pr.status in ('Approved', 'Ordered', 'Received'):
            monthly_exp[mk]['approved'] += (act if act > 0 else est)
            yearly_exp[yk]['approved'] += (act if act > 0 else est)
        if pr.status == 'Received':
            monthly_exp[mk]['actual'] += act
            yearly_exp[yk]['actual'] += act

    inventory_value = round(sum(float(p.unit_cost or 0) * int(p.available_qty or 0) for p in parts), 2)

    return jsonify({
        'summary': {
            'estimated_maintenance_cost': round(estimated_maintenance_cost, 2),
            'approved_expenditure': round(approved_expenditure, 2),
            'actual_maintenance_cost': round(actual_maintenance_cost, 2),
            'total_purchase_cost': round(total_purchase_cost, 2),
            'pending_purchase_expenditure': round(pending_purchase_expenditure, 2),
            'approved_purchase_requests_count': approved_pr_count,
            'inventory_value': inventory_value,
        },
        'cost_per_complaint': sorted(cost_by_complaint.values(), key=lambda x: x['actual'] + x['estimated'], reverse=True),
        'cost_per_category': [{'category': k, **{kk: round(vv, 2) for kk, vv in v.items()}} for k, v in cost_by_category.items()],
        'cost_per_location': [{'location': k, **{kk: round(vv, 2) for kk, vv in v.items()}} for k, v in cost_by_location.items()],
        'cost_per_staff': [{'staff_id': k, **{kk: (round(vv, 2) if isinstance(vv, float) else vv) for kk, vv in v.items()}} for k, v in cost_by_staff.items()],
        'monthly_expenditure': [{'month': k, **{kk: round(vv, 2) for kk, vv in v.items()}} for k, v in sorted(monthly_exp.items())],
        'yearly_expenditure': [{'year': k, **{kk: round(vv, 2) for kk, vv in v.items()}} for k, v in sorted(yearly_exp.items())],
    }), 200


@analytics_bp.route('/activity', methods=['GET'])
@token_required(allowed_roles=['super_admin'])
def get_system_activity():
    """Super Admin system-wide audit trail across complaints, inventory, and purchases."""
    if request.current_user.role != 'super_admin':
        return jsonify({'error': 'Super Admin access required.'}), 403

    complaint_events = [h.to_dict() for h in ComplaintHistory.query.order_by(ComplaintHistory.timestamp.desc()).limit(40).all()]
    inventory_events = [t.to_dict() for t in InventoryTransaction.query.order_by(InventoryTransaction.created_at.desc()).limit(40).all()]
    purchase_events = [p.to_dict() for p in PurchaseRequest.query.order_by(PurchaseRequest.created_at.desc()).limit(40).all()]

    return jsonify({
        'complaint_events': complaint_events,
        'inventory_events': inventory_events,
        'purchase_events': purchase_events,
    }), 200
