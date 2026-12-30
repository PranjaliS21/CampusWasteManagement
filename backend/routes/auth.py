import hashlib
import json
import os
import re
import secrets
import urllib.parse
import urllib.request
from functools import wraps
from datetime import datetime, timezone, timedelta

import jwt
from flask import Blueprint, request, jsonify, current_app
from google.auth.exceptions import GoogleAuthError
from google.auth.transport.requests import Request as GoogleRequest
from google.oauth2 import id_token

from models import db, User, PasswordResetToken, MaintenanceStaff
from services.mailer import send_password_reset_email

auth_bp = Blueprint('auth', __name__, url_prefix='/api/auth')

PASSWORD_MIN_LENGTH = 8


def verify_google_credential(credential, client_id):
    """Verify a Google Identity Services ID token against Google's public keys."""
    try:
        claims = id_token.verify_oauth2_token(
            credential,
            GoogleRequest(),
            audience=client_id
        )
        if claims.get('iss') not in ('accounts.google.com', 'https://accounts.google.com'):
            return None
        return claims
    except (ValueError, GoogleAuthError):
        return None


def verify_google_access_token(access_token, expected_client_id=None):
    """Verify a Google OAuth2 access_token via tokeninfo + userinfo endpoints."""
    try:
        tokeninfo_url = 'https://oauth2.googleapis.com/tokeninfo?' + urllib.parse.urlencode({'access_token': access_token})
        with urllib.request.urlopen(tokeninfo_url, timeout=8) as resp:
            info = json.loads(resp.read().decode('utf-8'))
        if expected_client_id and info.get('aud') != expected_client_id and info.get('azp') != expected_client_id:
            return None

        req = urllib.request.Request(
            'https://www.googleapis.com/oauth2/v3/userinfo',
            headers={'Authorization': f'Bearer {access_token}'}
        )
        with urllib.request.urlopen(req, timeout=8) as resp:
            userinfo = json.loads(resp.read().decode('utf-8'))
        return userinfo
    except Exception:
        return None


def exchange_google_auth_code(code, redirect_uri, client_id, client_secret):
    """Exchange an OAuth2 authorization code for an ID token and verify it."""
    try:
        body = urllib.parse.urlencode({
            'code': code,
            'client_id': client_id,
            'client_secret': client_secret,
            'redirect_uri': redirect_uri,
            'grant_type': 'authorization_code'
        }).encode('utf-8')
        req = urllib.request.Request(
            'https://oauth2.googleapis.com/token',
            data=body,
            headers={'Content-Type': 'application/x-www-form-urlencoded'}
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            tokens = json.loads(resp.read().decode('utf-8'))
        if tokens.get('id_token'):
            return verify_google_credential(tokens['id_token'], client_id)
        if tokens.get('access_token'):
            return verify_google_access_token(tokens['access_token'], client_id)
        return None
    except Exception:
        return None


def generate_token(user_id, role, secret_key):
    now = datetime.now(timezone.utc)
    payload = {
        'sub': str(user_id),
        'role': role,
        'exp': now + timedelta(days=7),
        'iat': now
    }
    return jwt.encode(payload, secret_key, algorithm='HS256')


def token_required(allowed_roles=None):
    """
    Validate Bearer JWT and enforce role-based access control.
    `super_admin` is explicitly granted access to all role-gated endpoints.
    """
    def decorator(f):
        @wraps(f)
        def decorated(*args, **kwargs):
            auth_header = request.headers.get('Authorization')
            if not auth_header:
                return jsonify({'error': 'Missing authorization token'}), 401

            try:
                parts = auth_header.split(' ')
                if len(parts) != 2 or parts[0].lower() != 'bearer':
                    return jsonify({'error': 'Invalid authorization header format.'}), 401
                token = parts[1]
                payload = jwt.decode(token, current_app.config['SECRET_KEY'], algorithms=['HS256'])
                current_user = db.session.get(User, int(payload['sub']))
                if not current_user or current_user.account_status != 'active':
                    return jsonify({'error': 'User not found or inactive'}), 401

                if allowed_roles:
                    effective_allowed = set(allowed_roles) | {'super_admin'}
                    if current_user.role not in effective_allowed:
                        return jsonify({'error': f'Access forbidden: required roles: {allowed_roles}'}), 403

                request.current_user = current_user
            except jwt.ExpiredSignatureError:
                return jsonify({'error': 'Session expired. Please log in again.'}), 401
            except (jwt.InvalidTokenError, ValueError, IndexError):
                return jsonify({'error': 'Invalid authorization token.'}), 401

            return f(*args, **kwargs)
        return decorated
    return decorator


def _validate_password_strength(password):
    if len(password) < PASSWORD_MIN_LENGTH:
        return f'Password must be at least {PASSWORD_MIN_LENGTH} characters long.'
    if not re.search(r'[A-Za-z]', password) or not re.search(r'\d', password):
        return 'Password must contain at least one letter and one number.'
    return None


def _hash_reset_token(raw_token):
    return hashlib.sha256(raw_token.encode('utf-8')).hexdigest()


@auth_bp.route('/register', methods=['POST'])
def register_student():
    """Open Student Registration. Always assigns role='student' and never allows privileged role selection."""
    data = request.get_json() or {}
    name = (data.get('name') or '').strip()
    email = (data.get('email') or '').strip().lower()
    password = data.get('password') or ''
    confirm_password = data.get('confirm_password') or password
    department = (data.get('department') or 'Campus Student').strip()
    phone = (data.get('phone') or '').strip() or None

    if not name or not email or not password:
        return jsonify({'error': 'Name, email, and password are required.'}), 400
    if not re.match(r'^[^\s@]+@[^\s@]+\.[^\s@]+$', email):
        return jsonify({'error': 'Please enter a valid email address.'}), 400
    if password != confirm_password:
        return jsonify({'error': 'Password and confirmation do not match.'}), 400

    strength_error = _validate_password_strength(password)
    if strength_error:
        return jsonify({'error': strength_error}), 400

    existing = User.query.filter_by(email=email).first()
    if existing:
        return jsonify({'error': 'An account with this email already exists. Please sign in.'}), 409

    # SECURITY: Never accept role from client request — student registration ALWAYS assigns 'student'.
    user = User(
        name=name,
        email=email,
        role='student',
        department=department,
        phone=phone,
        account_status='active',
        auth_provider='local'
    )
    user.set_password(password)
    db.session.add(user)
    db.session.commit()

    token = generate_token(user.id, user.role, current_app.config['SECRET_KEY'])
    return jsonify({
        'message': 'Student account created successfully.',
        'token': token,
        'user': user.to_dict()
    }), 201


@auth_bp.route('/login', methods=['POST'])
def login():
    data = request.get_json() or {}
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')

    if not email or not password:
        return jsonify({'error': 'Email and password are required.'}), 400

    user = User.query.filter_by(email=email).first()

    if not user or not user.check_password(password):
        return jsonify({'error': 'Invalid email address or password.'}), 401

    if user.account_status != 'active':
        return jsonify({'error': 'This account has been disabled. Contact the administrator.'}), 403

    token = generate_token(user.id, user.role, current_app.config['SECRET_KEY'])

    return jsonify({
        'message': 'Login successful',
        'token': token,
        'user': user.to_dict()
    }), 200


@auth_bp.route('/google/config', methods=['GET'])
def google_config():
    """Expose public Google OAuth Client ID to the frontend."""
    client_id = (current_app.config.get('GOOGLE_CLIENT_ID') or '').strip()
    return jsonify({
        'client_id': client_id,
        'configured': bool(client_id),
        'open_student_registration': bool(current_app.config.get('GOOGLE_AUTO_PROVISION_STUDENT', True)),
    }), 200


@auth_bp.route('/google', methods=['POST'])
def google_login():
    """
    Authenticate via Google OAuth (ID token credential, OAuth2 access_token, or auth code).
    - Verifies Google tokens securely on the backend when GOOGLE_CLIENT_ID is set.
    - Allows ANY valid Google account (Gmail, institutional, etc.) for Student registration.
    - Existing accounts (Admin, Staff, Super Admin, Student) preserve their exact DB role.
    - Never trusts frontend-provided roles.
    """
    data = request.get_json() or {}
    credential = (data.get('credential') or '').strip()
    access_token = (data.get('access_token') or '').strip()
    auth_code = (data.get('code') or '').strip()
    redirect_uri = (data.get('redirect_uri') or '').strip()

    if not credential and not access_token and not auth_code:
        return jsonify({'error': 'Google credential is required.'}), 400

    client_id = (current_app.config.get('GOOGLE_CLIENT_ID') or '').strip()
    client_secret = (current_app.config.get('GOOGLE_CLIENT_SECRET') or '').strip()
    claims = None

    if client_id:
        if credential:
            claims = verify_google_credential(credential, client_id)
        elif access_token:
            claims = verify_google_access_token(access_token, client_id)
        elif auth_code and client_secret:
            claims = exchange_google_auth_code(auth_code, redirect_uri, client_id, client_secret)

        if not claims or not claims.get('email') or not claims.get('email_verified', False):
            return jsonify({'error': 'Invalid or unverified Google token.'}), 401
    else:
        # Local development fallback when GOOGLE_CLIENT_ID is not yet configured in .env
        is_dev = current_app.config.get('FLASK_ENV') == 'development' or current_app.config.get('TESTING')
        if not is_dev:
            return jsonify({'error': 'Google OAuth is not configured on this server (missing GOOGLE_CLIENT_ID).'}), 503

        if access_token:
            claims = verify_google_access_token(access_token)
        elif credential:
            try:
                if credential.startswith('{') and credential.endswith('}'):
                    claims = json.loads(credential)
                elif '.' in credential:
                    claims = jwt.decode(credential, options={"verify_signature": False})
                elif re.match(r'^[^\s@]+@[^\s@]+\.[^\s@]+$', credential):
                    claims = {
                        'email': credential,
                        'name': credential.split('@')[0].replace('.', ' ').title(),
                        'email_verified': True
                    }
            except Exception:
                if re.match(r'^[^\s@]+@[^\s@]+\.[^\s@]+$', credential):
                    claims = {
                        'email': credential,
                        'name': credential.split('@')[0].replace('.', ' ').title(),
                        'email_verified': True
                    }

    if not claims or not claims.get('email'):
        return jsonify({'error': 'Could not verify email from Google account.'}), 401

    if claims.get('email_verified') is False:
        return jsonify({'error': 'Google account email is not verified.'}), 401

    email = claims['email'].strip().lower()
    if not re.match(r'^[^\s@]+@[^\s@]+\.[^\s@]+$', email):
        return jsonify({'error': 'Invalid email address returned from Google.'}), 400

    # Optional domain whitelist only if explicitly configured via env
    allowed_domains = current_app.config.get('ALLOWED_GOOGLE_DOMAINS') or []
    domain = email.split('@')[-1]
    if allowed_domains and domain not in allowed_domains:
        return jsonify({
            'error': 'Only authorized Google domains ('
                     + ', '.join('@' + d for d in allowed_domains)
                     + ') may sign in.'
        }), 403

    user = User.query.filter_by(email=email).first()

    if not user:
        if not current_app.config.get('GOOGLE_AUTO_PROVISION_STUDENT', True):
            return jsonify({'error': 'No CampusCare account is associated with this Google email.'}), 403

        name = (claims.get('name') or email.split('@')[0].replace('.', ' ').title()).strip()
        user = User(
            name=name,
            email=email,
            role='student',  # SECURITY: Always 'student' for new Google registrations
            department='Campus Student',
            account_status='active',
            auth_provider='google',
            google_sub=claims.get('sub')
        )
        user.set_password(secrets.token_urlsafe(32))
        db.session.add(user)
        db.session.commit()
    else:
        # Update google_sub if not recorded yet, without ever altering existing role
        if claims.get('sub') and not user.google_sub:
            user.google_sub = claims.get('sub')
            db.session.commit()

    if user.account_status != 'active':
        return jsonify({'error': 'This account has been disabled. Contact the administrator.'}), 403

    token = generate_token(user.id, user.role, current_app.config['SECRET_KEY'])
    return jsonify({
        'message': 'Google authentication successful',
        'token': token,
        'user': user.to_dict()
    }), 200


@auth_bp.route('/logout', methods=['POST'])
def logout():
    return jsonify({'message': 'Logged out successfully'}), 200


@auth_bp.route('/me', methods=['GET'])
@token_required()
def get_current_user():
    return jsonify({'user': request.current_user.to_dict()}), 200


@auth_bp.route('/change-password', methods=['POST'])
@token_required()
def change_password():
    """Authenticated password change (admin, staff, student, super_admin)."""
    user = request.current_user
    data = request.get_json() or {}
    current_password = data.get('current_password', '')
    new_password = data.get('new_password', '')
    confirm_password = data.get('confirm_password', '')

    if not user.check_password(current_password):
        return jsonify({'error': 'Current password is incorrect.'}), 400

    if new_password != confirm_password:
        return jsonify({'error': 'New password and confirmation do not match.'}), 400

    strength_error = _validate_password_strength(new_password)
    if strength_error:
        return jsonify({'error': strength_error}), 400

    user.set_password(new_password)
    db.session.commit()

    return jsonify({'message': 'Password changed successfully.'}), 200


@auth_bp.route('/forgot-password', methods=['POST'])
def forgot_password():
    """Issue a single-use, time-limited reset token and email the link to the user's own email."""
    data = request.get_json() or {}
    email = data.get('email', '').strip().lower()
    if not email:
        return jsonify({'error': 'Email address is required.'}), 400

    user = User.query.filter_by(email=email).first()

    generic = {'message': 'If that email is registered and active, a password reset link has been sent.'}
    if not user or user.account_status != 'active':
        return jsonify(generic), 200

    raw_token = secrets.token_urlsafe(32)
    expires_minutes = int(current_app.config.get('PASSWORD_RESET_EXPIRY_MINUTES', 30))

    reset = PasswordResetToken(
        user_id=user.id,
        token_hash=_hash_reset_token(raw_token),
        expires_at=datetime.utcnow() + timedelta(minutes=expires_minutes)
    )
    db.session.add(reset)
    db.session.commit()

    frontend_base = current_app.config.get('FRONTEND_BASE_URL', 'http://localhost:5173')
    reset_link = f"{frontend_base}/reset-password?token={raw_token}"

    send_password_reset_email(user.email, reset_link, expires_minutes=expires_minutes)

    response = dict(generic)
    if not (os.environ.get('SMTP_USER') and os.environ.get('SMTP_PASSWORD')):
        response['dev_reset_link'] = reset_link
    return jsonify(response), 200


@auth_bp.route('/reset-password', methods=['POST'])
def reset_password():
    """Consume a single-use reset token and set the new password."""
    data = request.get_json() or {}
    token = data.get('token', '').strip()
    new_password = data.get('new_password', '')
    confirm_password = data.get('confirm_password', '')

    if not token:
        return jsonify({'error': 'Reset token is required.'}), 400
    if new_password != confirm_password:
        return jsonify({'error': 'New password and confirmation do not match.'}), 400

    strength_error = _validate_password_strength(new_password)
    if strength_error:
        return jsonify({'error': strength_error}), 400

    reset = PasswordResetToken.query.filter_by(token_hash=_hash_reset_token(token)).first()
    if not reset or not reset.is_valid():
        return jsonify({'error': 'This reset link is invalid, expired, or already used.'}), 400

    user = db.session.get(User, reset.user_id)
    if not user or user.account_status != 'active':
        return jsonify({'error': 'Account no longer exists or is inactive.'}), 400

    user.set_password(new_password)
    reset.used_at = datetime.utcnow()
    db.session.commit()

    return jsonify({'message': 'Password has been reset. You can now log in with your new password.'}), 200


@auth_bp.route('/validate-reset-token', methods=['POST'])
def validate_reset_token():
    data = request.get_json() or {}
    token = data.get('token', '').strip()
    reset = PasswordResetToken.query.filter_by(token_hash=_hash_reset_token(token)).first() if token else None
    valid = bool(reset and reset.is_valid())
    return jsonify({'valid': valid}), 200


@auth_bp.route('/users', methods=['GET'])
@token_required(allowed_roles=['super_admin'])
def list_all_users():
    """Super Admin visibility into all accounts across Students, Admins, Staff, Super Admin."""
    if request.current_user.role != 'super_admin':
        return jsonify({'error': 'Only Super Admin can view all system user accounts.'}), 403

    role_filter = request.args.get('role')
    query = User.query
    if role_filter and role_filter != 'all':
        query = query.filter_by(role=role_filter)
    users = query.order_by(User.created_at.desc()).all()
    return jsonify({'users': [u.to_dict() for u in users]}), 200


@auth_bp.route('/users/<int:user_id>/status', methods=['PATCH'])
@token_required(allowed_roles=['super_admin'])
def update_user_status(user_id):
    """Super Admin only: activate/deactivate user accounts."""
    if request.current_user.role != 'super_admin':
        return jsonify({'error': 'Only Super Admin can manage privileged user status.'}), 403

    target = db.session.get(User, user_id)
    if not target:
        return jsonify({'error': 'User not found.'}), 404
    if target.id == request.current_user.id:
        return jsonify({'error': 'You cannot disable your own Super Admin account.'}), 400

    data = request.get_json() or {}
    status = data.get('account_status')
    if status not in ('active', 'disabled'):
        return jsonify({'error': 'account_status must be active or disabled.'}), 400

    target.account_status = status
    db.session.commit()
    return jsonify({'message': 'User status updated.', 'user': target.to_dict()}), 200


@auth_bp.route('/users/<int:user_id>/role', methods=['PATCH'])
@token_required(allowed_roles=['super_admin'])
def update_user_role(user_id):
    """Super Admin only: manage privileged account roles (never allows self-demotion)."""
    if request.current_user.role != 'super_admin':
        return jsonify({'error': 'Only Super Admin can manage user roles.'}), 403

    target = db.session.get(User, user_id)
    if not target:
        return jsonify({'error': 'User not found.'}), 404
    if target.id == request.current_user.id:
        return jsonify({'error': 'You cannot change your own Super Admin role.'}), 400

    data = request.get_json() or {}
    new_role = data.get('role')
    if new_role not in ('student', 'staff', 'admin'):
        return jsonify({'error': 'Allowed roles: student, staff, admin.'}), 400

    target.role = new_role
    if new_role == 'staff' and not target.staff_profile:
        db.session.add(MaintenanceStaff(
            user_id=target.id,
            name=target.name,
            email=target.email,
            phone=target.phone,
            department=target.department or 'General Maintenance',
            availability='Available'
        ))
    db.session.commit()
    return jsonify({'message': 'User role updated.', 'user': target.to_dict()}), 200
