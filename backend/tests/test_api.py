import os
import sys
import unittest
import json
from unittest.mock import patch

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from app import create_app, seed_database_if_empty
from config import Config
from models import (
    db, User, Complaint, MaintenanceTask, MaintenanceItem,
    MaintenanceStaff, StaffSkill, SparePart, PurchaseRequest, InventoryTransaction
)


class TestConfig(Config):
    TESTING = True
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'

    @classmethod
    def get_database_uri(cls):
        return 'sqlite:///:memory:'


class CampusCareTestCase(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = create_app(TestConfig)
        cls.client = cls.app.test_client()

        with cls.app.app_context():
            db.create_all()
            seed_database_if_empty(cls.app)

            admin = User(name='Nagaraj Kalathooru', email='kalathooru.mech@side-edu.in', role='admin', department='Administration')
            admin.set_password(os.environ.get('TEST_ADMIN_PASSWORD', 'TestAdminPassword123'))
            super_admin = User(name='Pranjali', email='pranjali.24ad028@sode-edu.in', role='super_admin', department='Principal Office')
            super_admin.set_password(os.environ.get('TEST_SUPER_PASSWORD', 'TestSuperPassword123'))
            staff_user = User(name='Dinesh Poojary', email='dinesh.poojary@sode-edu.in', role='staff', department='Electrical Works')
            staff_user.set_password(os.environ.get('TEST_STAFF_PASSWORD', 'TestStaffPassword123'))
            staff_user2 = User(name='Arun Kumar', email='arun.test@sode-edu.in', role='staff', department='Plumbing Services')
            staff_user2.set_password('Arun@Staff2026')
            student = User(name='Test Student', email='student.one@gmail.com', role='student', department='CSE')
            student.set_password('Student@123')
            student2 = User(name='Other Student', email='student.two@gmail.com', role='student', department='ECE')
            student2.set_password('Student@123')
            db.session.add_all([admin, super_admin, staff_user, staff_user2, student, student2])
            db.session.flush()

            sp1 = MaintenanceStaff(user_id=staff_user.id, name='Dinesh Poojary', email='dinesh.poojary@sode-edu.in', department='Electrical Works', specialization='Electrical', availability='Available')
            sp2 = MaintenanceStaff(user_id=staff_user2.id, name='Arun Kumar', email='arun.test@sode-edu.in', department='Plumbing Services', specialization='Plumbing', availability='Available')
            db.session.add_all([sp1, sp2])
            db.session.flush()
            db.session.add(StaffSkill(staff_id=sp1.id, skill_name='Electrical'))
            db.session.add(StaffSkill(staff_id=sp2.id, skill_name='Plumbing'))

            c1 = Complaint(
                id='CW001', user_id=student.id, category='Electrical',
                title='Classroom fan switch broken', description='Switch sparking in room 101',
                location='ECE Block', priority='High', status='Approved',
                verification_status='Accepted as Genuine'
            )
            db.session.add(c1)
            db.session.flush()

            t1 = MaintenanceTask(complaint_id='CW001', staff_id=sp1.id, status='Assigned')
            db.session.add(t1)
            db.session.commit()

            cls.student_id = student.id
            cls.student2_id = student2.id
            cls.staff1_id = sp1.id
            cls.staff2_id = sp2.id
            cls.task1_id = t1.id

        def _tok(email, pwd):
            r = cls.client.post('/api/auth/login', json={'email': email, 'password': pwd})
            return {'Authorization': f"Bearer {r.get_json()['token']}"}

        cls.admin_headers = _tok('kalathooru.mech@side-edu.in', os.environ.get('TEST_ADMIN_PASSWORD', 'TestAdminPassword123'))
        cls.super_headers = _tok('pranjali.24ad028@sode-edu.in', os.environ.get('TEST_SUPER_PASSWORD', 'TestSuperPassword123'))
        cls.staff_headers = _tok('dinesh.poojary@sode-edu.in', os.environ.get('TEST_STAFF_PASSWORD', 'TestStaffPassword123'))
        cls.staff2_headers = _tok('arun.test@sode-edu.in', 'Arun@Staff2026')
        cls.student_headers = _tok('student.one@gmail.com', 'Student@123')
        cls.student2_headers = _tok('student.two@gmail.com', 'Student@123')

    def test_01_health_check(self):
        response = self.client.get('/api/health')
        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertEqual(data['status'], 'healthy')

    def test_02_login_and_rbac_enforcement(self):
        # Unauthenticated blocked on protected routes
        self.assertEqual(self.client.get('/api/complaints').status_code, 401)
        self.assertEqual(self.client.get('/api/staff').status_code, 401)
        self.assertEqual(self.client.get('/api/tasks').status_code, 401)
        self.assertEqual(self.client.get('/api/inventory').status_code, 401)
        self.assertEqual(self.client.get('/api/analytics/summary').status_code, 401)

        # Student blocked from admin/staff endpoints
        self.assertEqual(self.client.get('/api/staff', headers=self.student_headers).status_code, 403)
        self.assertEqual(self.client.get('/api/tasks', headers=self.student_headers).status_code, 403)
        self.assertEqual(self.client.get('/api/inventory', headers=self.student_headers).status_code, 403)
        self.assertEqual(self.client.get('/api/analytics/summary', headers=self.student_headers).status_code, 403)
        self.assertEqual(self.client.get('/api/auth/users', headers=self.admin_headers).status_code, 403)

        # Super Admin has access to all endpoints
        self.assertEqual(self.client.get('/api/auth/users', headers=self.super_headers).status_code, 200)
        self.assertEqual(self.client.get('/api/analytics/summary', headers=self.super_headers).status_code, 200)

    @patch('routes.auth.verify_google_credential')
    def test_03_google_login_gmail_student_and_existing_admin(self, verify_credential):
        self.app.config['GOOGLE_CLIENT_ID'] = 'test-client-id'
        self.app.config['GOOGLE_AUTO_PROVISION_STUDENT'] = True

        # Open Gmail student registration via Google OAuth
        verify_credential.return_value = {
            'email': 'new.student@gmail.com',
            'name': 'New Gmail Student',
            'email_verified': True,
            'sub': 'google-sub-123'
        }
        r = self.client.post('/api/auth/google', json={'credential': 'valid-google-token'})
        self.assertEqual(r.status_code, 200)
        data = r.get_json()
        self.assertEqual(data['user']['role'], 'student')
        self.assertEqual(data['user']['email'], 'new.student@gmail.com')

        # Existing Admin logging in via Google keeps exact 'admin' role
        verify_credential.return_value = {
            'email': 'KALATHOORU.MECH@SIDE-EDU.IN',
            'email_verified': True,
            'sub': 'google-sub-admin'
        }
        r2 = self.client.post('/api/auth/google', json={'credential': 'valid-admin-token'})
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r2.get_json()['user']['role'], 'admin')

        # Unverified token rejected
        verify_credential.return_value = {'email': 'x@gmail.com', 'email_verified': False}
        self.assertEqual(self.client.post('/api/auth/google', json={'credential': 'bad'}).status_code, 401)

    def test_04_student_open_registration_and_isolation(self):
        # Even if client tries to inject role='admin', backend must force role='student'
        r = self.client.post('/api/auth/register', json={
            'name': 'Self Registered Student',
            'email': 'open.student@yahoo.com',
            'password': 'Password123',
            'confirm_password': 'Password123',
            'role': 'admin'
        })
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.get_json()['user']['role'], 'student')

        # Student 2 cannot view Student 1's complaint CW001
        r_forbid = self.client.get('/api/complaints/CW001', headers=self.student2_headers)
        self.assertEqual(r_forbid.status_code, 403)

    def test_05_complaint_verification_balanced_dispatch_and_resolution_flow(self):
        # Student creates complaint
        r = self.client.post('/api/complaints', headers=self.student_headers, json={
            'title': 'Burst water pipe in hostel',
            'category': 'Plumbing',
            'location': 'Boys Hostel',
            'description': 'Major leak flooding corridor near staircase.'
        })
        self.assertEqual(r.status_code, 201)
        cid = r.get_json()['complaint']['id']

        # Cannot assign before Admin genuine verification
        r_unverified = self.client.post('/api/tasks/auto-assign', headers=self.admin_headers, json={'complaint_id': cid})
        self.assertEqual(r_unverified.status_code, 400)

        # Admin verifies as genuine with High priority
        r_rev = self.client.post(f'/api/complaints/{cid}/review', headers=self.admin_headers, json={
            'action': 'Approve',
            'priority': 'High',
            'remarks': 'Verified genuine plumbing emergency.'
        })
        self.assertEqual(r_rev.status_code, 200)
        self.assertEqual(r_rev.get_json()['complaint']['verification_status'], 'Accepted as Genuine')

        # Fair & balanced auto-assign selects Plumbing specialist Arun Kumar
        r_assign = self.client.post('/api/tasks/auto-assign', headers=self.admin_headers, json={'complaint_id': cid})
        self.assertEqual(r_assign.status_code, 201)
        task_id = r_assign.get_json()['task']['id']
        self.assertEqual(r_assign.get_json()['task']['staff_id'], self.staff2_id)

        # Staff 1 (Dinesh) CANNOT update Staff 2's (Arun) task
        r_cross = self.client.patch(f'/api/tasks/{task_id}/status', headers=self.staff_headers, json={'status': 'In Progress'})
        self.assertEqual(r_cross.status_code, 403)

        # Staff 2 marks work completed -> must transition to Awaiting Admin Verification (NOT Resolved!)
        r_done = self.client.patch(f'/api/tasks/{task_id}/status', headers=self.staff2_headers, json={
            'status': 'Resolved',
            'resolution_summary': 'Replaced cracked elbow joint and tested water pressure.',
            'time_taken_hours': 2.0
        })
        self.assertEqual(r_done.status_code, 200)
        self.assertEqual(r_done.get_json()['task']['status'], 'Awaiting Admin Verification')

        # Admin confirms resolution -> transitions to Resolved + notifies student
        r_confirm = self.client.post(f'/api/complaints/{cid}/verify-resolution', headers=self.admin_headers, json={
            'action': 'Confirm',
            'remarks': 'Inspected corridor, no leak remaining.'
        })
        self.assertEqual(r_confirm.status_code, 200)
        self.assertEqual(r_confirm.get_json()['complaint']['status'], 'Resolved')

    def test_06_inventory_and_purchase_request_lifecycle(self):
        # Staff submits purchase request for assigned task
        r_pr = self.client.post('/api/purchase-requests', headers=self.staff_headers, json={
            'complaint_id': 'CW001',
            'part_name': '32A Heavy Duty Isolator Switch',
            'specifications': 'Modular DIN rail 32A',
            'quantity_requested': 4,
            'estimated_unit_price': 250.0,
            'reason': 'Replacing burnt switchboard unit'
        })
        self.assertEqual(r_pr.status_code, 201)
        pr_data = r_pr.get_json()['purchase_request']
        self.assertEqual(pr_data['estimated_total_cost'], 1000.0)
        pr_id = pr_data['id']

        # Staff cannot approve own purchase request
        r_forbid = self.client.post(f'/api/purchase-requests/{pr_id}/review', headers=self.staff_headers, json={'action': 'Approve'})
        self.assertEqual(r_forbid.status_code, 403)

        # Admin approves -> inventory should NOT update yet
        r_appr = self.client.post(f'/api/purchase-requests/{pr_id}/review', headers=self.admin_headers, json={
            'action': 'Approve',
            'approved_quantity': 4,
            'actual_unit_price': 225.0,
            'purchase_reference': 'PO-2026-101'
        })
        self.assertEqual(r_appr.status_code, 200)
        self.assertEqual(r_appr.get_json()['purchase_request']['actual_total_cost'], 900.0)
        self.assertFalse(r_appr.get_json()['purchase_request']['inventory_updated'])

        # Admin marks received -> inventory updates ONCE
        r_rec = self.client.post(f'/api/purchase-requests/{pr_id}/receive', headers=self.admin_headers, json={})
        self.assertEqual(r_rec.status_code, 200)
        self.assertEqual(r_rec.get_json()['part']['available_qty'], 4)

        # Duplicate receive blocked
        r_dup = self.client.post(f'/api/purchase-requests/{pr_id}/receive', headers=self.admin_headers, json={})
        self.assertEqual(r_dup.status_code, 400)

        # Negative inventory adjustment blocked
        part_id = r_rec.get_json()['part']['id']
        r_neg = self.client.patch(f'/api/inventory/{part_id}', headers=self.admin_headers, json={'available_qty': -5})
        self.assertEqual(r_neg.status_code, 400)

        # Financial analytics includes the actual purchase cost
        r_fin = self.client.get('/api/analytics/financials', headers=self.admin_headers)
        self.assertEqual(r_fin.status_code, 200)
        self.assertGreaterEqual(r_fin.get_json()['summary']['total_purchase_cost'], 900.0)


if __name__ == '__main__':
    unittest.main()
