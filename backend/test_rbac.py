"""Role-based authorization checks across all three account types."""
import os
import requests

BASE = 'http://127.0.0.1:5000/api'


def login(email, password):
    r = requests.post(f'{BASE}/auth/login', json={'email': email, 'password': password})
    assert r.status_code == 200, r.text
    return {'Authorization': f"Bearer {r.json()['token']}"}


def main():
    admin_h = login(os.environ.get('ADMIN_EMAIL', 'admin@example.com'), os.environ.get('ADMIN_PASSWORD', ''))
    staff_h = login(os.environ.get('MAINTENANCE_STAFF_EMAIL', 'staff@example.com'), os.environ.get('MAINTENANCE_STAFF_PASSWORD', ''))
    super_h = login(os.environ.get('SUPER_ADMIN_EMAIL', 'super@example.com'), os.environ.get('SUPER_ADMIN_PASSWORD', ''))

    # 1. Staff blocked from admin-only priority update
    r = requests.patch(f'{BASE}/complaints/CW001/priority', headers=staff_h, json={'priority': 'Low'})
    assert r.status_code == 403, r.text
    print('PASS staff blocked from admin endpoint (403)')

    # 2. Super admin (backend role) can use admin endpoints — sole authorized account
    r = requests.get(f'{BASE}/complaints', headers=super_h)
    assert r.status_code == 200, r.text
    print('PASS super_admin can access complaints')

    # 3. Unauthenticated access rejected
    r = requests.get(f'{BASE}/complaints')
    assert r.status_code == 401, r.text
    print('PASS unauthenticated /complaints -> 401')

    # 4. All three can read /auth/me
    for name, h in [('admin', admin_h), ('staff', staff_h), ('super_admin', super_h)]:
        r = requests.get(f'{BASE}/auth/me', headers=h)
        assert r.status_code == 200, r.text
    print('PASS /auth/me for all roles')

    print('\nALL RBAC TESTS PASSED')


if __name__ == '__main__':
    main()
