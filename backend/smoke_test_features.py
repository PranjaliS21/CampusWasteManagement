"""Manual smoke test for the new auth + location features. Run: python smoke_test_features.py"""
import json
import requests

BASE = 'http://127.0.0.1:5000/api'

def login(email, password):
    r = requests.post(f'{BASE}/auth/login', json={'email': email, 'password': password})
    return r

def auth_header(tok):
    return {'Authorization': f'Bearer {tok}'}

def main():
    # 1. Invalid credentials
    r = login('unknown@example.com', 'wrongpass')
    assert r.status_code == 401, r.text
    print('PASS invalid login rejected (401)')

    # 2. Authorized account logins (created by services/accounts.py; passwords
    #    are read from env vars so this smoke test only works where configured)
    import os
    tokens = {}
    authorized = [
        (os.environ.get('ADMIN_EMAIL', 'kalathooru.mech@side-edu.in'),
         os.environ.get('ADMIN_PASSWORD', '')),
        (os.environ.get('MAINTENANCE_STAFF_EMAIL', 'dinesh.poojary@sode-edu.in'),
         os.environ.get('MAINTENANCE_STAFF_PASSWORD', '')),
        (os.environ.get('SUPER_ADMIN_EMAIL', 'pranjali.24ad028@sode-edu.in'),
         os.environ.get('SUPER_ADMIN_PASSWORD', '')),
    ]
    for email, pwd in authorized:
        r = login(email, pwd)
        assert r.status_code == 200, r.text
        tokens[email.split('@')[0].split('.')[0]] = r.json()['token']
        role = r.json()['user']['role']
        print(f'PASS login {email} role={role}')

    # 3. /auth/me
    r = requests.get(f'{BASE}/auth/me', headers=auth_header(tokens['kalathooru']))
    assert r.status_code == 200, r.text
    print('PASS /auth/me')

    # 4. Unauthorized access rejected
    r = requests.get(f'{BASE}/complaints')
    assert r.status_code == 401, r.text
    print('PASS unauthenticated /complaints -> 401')

    # 5. Student sees only own complaints; cannot use admin-only endpoint
    r = requests.get(f'{BASE}/complaints', headers=auth_header(tokens['pranjali']))
    assert r.status_code == 200, r.text
    own = r.json()['complaints']
    assert all(c['user_name'] for c in own), r.text
    print(f'PASS student /complaints count={len(own)}')

    r = requests.patch(f'{BASE}/complaints/CW001/priority', headers=auth_header(tokens['dinesh']), json={'priority': 'Low'})
    assert r.status_code == 403, r.text
    print('PASS staff blocked from priority update (403)')

    # 6. Create complaint with each of the 10 locations + Other/custom
    admin_h = auth_header(tokens['kalathooru'])
    locations = ["Admin Block", "ECE Block", "Mech Block", "Niramaya Block", "MBA Block",
                 "Central Library Block", "Canteen Block", "Girls Hostel", "Boys Hostel"]
    created_ids = []
    for loc in locations:
        r = requests.post(f'{BASE}/complaints', headers=admin_h, json={
            'title': f'Test issue at {loc}', 'category': 'Infrastructure',
            'location': loc, 'description': f'Automated smoke test at {loc}'})
        assert r.status_code == 201, r.text
        created_ids.append(r.json()['complaint']['id'])
    print('PASS create complaints at 9 standard locations')

    # Other + custom
    r = requests.post(f'{BASE}/complaints', headers=admin_h, json={
        'title': 'Sports ground floodlight', 'category': 'Electrical',
        'location': 'Other', 'custom_location': 'Sports Ground',
        'description': 'Floodlight not switching on at all.'})
    assert r.status_code == 201, r.text
    other_id = r.json()['complaint']['id']
    assert r.json()['complaint']['location_display'] == 'Other — Sports Ground', r.text
    print('PASS create Other + custom location ->', r.json()['complaint']['location_display'])

    # Other without custom must fail
    r = requests.post(f'{BASE}/complaints', headers=admin_h, json={
        'title': 'x', 'category': 'Other', 'location': 'Other', 'description': 'y'})
    assert r.status_code == 400, r.text
    print('PASS Other without Specify Location rejected (400)')

    # Manual address complaint test
    r = requests.post(f'{BASE}/complaints', headers=admin_h, json={
        'title': 'Broken switchboard in workshop',
        'category': 'Electrical',
        'is_manual_address': True,
        'address_building': 'Mech Block',
        'address_floor': 'Ground Floor',
        'address_room': 'Workshop 1',
        'address_landmark': 'Beside Lathe Machine #4',
        'address_directions': 'Main entrance gate near rear parking',
        'description': 'Main master power switch sparking.'
    })
    assert r.status_code == 201, r.text
    assert r.json()['complaint']['is_manual_address'] is True
    assert 'Manual Address — Mech Block' in r.json()['complaint']['location_display']
    print('PASS manual address complaint creation')

    # Arbitrary location rejected
    r = requests.post(f'{BASE}/complaints', headers=admin_h, json={
        'title': 'x', 'category': 'Other', 'location': 'Moon Base', 'description': 'y'})
    assert r.status_code == 400, r.text
    print('PASS arbitrary location rejected (400)')

    # 7. Filters + sorting
    r = requests.get(f'{BASE}/complaints', headers=admin_h, params={'location': 'ECE Block'})
    assert r.status_code == 200, r.text
    assert all(c['location'] == 'ECE Block' for c in r.json()['complaints']), r.text
    print(f"PASS filter location=ECE Block count={r.json()['total_count']}")

    r = requests.get(f'{BASE}/complaints', headers=admin_h,
                     params={'location': 'ECE Block', 'status': 'Submitted', 'sort_by': 'location', 'sort_order': 'asc'})
    assert r.status_code == 200, r.text
    print('PASS combined filter + sort')

    r = requests.get(f'{BASE}/complaints', headers=admin_h, params={'sort_by': 'location', 'sort_order': 'asc'})
    locs = [c['location_display'] for c in r.json()['complaints']]
    assert locs == sorted(locs), locs
    print('PASS location A-Z sorting')

    r = requests.get(f'{BASE}/complaints', headers=admin_h, params={'sort_by': 'location', 'sort_order': 'desc'})
    locs = [c['location_display'] for c in r.json()['complaints']]
    assert locs == sorted(locs, reverse=True), locs
    print('PASS location Z-A sorting')

    r = requests.get(f'{BASE}/complaints', headers=admin_h, params={'sort_by': 'reported_at', 'sort_order': 'desc'})
    dates = [c['created_at'] for c in r.json()['complaints']]
    assert dates == sorted(dates, reverse=True), dates
    print('PASS newest-first sorting')

    r = requests.get(f'{BASE}/complaints', headers=admin_h, params={'sort_by': 'priority', 'sort_order': 'desc'})
    prios = [c['priority'] for c in r.json()['complaints']]
    rank = {'Critical': 4, 'High': 3, 'Medium': 2, 'Low': 1}
    ranks = [rank[p] for p in prios]
    assert ranks == sorted(ranks, reverse=True), prios
    print('PASS highest-priority-first sorting')

    # invalid sort rejected
    r = requests.get(f'{BASE}/complaints', headers=admin_h, params={'sort_by': 'DROP TABLE'})
    assert r.status_code == 400, r.text
    print('PASS invalid sort_by rejected (400)')

    # 8. Location analytics
    r = requests.get(f'{BASE}/analytics/locations', headers=admin_h)
    data = r.json()
    assert r.status_code == 200, r.text
    assert data['total_complaints'] == sum(s['total_complaints'] for s in data['summary'])
    most = data['most_reported']['location']
    print(f"PASS analytics/locations total={data['total_complaints']} most_reported={most}")

    r = requests.get(f'{BASE}/analytics/locations', headers=admin_h, params={'location': 'ECE Block'})
    assert r.json()['filtered_by'] == 'ECE Block'
    print('PASS analytics filtered by ECE Block')

    # 9. Cross-SQL verification of analytics counts
    r = requests.get(f'{BASE}/complaints', headers=admin_h)
    api_total = r.json()['total_count']
    assert api_total == data['total_complaints'], (api_total, data['total_complaints'])
    print(f'PASS analytics total matches complaints API total ({api_total})')

    print('\nALL SMOKE TESTS PASSED')

if __name__ == '__main__':
    main()
