from models import MaintenanceStaff, MaintenanceTask

CATEGORY_SKILL_MAP = {
    'Electrical': ['Electrical', 'Wiring', 'Inspection', 'Electrical Works'],
    'Plumbing': ['Plumbing', 'Pipe Fitting', 'Sanitation', 'Plumbing Services'],
    'Furniture': ['Carpentry', 'Furniture', 'Carpentry & Civil'],
    'Waste': ['Cleaning', 'Waste Management', 'Recycling', 'Campus Sanitation'],
    'Infrastructure': ['Carpentry', 'General Maintenance', 'Welding', 'Painting', 'Carpentry & Civil'],
    'Other': ['General Maintenance']
}

PRIORITY_WEIGHTS = {
    'Critical': 4.0,
    'High': 3.0,
    'Moderate': 2.0,
    'Medium': 2.0,
    'Low': 1.0,
}

ACTIVE_TASK_STATUSES = ['Assigned', 'Not Yet Started', 'In Progress', 'Pending']


def compute_staff_workload(staff: MaintenanceStaff) -> dict:
    """Compute active workload counts, weighted priority load, and effort hours."""
    active_tasks = staff.tasks.filter(MaintenanceTask.status.in_(ACTIVE_TASK_STATUSES)).all()
    high_count = 0
    moderate_count = 0
    low_count = 0
    weighted_load = 0.0
    effort_hours = 0.0

    for t in active_tasks:
        prio = (t.complaint.priority if t.complaint else 'Moderate') or 'Moderate'
        weight = PRIORITY_WEIGHTS.get(prio, 2.0)
        weighted_load += weight
        effort_hours += float(getattr(t, 'estimated_hours', 2.0) or 2.0)
        if prio in ('Critical', 'High'):
            high_count += 1
        elif prio in ('Moderate', 'Medium'):
            moderate_count += 1
        else:
            low_count += 1

    return {
        'active_count': len(active_tasks),
        'high_count': high_count,
        'moderate_count': moderate_count,
        'low_count': low_count,
        'weighted_load': round(weighted_load, 2),
        'effort_hours': round(effort_hours, 1),
    }


def recommend_staff_for_complaint(category: str, priority: str = 'Moderate', available_only: bool = True) -> list:
    """
    Fair and balanced staff recommendation & assignment scoring.

    Balances:
      1. Specialization & skill match for the complaint category
      2. Availability ('Available' over 'Busy', excluding 'On Leave' & disabled accounts)
      3. Weighted active workload (complaint count + priority weights + effort hours)
      4. Priority fairness (penalizes giving a high-priority ticket to staff who already
         hold disproportionately more high-priority tickets; avoids dumping all low-priority
         or all high-priority tickets on one technician).
    """
    target_skills = [s.lower() for s in CATEGORY_SKILL_MAP.get(category, ['General Maintenance'])]
    is_high_prio = priority in ('Critical', 'High')
    is_low_prio = priority == 'Low'

    staff_members = MaintenanceStaff.query.all()
    ranked_candidates = []

    for staff in staff_members:
        # Exclude deactivated user accounts
        if staff.user_account and staff.user_account.account_status != 'active':
            continue
        if available_only and staff.availability == 'On Leave':
            continue

        # Skill & specialization matching
        staff_skill_map = {s.skill_name.lower(): s.skill_name for s in staff.skills}
        skill_matches = [staff_skill_map[k] for k in staff_skill_map if k in target_skills]
        spec = (getattr(staff, 'specialization', None) or '').strip()
        dept = (staff.department or '').strip()
        spec_match = any(t in spec.lower() or t in dept.lower() for t in target_skills)
        if spec and spec_match and spec not in skill_matches:
            skill_matches.append(spec)

        has_skill_match = len(skill_matches) > 0
        load = compute_staff_workload(staff)

        # Scoring formula (higher = better candidate)
        score = 0.0
        if has_skill_match:
            score += 45.0 + (len(skill_matches) * 5.0)
        if staff.availability == 'Available':
            score += 25.0
        elif staff.availability == 'Busy':
            score += 5.0

        # Penalize overall weighted workload + active count + effort hours
        score -= (load['weighted_load'] * 6.0)
        score -= (load['active_count'] * 4.0)
        score -= (load['effort_hours'] * 1.0)

        # Fair priority distribution adjustment
        if is_high_prio:
            score -= (load['high_count'] * 12.0)
        elif is_low_prio:
            score -= (load['low_count'] * 6.0)
        else:
            score -= (load['moderate_count'] * 8.0)

        reason_parts = [
            f"Matches {', '.join(skill_matches)}" if has_skill_match else f"General ({dept})",
            staff.availability,
            f"Active: {load['active_count']} (H:{load['high_count']} M:{load['moderate_count']} L:{load['low_count']})",
            f"Effort: {load['effort_hours']}h"
        ]

        ranked_candidates.append({
            'staff': staff,
            'has_skill_match': has_skill_match,
            'matched_skills': list(skill_matches),
            'active_workload': load['active_count'],
            'workload_breakdown': load,
            'score': round(score, 2),
            'recommendation_reason': ' · '.join(reason_parts)
        })

    ranked_candidates.sort(
        key=lambda x: (
            x['score'],
            -x['workload_breakdown']['weighted_load'],
            -x['active_workload']
        ),
        reverse=True
    )
    return ranked_candidates
