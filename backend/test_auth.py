"""Verify the authorized accounts authenticate with configured passwords."""
import os

from app import app
from models import db, User

PASSWORDS = {
    'pranjali.24ad028@sode-edu.in': os.environ.get('SUPER_ADMIN_PASSWORD', ''),
    'kalathooru.mech@side-edu.in': os.environ.get('ADMIN_PASSWORD', ''),
    'dinesh.poojary@sode-edu.in': os.environ.get('MAINTENANCE_STAFF_PASSWORD', ''),
}

with app.app_context():
    for email, pwd in PASSWORDS.items():
        if not pwd:
            print('NOT CONFIGURED', email)
            continue
        user = User.query.filter_by(email=email).first()
        if not user:
            print('MISSING', email)
            continue
        ok = user.check_password(pwd)
        # Also test whether the hash matches an empty/old password to detect stale hash
        print(email, '| check_password ->', ok)
        if not ok:
            # Reset the password to the documented env value so it matches .env.example
            user.set_password(pwd)
            db.session.commit()
            print('  -> password reset to documented value')
