"""End-to-end test of change-password and forgot/reset-password flows."""
import requests

BASE = 'http://127.0.0.1:5000/api'


def main():
    # 1. Login as admin
    r = requests.post(f'{BASE}/auth/login', json={
        'email': 'kalathooru.mech@side-edu.in', 'password': 'Kalathooru@Admin2026'})
    assert r.status_code == 200, r.text
    token = r.json()['token']
    h = {'Authorization': f'Bearer {token}'}
    print('PASS admin login')

    # 2. Change password
    r = requests.post(f'{BASE}/auth/change-password', headers=h, json={
        'current_password': 'Kalathooru@Admin2026',
        'new_password': 'NewSecure123',
        'confirm_password': 'NewSecure123'})
    assert r.status_code == 200, r.text
    print('PASS change password')

    # 3. Old password must now fail
    r = requests.post(f'{BASE}/auth/login', json={
        'email': 'kalathooru.mech@side-edu.in', 'password': 'Kalathooru@Admin2026'})
    assert r.status_code == 401, r.text
    print('PASS old password rejected')

    # 4. Login with new password
    r = requests.post(f'{BASE}/auth/login', json={
        'email': 'kalathooru.mech@side-edu.in', 'password': 'NewSecure123'})
    assert r.status_code == 200, r.text
    print('PASS new password login')

    # 5. Forgot password -> dev link (SMTP unconfigured)
    r = requests.post(f'{BASE}/auth/forgot-password', json={
        'email': 'kalathooru.mech@side-edu.in'})
    assert r.status_code == 200, r.text
    reset_link = r.json().get('dev_reset_link')
    assert reset_link, r.text
    token_part = reset_link.split('token=')[1]
    print('PASS forgot password returns reset link (dev)')

    # 6. Reset password via the token
    r = requests.post(f'{BASE}/auth/reset-password', json={
        'token': token_part, 'new_password': 'ResetPass99', 'confirm_password': 'ResetPass99'})
    assert r.status_code == 200, r.text
    print('PASS reset password')

    # 7. Token must now be single-use — reusing it must fail
    r = requests.post(f'{BASE}/auth/reset-password', json={
        'token': token_part, 'new_password': 'Another123', 'confirm_password': 'Another123'})
    assert r.status_code == 400, r.text
    print('PASS reset token single-use rejected')

    # 8. Invalid/expired token rejected
    r = requests.post(f'{BASE}/auth/reset-password', json={
        'token': 'bogus-token-123', 'new_password': 'Whatever123', 'confirm_password': 'Whatever123'})
    assert r.status_code == 400, r.text
    print('PASS bogus token rejected')

    # 9. Login with the reset password
    r = requests.post(f'{BASE}/auth/login', json={
        'email': 'kalathooru.mech@side-edu.in', 'password': 'ResetPass99'})
    assert r.status_code == 200, r.text
    print('PASS login with reset password')

    # 10. Restore the original admin password
    token2 = r.json()['token']
    r = requests.post(f'{BASE}/auth/change-password', headers={
        'Authorization': f'Bearer {token2}'}, json={
        'current_password': 'ResetPass99',
        'new_password': 'Kalathooru@Admin2026',
        'confirm_password': 'Kalathooru@Admin2026'})
    assert r.status_code == 200, r.text
    print('PASS password restored to original')

    # 11. Weak passwords rejected
    r = requests.post(f'{BASE}/auth/login', json={
        'email': 'kalathooru.mech@side-edu.in', 'password': 'Kalathooru@Admin2026'})
    token3 = r.json()['token']
    r = requests.post(f'{BASE}/auth/change-password', headers={
        'Authorization': f'Bearer {token3}'}, json={
        'current_password': 'Kalathooru@Admin2026',
        'new_password': 'short',
        'confirm_password': 'short'})
    assert r.status_code == 400, r.text
    print('PASS weak password rejected')

    # 12. Forgot password for unknown email must NOT leak account existence
    r = requests.post(f'{BASE}/auth/forgot-password', json={'email': 'noone@nowhere.com'})
    assert r.status_code == 200 and 'dev_reset_link' not in r.json(), r.text
    print('PASS unknown email forgot-password does not leak')

    print('\nALL AUTH FLOW TESTS PASSED')


if __name__ == '__main__':
    main()
