"""Account initialization service.

Creates the real, authorized accounts for the CampusCare system:

  1. SUPER_ADMIN — Pranjali (pranjali.24ad028@sode-edu.in) — sole account with
     access to all three dashboards (Student / Admin / Maintenance Staff).
  2. ADMIN — Nagaraj Kalathooru (kalathooru.mech@side-edu.in).
  3. MAINTENANCE STAFF — Dinesh Poojary (institutional email confirmed before
     deployment; placeholder institutional address configured via env var).

Initial passwords are read from environment variables (never hardcoded), and
are only set when the account does not already exist, so re-running this
script never overwrites a changed password.
"""

import os

from app import app, db
from models import User, MaintenanceStaff

SUPER_ADMIN_EMAIL = os.environ.get('SUPER_ADMIN_EMAIL', 'pranjali.24ad028@sode-edu.in')
SUPER_ADMIN_NAME = os.environ.get('SUPER_ADMIN_NAME', 'Pranjali')
SUPER_ADMIN_PASSWORD = os.environ.get('SUPER_ADMIN_PASSWORD', '')

ADMIN_EMAIL = os.environ.get('ADMIN_EMAIL', 'kalathooru.mech@side-edu.in')
ADMIN_NAME = os.environ.get('ADMIN_NAME', 'Nagaraj Kalathooru')
ADMIN_PASSWORD = os.environ.get('ADMIN_PASSWORD', '')

STAFF_EMAIL = os.environ.get('MAINTENANCE_STAFF_EMAIL', 'dinesh.poojary@sode-edu.in')
STAFF_NAME = os.environ.get('MAINTENANCE_STAFF_NAME', 'Dinesh Poojary')
STAFF_PASSWORD = os.environ.get('MAINTENANCE_STAFF_PASSWORD', '')


def _ensure_user(email, name, role, password, department, phone=None, staff_profile=False):
    """Create the account only if it does not already exist."""
    existing = User.query.filter_by(email=email).first()
    if existing:
        return None

    user = User(name=name, email=email, role=role, department=department, phone=phone)
    user.set_password(password)
    db.session.add(user)
    db.session.flush()

    if staff_profile:
        db.session.add(MaintenanceStaff(
            user_id=user.id,
            name=name,
            email=email,
            phone=phone,
            department=department,
            availability='Available',
        ))
    return user


def ensure_authorized_accounts():
    """Idempotently create the authorized accounts. Prints created/skipped."""
    created, skipped = [], []

    plans = [
        (SUPER_ADMIN_EMAIL, SUPER_ADMIN_NAME, 'super_admin', SUPER_ADMIN_PASSWORD,
         'Office of the Principal', None, False),
        (ADMIN_EMAIL, ADMIN_NAME, 'admin', ADMIN_PASSWORD,
         'Campus Estate Administration', None, False),
        (STAFF_EMAIL, STAFF_NAME, 'staff', STAFF_PASSWORD,
         'General Maintenance', None, True),
    ]

    plans = [plan for plan in plans if plan[3]]

    with app.app_context():
        db.create_all()
        for email, name, role, password, dept, phone, staff_profile in plans:
            if User.query.filter_by(email=email).first():
                skipped.append(email)
                continue
            user = _ensure_user(email, name, role, password, dept, phone, staff_profile)
            if user:
                created.append(email)
        db.session.commit()

    print('[CampusCare Accounts] Initialization complete.')
    for e in created:
        print(f'  created : {e}')
    for e in skipped:
        print(f'  skipped (already exists): {e}')


if __name__ == '__main__':
    ensure_authorized_accounts()
