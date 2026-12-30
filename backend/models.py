from datetime import datetime, timezone
from flask_sqlalchemy import SQLAlchemy
import bcrypt

db = SQLAlchemy()


def utc_now():
    return datetime.now(timezone.utc)


class User(db.Model):
    __tablename__ = 'users'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(150), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False, default='student')  # 'student', 'admin', 'staff', 'super_admin'
    department = db.Column(db.String(120), nullable=True)
    phone = db.Column(db.String(20), nullable=True)
    account_status = db.Column(db.String(20), nullable=False, default='active')  # 'active', 'disabled'
    auth_provider = db.Column(db.String(20), nullable=False, default='local')  # 'local', 'google'
    google_sub = db.Column(db.String(128), nullable=True)
    created_at = db.Column(db.DateTime, default=utc_now)
    updated_at = db.Column(db.DateTime, default=utc_now, onupdate=utc_now)

    # Relationships
    complaints = db.relationship('Complaint', backref='author', lazy='dynamic')
    staff_profile = db.relationship('MaintenanceStaff', backref='user_account', uselist=False)

    def set_password(self, password):
        salt = bcrypt.gensalt()
        self.password_hash = bcrypt.hashpw(password.encode('utf-8'), salt).decode('utf-8')

    def check_password(self, password):
        if not self.password_hash:
            return False
        return bcrypt.checkpw(password.encode('utf-8'), self.password_hash.encode('utf-8'))

    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'email': self.email,
            'role': self.role,
            'department': self.department,
            'phone': self.phone,
            'account_status': self.account_status,
            'auth_provider': getattr(self, 'auth_provider', 'local') or 'local',
            'created_at': self.created_at.isoformat() if self.created_at else None
        }


class MaintenanceStaff(db.Model):
    __tablename__ = 'maintenance_staff'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='SET NULL'), nullable=True, unique=True)
    name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(150), unique=True, nullable=False)
    phone = db.Column(db.String(20), nullable=True)
    department = db.Column(db.String(120), nullable=False, default='General Maintenance')
    specialization = db.Column(db.String(150), nullable=True)
    availability = db.Column(db.String(20), nullable=False, default='Available')  # 'Available', 'Busy', 'On Leave'
    created_at = db.Column(db.DateTime, default=utc_now)
    updated_at = db.Column(db.DateTime, default=utc_now, onupdate=utc_now)

    # Relationships
    skills = db.relationship('StaffSkill', backref='staff', cascade='all, delete-orphan', lazy='joined')
    tasks = db.relationship('MaintenanceTask', backref='assigned_staff', lazy='dynamic')

    def to_dict(self):
        active_statuses = ['Assigned', 'Not Yet Started', 'In Progress', 'Pending']
        all_tasks = self.tasks.all()
        active_tasks = [t for t in all_tasks if t.status in active_statuses]
        completed_tasks = [
            t for t in all_tasks
            if t.status in ('Resolved', 'Awaiting Admin Verification') or (t.complaint and t.complaint.status == 'Resolved')
        ]
        pending_tasks = [t for t in all_tasks if t.status == 'Pending']

        high_count = 0
        moderate_count = 0
        low_count = 0
        for t in active_tasks:
            prio = (t.complaint.priority if t.complaint else 'Moderate') or 'Moderate'
            if prio in ('Critical', 'High'):
                high_count += 1
            elif prio in ('Moderate', 'Medium'):
                moderate_count += 1
            else:
                low_count += 1

        account_status = self.user_account.account_status if self.user_account else 'active'

        return {
            'id': self.id,
            'user_id': self.user_id,
            'name': self.name,
            'email': self.email,
            'phone': self.phone,
            'department': self.department,
            'specialization': getattr(self, 'specialization', None) or (self.skills[0].skill_name if self.skills else self.department),
            'availability': self.availability,
            'account_status': account_status,
            'workload': len(active_tasks),
            'completed_count': len(completed_tasks),
            'pending_count': len(pending_tasks),
            'total_assigned_count': len(all_tasks),
            'priority_breakdown': {
                'high': high_count,
                'moderate': moderate_count,
                'low': low_count,
            },
            'skills': [s.skill_name for s in self.skills]
        }


class StaffSkill(db.Model):
    __tablename__ = 'staff_skills'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    staff_id = db.Column(db.Integer, db.ForeignKey('maintenance_staff.id', ondelete='CASCADE'), nullable=False)
    skill_name = db.Column(db.String(80), nullable=False)
    proficiency_level = db.Column(db.String(30), nullable=False, default='Intermediate')
    created_at = db.Column(db.DateTime, default=utc_now)

    __table_args__ = (
        db.UniqueConstraint('staff_id', 'skill_name', name='uk_staff_skill'),
    )

    def to_dict(self):
        return {
            'id': self.id,
            'staff_id': self.staff_id,
            'skill_name': self.skill_name,
            'proficiency_level': self.proficiency_level
        }


class Complaint(db.Model):
    __tablename__ = 'complaints'

    id = db.Column(db.String(20), primary_key=True)  # e.g. 'CW001'
    user_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='RESTRICT'), nullable=False)
    category = db.Column(db.String(50), nullable=False)
    title = db.Column(db.String(200), nullable=False)
    description = db.Column(db.Text, nullable=False)
    location = db.Column(db.String(200), nullable=False)
    custom_location = db.Column(db.String(200), nullable=True)
    is_manual_address = db.Column(db.Boolean, default=False, nullable=False)
    address_building = db.Column(db.String(100), nullable=True)
    address_floor = db.Column(db.String(50), nullable=True)
    address_room = db.Column(db.String(50), nullable=True)
    address_landmark = db.Column(db.String(150), nullable=True)
    address_directions = db.Column(db.Text, nullable=True)
    photo_url = db.Column(db.String(255), nullable=True)
    priority = db.Column(db.String(20), nullable=False, default='Moderate')  # 'High', 'Moderate', 'Low' (legacy: 'Critical', 'Medium')
    status = db.Column(db.String(40), nullable=False, default='Submitted')
    # Verification & Resolution fields
    verification_status = db.Column(db.String(40), nullable=False, default='Submitted')  # 'Submitted', 'Under Verification', 'Accepted as Genuine', 'Rejected'
    verification_remarks = db.Column(db.Text, nullable=True)
    rejection_reason = db.Column(db.Text, nullable=True)
    resolution_summary = db.Column(db.Text, nullable=True)
    resolution_proof_url = db.Column(db.String(255), nullable=True)
    verified_at = db.Column(db.DateTime, nullable=True)
    verified_by = db.Column(db.Integer, nullable=True)
    estimated_effort_hours = db.Column(db.Float, nullable=False, default=2.0)

    created_at = db.Column(db.DateTime, default=datetime.utcnow, index=True)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    resolved_at = db.Column(db.DateTime, nullable=True)

    # Relationships
    tasks = db.relationship('MaintenanceTask', backref='complaint', cascade='all, delete-orphan', lazy='dynamic')
    history = db.relationship('ComplaintHistory', backref='complaint', cascade='all, delete-orphan', lazy='dynamic', order_by='ComplaintHistory.timestamp.desc()')

    def derive_verification_status(self):
        v = getattr(self, 'verification_status', None)
        if v and v != 'Submitted':
            return v
        if self.status == 'Rejected':
            return 'Rejected'
        if self.status == 'Under Review':
            return 'Under Verification'
        if self.status in ('Approved', 'Assigned', 'Not Yet Started', 'In Progress', 'Pending', 'Awaiting Admin Verification', 'Resolved'):
            return 'Accepted as Genuine'
        return 'Submitted'

    def to_dict(self):
        author_name = self.author.name if self.author else "Campus User"
        author_email = self.author.email if self.author else None
        active_task = self.tasks.order_by(MaintenanceTask.id.desc()).first()
        assigned_name = active_task.assigned_staff.name if (active_task and active_task.assigned_staff) else None
        assigned_staff_id = active_task.staff_id if active_task else None

        location_display = self.location
        if getattr(self, 'is_manual_address', False) and getattr(self, 'address_building', None):
            parts = [self.address_building]
            if getattr(self, 'address_floor', None):
                parts.append(f"Floor: {self.address_floor}")
            if getattr(self, 'address_room', None):
                parts.append(f"Room: {self.address_room}")
            addr = ", ".join(parts)
            if getattr(self, 'address_landmark', None):
                addr += f" (Near {self.address_landmark})"
            location_display = f"Manual Address — {addr}"
        elif self.location == 'Other' and self.custom_location:
            location_display = f"Other — {self.custom_location}"

        return {
            'id': self.id,
            'user_id': self.user_id,
            'user_name': author_name,
            'user_email': author_email,
            'category': self.category,
            'title': self.title,
            'description': self.description,
            'location': self.location,
            'custom_location': self.custom_location,
            'is_manual_address': bool(getattr(self, 'is_manual_address', False)),
            'address_building': getattr(self, 'address_building', None),
            'address_floor': getattr(self, 'address_floor', None),
            'address_room': getattr(self, 'address_room', None),
            'address_landmark': getattr(self, 'address_landmark', None),
            'address_directions': getattr(self, 'address_directions', None),
            'location_display': location_display,
            'photo_url': self.photo_url,
            'priority': self.priority,
            'status': self.status,
            'verification_status': self.derive_verification_status(),
            'verification_remarks': getattr(self, 'verification_remarks', None),
            'rejection_reason': getattr(self, 'rejection_reason', None),
            'resolution_summary': getattr(self, 'resolution_summary', None) or (active_task.resolution_summary if active_task else None),
            'resolution_proof_url': getattr(self, 'resolution_proof_url', None) or (active_task.proof_url if active_task else None),
            'verified_at': self.verified_at.isoformat() if getattr(self, 'verified_at', None) else None,
            'estimated_effort_hours': float(getattr(self, 'estimated_effort_hours', 2.0) or 2.0),
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'resolved_at': self.resolved_at.isoformat() if self.resolved_at else None,
            'assigned_staff': assigned_name,
            'assigned_staff_id': assigned_staff_id,
            'task_id': active_task.id if active_task else None,
            'task_status': active_task.status if active_task else None,
            'date': self.created_at.strftime('%d %b %Y') if self.created_at else 'Recent'
        }


class MaintenanceTask(db.Model):
    __tablename__ = 'maintenance_tasks'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    complaint_id = db.Column(db.String(20), db.ForeignKey('complaints.id', ondelete='CASCADE'), nullable=False)
    staff_id = db.Column(db.Integer, db.ForeignKey('maintenance_staff.id', ondelete='RESTRICT'), nullable=False)
    status = db.Column(db.String(40), nullable=False, default='Not Yet Started')  # 'Not Yet Started', 'Assigned', 'In Progress', 'Pending', 'Awaiting Admin Verification', 'Resolved', 'Cancelled'
    assigned_date = db.Column(db.Date, nullable=False, default=datetime.utcnow().date)
    completion_date = db.Column(db.Date, nullable=True)
    work_notes = db.Column(db.Text, nullable=True)
    pending_reason = db.Column(db.Text, nullable=True)
    required_materials = db.Column(db.Text, nullable=True)
    proof_url = db.Column(db.String(255), nullable=True)
    resolution_summary = db.Column(db.Text, nullable=True)
    estimated_hours = db.Column(db.Float, nullable=False, default=2.0)
    time_taken_hours = db.Column(db.Float, nullable=True)
    created_at = db.Column(db.DateTime, default=utc_now)
    updated_at = db.Column(db.DateTime, default=utc_now, onupdate=utc_now)

    # Relationships
    items = db.relationship('MaintenanceItem', backref='task', cascade='all, delete-orphan', lazy='joined')

    def to_dict(self):
        c = self.complaint
        loc_display = c.to_dict().get('location_display') if c else "Campus"
        return {
            'id': self.id,
            'complaint_id': self.complaint_id,
            'complaint_title': c.title if c else "Assigned Issue",
            'complaint_description': c.description if c else "",
            'complaint_status': c.status if c else self.status,
            'complaint_priority': c.priority if c else "Moderate",
            'complaint_photo_url': c.photo_url if c else None,
            'student_name': c.author.name if (c and c.author) else "Student",
            'category': c.category if c else "General",
            'location': c.location if c else "Campus",
            'location_display': loc_display,
            'staff_id': self.staff_id,
            'staff_name': self.assigned_staff.name if self.assigned_staff else "Technician",
            'status': self.status,
            'assigned_date': self.assigned_date.isoformat() if self.assigned_date else None,
            'completion_date': self.completion_date.isoformat() if self.completion_date else None,
            'work_notes': self.work_notes,
            'pending_reason': getattr(self, 'pending_reason', None),
            'required_materials': getattr(self, 'required_materials', None),
            'proof_url': getattr(self, 'proof_url', None),
            'resolution_summary': getattr(self, 'resolution_summary', None),
            'estimated_hours': float(getattr(self, 'estimated_hours', 2.0) or 2.0),
            'time_taken_hours': getattr(self, 'time_taken_hours', None),
            'items': [item.to_dict() for item in self.items],
            'total_actual_cost': round(sum(float(i.actual_cost or 0) for i in self.items), 2),
            'total_estimated_cost': round(sum(float(i.estimated_cost or 0) for i in self.items), 2),
        }


class MaintenanceItem(db.Model):
    __tablename__ = 'maintenance_items'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    task_id = db.Column(db.Integer, db.ForeignKey('maintenance_tasks.id', ondelete='CASCADE'), nullable=False)
    item_name = db.Column(db.String(150), nullable=False)
    quantity = db.Column(db.Integer, nullable=False, default=1)
    action = db.Column(db.String(30), nullable=False, default='Pending')
    estimated_cost = db.Column(db.Numeric(10, 2), nullable=False, default=0.00)
    actual_cost = db.Column(db.Numeric(10, 2), nullable=False, default=0.00)
    remarks = db.Column(db.String(255), nullable=True)
    completion_date = db.Column(db.Date, nullable=True)
    created_at = db.Column(db.DateTime, default=utc_now)
    updated_at = db.Column(db.DateTime, default=utc_now, onupdate=utc_now)

    def to_dict(self):
        return {
            'id': self.id,
            'task_id': self.task_id,
            'item_name': self.item_name,
            'quantity': self.quantity,
            'action': self.action,
            'estimated_cost': float(self.estimated_cost or 0),
            'actual_cost': float(self.actual_cost or 0),
            'remarks': self.remarks,
            'completion_date': self.completion_date.isoformat() if self.completion_date else None
        }


class SparePart(db.Model):
    __tablename__ = 'spare_parts'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    part_code = db.Column(db.String(30), unique=True, nullable=False, index=True)
    name = db.Column(db.String(150), nullable=False)
    category = db.Column(db.String(80), nullable=False, default='General')
    description = db.Column(db.Text, nullable=True)
    available_qty = db.Column(db.Integer, nullable=False, default=0)
    reserved_qty = db.Column(db.Integer, nullable=False, default=0)
    min_threshold = db.Column(db.Integer, nullable=False, default=5)
    unit = db.Column(db.String(30), nullable=False, default='pcs')
    unit_cost = db.Column(db.Numeric(10, 2), nullable=False, default=0.00)
    supplier_name = db.Column(db.String(150), nullable=True)
    created_at = db.Column(db.DateTime, default=utc_now)
    updated_at = db.Column(db.DateTime, default=utc_now, onupdate=utc_now)

    transactions = db.relationship('InventoryTransaction', backref='spare_part', cascade='all, delete-orphan', lazy='dynamic', order_by='InventoryTransaction.created_at.desc()')

    @property
    def stock_status(self):
        if self.available_qty <= 0:
            return 'Out of Stock'
        if self.available_qty <= self.min_threshold:
            return 'Low Stock'
        return 'Available'

    def to_dict(self):
        return {
            'id': self.id,
            'part_code': self.part_code,
            'name': self.name,
            'category': self.category,
            'description': self.description,
            'available_qty': self.available_qty,
            'reserved_qty': self.reserved_qty,
            'min_threshold': self.min_threshold,
            'unit': self.unit,
            'unit_cost': float(self.unit_cost or 0),
            'inventory_value': round(float(self.unit_cost or 0) * int(self.available_qty or 0), 2),
            'supplier_name': self.supplier_name,
            'stock_status': self.stock_status,
            'is_available': self.available_qty > 0,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
        }


class InventoryTransaction(db.Model):
    __tablename__ = 'inventory_transactions'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    part_id = db.Column(db.Integer, db.ForeignKey('spare_parts.id', ondelete='CASCADE'), nullable=False, index=True)
    transaction_type = db.Column(db.String(30), nullable=False)  # 'IN', 'OUT', 'ADJUST', 'RESERVE', 'RELEASE', 'PURCHASE_RECEIVED'
    quantity_change = db.Column(db.Integer, nullable=False)
    previous_qty = db.Column(db.Integer, nullable=False)
    new_qty = db.Column(db.Integer, nullable=False)
    unit_cost = db.Column(db.Numeric(10, 2), nullable=True)
    reference_type = db.Column(db.String(50), nullable=True)
    reference_id = db.Column(db.String(50), nullable=True)
    performed_by_user_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='SET NULL'), nullable=True)
    remarks = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime, default=utc_now)

    performer = db.relationship('User', foreign_keys=[performed_by_user_id])

    def to_dict(self):
        return {
            'id': self.id,
            'part_id': self.part_id,
            'part_code': self.spare_part.part_code if self.spare_part else None,
            'part_name': self.spare_part.name if self.spare_part else None,
            'transaction_type': self.transaction_type,
            'quantity_change': self.quantity_change,
            'previous_qty': self.previous_qty,
            'new_qty': self.new_qty,
            'unit_cost': float(self.unit_cost) if self.unit_cost is not None else None,
            'reference_type': self.reference_type,
            'reference_id': self.reference_id,
            'performed_by': self.performer.name if self.performer else 'System',
            'remarks': self.remarks,
            'created_at': self.created_at.isoformat() if self.created_at else None,
        }


class PurchaseRequest(db.Model):
    __tablename__ = 'purchase_requests'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    request_code = db.Column(db.String(30), unique=True, nullable=False, index=True)
    complaint_id = db.Column(db.String(20), db.ForeignKey('complaints.id', ondelete='CASCADE'), nullable=False)
    task_id = db.Column(db.Integer, db.ForeignKey('maintenance_tasks.id', ondelete='SET NULL'), nullable=True)
    staff_id = db.Column(db.Integer, db.ForeignKey('maintenance_staff.id', ondelete='CASCADE'), nullable=False)
    requested_by_user_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='SET NULL'), nullable=True)
    spare_part_id = db.Column(db.Integer, db.ForeignKey('spare_parts.id', ondelete='SET NULL'), nullable=True)

    part_name = db.Column(db.String(150), nullable=False)
    specifications = db.Column(db.Text, nullable=True)
    quantity_requested = db.Column(db.Integer, nullable=False, default=1)
    unit = db.Column(db.String(30), nullable=False, default='pcs')
    estimated_unit_price = db.Column(db.Numeric(10, 2), nullable=False, default=0.00)
    estimated_total_cost = db.Column(db.Numeric(12, 2), nullable=False, default=0.00)
    reason = db.Column(db.Text, nullable=False)
    supplier_info = db.Column(db.Text, nullable=True)
    supporting_doc_url = db.Column(db.String(255), nullable=True)

    status = db.Column(db.String(30), nullable=False, default='Submitted')  # 'Submitted', 'Under Review', 'Approved', 'Rejected', 'Ordered', 'Received', 'Cancelled'
    approved_quantity = db.Column(db.Integer, nullable=True)
    actual_unit_price = db.Column(db.Numeric(10, 2), nullable=True)
    actual_total_cost = db.Column(db.Numeric(12, 2), nullable=True)
    purchase_reference = db.Column(db.String(100), nullable=True)
    admin_remarks = db.Column(db.Text, nullable=True)
    rejection_reason = db.Column(db.Text, nullable=True)

    reviewed_by_user_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='SET NULL'), nullable=True)
    reviewed_at = db.Column(db.DateTime, nullable=True)
    ordered_at = db.Column(db.DateTime, nullable=True)
    received_at = db.Column(db.DateTime, nullable=True)
    inventory_updated = db.Column(db.Boolean, nullable=False, default=False)
    created_at = db.Column(db.DateTime, default=utc_now)
    updated_at = db.Column(db.DateTime, default=utc_now, onupdate=utc_now)

    staff = db.relationship('MaintenanceStaff', foreign_keys=[staff_id])
    complaint = db.relationship('Complaint', foreign_keys=[complaint_id])
    spare_part = db.relationship('SparePart', foreign_keys=[spare_part_id])

    def to_dict(self):
        inv_part = self.spare_part
        if not inv_part and self.part_name:
            inv_part = SparePart.query.filter(db.func.lower(SparePart.name) == self.part_name.strip().lower()).first()

        return {
            'id': self.id,
            'request_code': self.request_code,
            'complaint_id': self.complaint_id,
            'complaint_title': self.complaint.title if self.complaint else None,
            'complaint_category': self.complaint.category if self.complaint else None,
            'complaint_location': self.complaint.location if self.complaint else None,
            'task_id': self.task_id,
            'staff_id': self.staff_id,
            'staff_name': self.staff.name if self.staff else 'Staff',
            'spare_part_id': self.spare_part_id,
            'inventory_available_qty': inv_part.available_qty if inv_part else 0,
            'inventory_stock_status': inv_part.stock_status if inv_part else 'Not in Inventory',
            'part_name': self.part_name,
            'specifications': self.specifications,
            'quantity_requested': self.quantity_requested,
            'unit': self.unit,
            'estimated_unit_price': float(self.estimated_unit_price or 0),
            'estimated_total_cost': float(self.estimated_total_cost or 0),
            'reason': self.reason,
            'supplier_info': self.supplier_info,
            'supporting_doc_url': self.supporting_doc_url,
            'status': self.status,
            'approved_quantity': self.approved_quantity,
            'actual_unit_price': float(self.actual_unit_price) if self.actual_unit_price is not None else None,
            'actual_total_cost': float(self.actual_total_cost) if self.actual_total_cost is not None else None,
            'purchase_reference': self.purchase_reference,
            'admin_remarks': self.admin_remarks,
            'rejection_reason': self.rejection_reason,
            'inventory_updated': bool(self.inventory_updated),
            'reviewed_at': self.reviewed_at.isoformat() if self.reviewed_at else None,
            'ordered_at': self.ordered_at.isoformat() if self.ordered_at else None,
            'received_at': self.received_at.isoformat() if self.received_at else None,
            'created_at': self.created_at.isoformat() if self.created_at else None,
        }


class ComplaintHistory(db.Model):
    __tablename__ = 'complaint_history'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    complaint_id = db.Column(db.String(20), db.ForeignKey('complaints.id', ondelete='CASCADE'), nullable=False)
    changed_by_user_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='SET NULL'), nullable=True)
    action = db.Column(db.String(100), nullable=False)
    previous_status = db.Column(db.String(50), nullable=True)
    new_status = db.Column(db.String(50), nullable=True)
    remarks = db.Column(db.Text, nullable=True)
    timestamp = db.Column(db.DateTime, default=utc_now)

    actor = db.relationship('User', foreign_keys=[changed_by_user_id])

    def to_dict(self):
        return {
            'id': self.id,
            'complaint_id': self.complaint_id,
            'changed_by_user_id': self.changed_by_user_id,
            'changed_by_name': self.actor.name if self.actor else 'System',
            'action': self.action,
            'previous_status': self.previous_status,
            'new_status': self.new_status,
            'remarks': self.remarks,
            'timestamp': self.timestamp.isoformat() if self.timestamp else None
        }


class PasswordResetToken(db.Model):
    __tablename__ = 'password_reset_tokens'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='CASCADE'), nullable=False, index=True)
    token_hash = db.Column(db.String(128), unique=True, nullable=False, index=True)
    expires_at = db.Column(db.DateTime, nullable=False)
    used_at = db.Column(db.DateTime, nullable=True)
    created_at = db.Column(db.DateTime, default=utc_now)

    def is_expired(self):
        return self.expires_at <= datetime.utcnow()

    def is_valid(self):
        return self.used_at is None and not self.is_expired()


class Notification(db.Model):
    __tablename__ = 'notifications'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='CASCADE'), nullable=True)
    complaint_id = db.Column(db.String(20), nullable=True)
    title = db.Column(db.String(150), nullable=False)
    message = db.Column(db.Text, nullable=False)
    type = db.Column(db.String(30), nullable=False, default='info')
    is_read = db.Column(db.Boolean, nullable=False, default=False)
    created_at = db.Column(db.DateTime, default=utc_now)

    def to_dict(self):
        return {
            'id': self.id,
            'user_id': self.user_id,
            'complaint_id': getattr(self, 'complaint_id', None),
            'title': self.title,
            'message': self.message,
            'type': self.type,
            'is_read': self.is_read,
            'created_at': self.created_at.strftime('%d %b %H:%M') if self.created_at else 'Just now',
            'created_at_iso': self.created_at.isoformat() if self.created_at else None,
        }
