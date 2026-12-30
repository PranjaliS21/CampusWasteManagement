from datetime import datetime, timezone
from flask import Blueprint, request, jsonify
from models import (
    db, SparePart, InventoryTransaction, PurchaseRequest,
    MaintenanceStaff, MaintenanceTask, Complaint
)
from routes.auth import token_required
from services.notifications import notify_user, notify_admins

inventory_bp = Blueprint('inventory', __name__, url_prefix='/api')

VALID_REQUEST_STATUSES = {
    'Submitted', 'Under Review', 'Approved', 'Rejected', 'Ordered', 'Received', 'Cancelled'
}


def _next_part_code():
    codes = [r[0] for r in db.session.query(SparePart.part_code).all()]
    max_num = 0
    for c in codes:
        if c and c.startswith('SP'):
            try:
                max_num = max(max_num, int(c[2:]))
            except ValueError:
                pass
    return f"SP{max_num + 1:03d}"


def _next_request_code():
    codes = [r[0] for r in db.session.query(PurchaseRequest.request_code).all()]
    max_num = 0
    for c in codes:
        if c and c.startswith('PR'):
            try:
                max_num = max(max_num, int(c[2:]))
            except ValueError:
                pass
    return f"PR{max_num + 1:03d}"


# ==============================================================================
# SPARE PARTS INVENTORY
# ==============================================================================

@inventory_bp.route('/inventory', methods=['GET'])
@token_required(allowed_roles=['admin', 'staff'])
def list_inventory():
    search = (request.args.get('search') or '').strip().lower()
    category = (request.args.get('category') or '').strip()
    stock_status = (request.args.get('stock_status') or '').strip()

    query = SparePart.query
    if category and category != 'All':
        query = query.filter(SparePart.category == category)

    parts = query.order_by(SparePart.name.asc()).all()
    items = []
    for p in parts:
        d = p.to_dict()
        if search:
            hay = f"{d['part_code']} {d['name']} {d['category']} {d['description'] or ''}".lower()
            if search not in hay:
                continue
        if stock_status and stock_status != 'All' and d['stock_status'] != stock_status:
            continue
        items.append(d)

    all_parts = SparePart.query.all()
    summary = {
        'total_parts': len(all_parts),
        'available_count': sum(1 for p in all_parts if p.stock_status == 'Available'),
        'low_stock_count': sum(1 for p in all_parts if p.stock_status == 'Low Stock'),
        'out_of_stock_count': sum(1 for p in all_parts if p.stock_status == 'Out of Stock'),
        'total_inventory_value': round(sum(float(p.unit_cost or 0) * int(p.available_qty or 0) for p in all_parts), 2),
    }

    return jsonify({'parts': items, 'summary': summary}), 200


@inventory_bp.route('/inventory', methods=['POST'])
@token_required(allowed_roles=['admin'])
def create_spare_part():
    data = request.get_json() or {}
    name = (data.get('name') or '').strip()
    category = (data.get('category') or 'General').strip()
    description = (data.get('description') or '').strip()
    unit = (data.get('unit') or 'pcs').strip()
    supplier_name = (data.get('supplier_name') or '').strip() or None

    try:
        available_qty = int(data.get('available_qty', 0))
        reserved_qty = int(data.get('reserved_qty', 0))
        min_threshold = int(data.get('min_threshold', 5))
        unit_cost = float(data.get('unit_cost', 0.0))
    except (TypeError, ValueError):
        return jsonify({'error': 'Invalid numeric quantity or cost value.'}), 400

    if not name:
        return jsonify({'error': 'Spare part name is required.'}), 400
    if available_qty < 0 or reserved_qty < 0 or min_threshold < 0 or unit_cost < 0:
        return jsonify({'error': 'Quantities, thresholds, and unit cost cannot be negative.'}), 400

    existing = SparePart.query.filter(db.func.lower(SparePart.name) == name.lower()).first()
    if existing:
        return jsonify({'error': f'A spare part named "{name}" already exists ({existing.part_code}).'}), 409

    part = SparePart(
        part_code=(data.get('part_code') or '').strip().upper() or _next_part_code(),
        name=name,
        category=category,
        description=description,
        available_qty=available_qty,
        reserved_qty=reserved_qty,
        min_threshold=min_threshold,
        unit=unit,
        unit_cost=unit_cost,
        supplier_name=supplier_name
    )
    db.session.add(part)
    db.session.flush()

    if available_qty > 0:
        db.session.add(InventoryTransaction(
            part_id=part.id,
            transaction_type='IN',
            quantity_change=available_qty,
            previous_qty=0,
            new_qty=available_qty,
            unit_cost=unit_cost,
            reference_type='initial',
            reference_id=part.part_code,
            performed_by_user_id=request.current_user.id,
            remarks='Initial inventory stock added by Admin'
        ))

    db.session.commit()
    return jsonify({'message': 'Spare part added to inventory.', 'part': part.to_dict()}), 201


@inventory_bp.route('/inventory/<int:part_id>', methods=['PATCH'])
@token_required(allowed_roles=['admin'])
def update_spare_part(part_id):
    part = db.session.get(SparePart, part_id)
    if not part:
        return jsonify({'error': 'Spare part not found.'}), 404

    data = request.get_json() or {}
    if 'name' in data and (data['name'] or '').strip():
        part.name = data['name'].strip()
    if 'category' in data and (data['category'] or '').strip():
        part.category = data['category'].strip()
    if 'description' in data:
        part.description = (data['description'] or '').strip()
    if 'unit' in data and (data['unit'] or '').strip():
        part.unit = data['unit'].strip()
    if 'supplier_name' in data:
        part.supplier_name = (data['supplier_name'] or '').strip() or None

    if 'min_threshold' in data:
        val = int(data['min_threshold'])
        if val < 0:
            return jsonify({'error': 'Minimum stock threshold cannot be negative.'}), 400
        part.min_threshold = val

    if 'unit_cost' in data:
        cost = float(data['unit_cost'])
        if cost < 0:
            return jsonify({'error': 'Unit cost cannot be negative.'}), 400
        part.unit_cost = cost

    if 'reserved_qty' in data:
        res_qty = int(data['reserved_qty'])
        if res_qty < 0:
            return jsonify({'error': 'Reserved quantity cannot be negative.'}), 400
        part.reserved_qty = res_qty

    if 'available_qty' in data or 'qty_delta' in data:
        prev_qty = part.available_qty
        if 'qty_delta' in data:
            new_qty = prev_qty + int(data['qty_delta'])
        else:
            new_qty = int(data['available_qty'])

        if new_qty < 0:
            return jsonify({'error': 'Available inventory cannot become negative.'}), 400

        delta = new_qty - prev_qty
        if delta != 0:
            part.available_qty = new_qty
            tx_type = 'IN' if delta > 0 else 'OUT'
            db.session.add(InventoryTransaction(
                part_id=part.id,
                transaction_type=tx_type if 'qty_delta' in data else 'ADJUST',
                quantity_change=delta,
                previous_qty=prev_qty,
                new_qty=new_qty,
                unit_cost=part.unit_cost,
                reference_type='manual',
                reference_id=part.part_code,
                performed_by_user_id=request.current_user.id,
                remarks=(data.get('remarks') or 'Manual inventory adjustment by Admin').strip()
            ))

    db.session.commit()
    return jsonify({'message': 'Spare part updated.', 'part': part.to_dict()}), 200


@inventory_bp.route('/inventory/transactions', methods=['GET'])
@token_required(allowed_roles=['admin'])
def list_inventory_transactions():
    part_id = request.args.get('part_id', type=int)
    query = InventoryTransaction.query
    if part_id:
        query = query.filter_by(part_id=part_id)
    txs = query.order_by(InventoryTransaction.created_at.desc()).limit(200).all()
    return jsonify({'transactions': [t.to_dict() for t in txs]}), 200


# ==============================================================================
# SPARE PARTS PURCHASE REQUESTS
# ==============================================================================

@inventory_bp.route('/purchase-requests', methods=['GET'])
@token_required(allowed_roles=['admin', 'staff'])
def list_purchase_requests():
    user = request.current_user
    status = request.args.get('status')
    complaint_id = request.args.get('complaint_id')

    query = PurchaseRequest.query
    if user.role == 'staff':
        profile = MaintenanceStaff.query.filter_by(user_id=user.id).first()
        if not profile:
            return jsonify({'purchase_requests': []}), 200
        query = query.filter_by(staff_id=profile.id)

    if status and status != 'All':
        query = query.filter_by(status=status)
    if complaint_id:
        query = query.filter_by(complaint_id=complaint_id)

    reqs = query.order_by(PurchaseRequest.created_at.desc()).all()
    return jsonify({'purchase_requests': [r.to_dict() for r in reqs]}), 200


@inventory_bp.route('/purchase-requests', methods=['POST'])
@token_required(allowed_roles=['admin', 'staff'])
def create_purchase_request():
    user = request.current_user
    data = request.get_json() or {}

    complaint_id = (data.get('complaint_id') or '').strip()
    part_name = (data.get('part_name') or '').strip()
    specifications = (data.get('specifications') or '').strip()
    reason = (data.get('reason') or '').strip()
    supplier_info = (data.get('supplier_info') or '').strip() or None
    supporting_doc_url = (data.get('supporting_doc_url') or '').strip() or None
    unit = (data.get('unit') or 'pcs').strip()
    spare_part_id = data.get('spare_part_id')

    try:
        quantity_requested = int(data.get('quantity_requested', 1))
        estimated_unit_price = float(data.get('estimated_unit_price', 0.0))
    except (TypeError, ValueError):
        return jsonify({'error': 'Quantity and estimated unit price must be valid numbers.'}), 400

    if not complaint_id or not part_name or not reason:
        return jsonify({'error': 'Complaint ID, spare part name, and reason are required.'}), 400
    if quantity_requested < 1:
        return jsonify({'error': 'Quantity required must be at least 1.'}), 400
    if estimated_unit_price < 0:
        return jsonify({'error': 'Estimated unit price cannot be negative.'}), 400

    complaint = db.session.get(Complaint, complaint_id)
    if not complaint:
        return jsonify({'error': f'Complaint {complaint_id} not found.'}), 404

    staff_profile = None
    if user.role == 'staff':
        staff_profile = MaintenanceStaff.query.filter_by(user_id=user.id).first()
        if not staff_profile:
            return jsonify({'error': 'No maintenance staff profile linked to your account.'}), 403
        assigned_task = MaintenanceTask.query.filter_by(
            complaint_id=complaint_id, staff_id=staff_profile.id
        ).first()
        if not assigned_task:
            return jsonify({'error': 'Access forbidden: you can only request spare parts for complaints assigned to you.'}), 403
        task_id = assigned_task.id
    else:
        assigned_task = MaintenanceTask.query.filter_by(complaint_id=complaint_id).order_by(MaintenanceTask.id.desc()).first()
        staff_id = data.get('staff_id') or (assigned_task.staff_id if assigned_task else None)
        if not staff_id:
            return jsonify({'error': 'Complaint has no assigned maintenance staff yet.'}), 400
        staff_profile = db.session.get(MaintenanceStaff, staff_id)
        task_id = assigned_task.id if assigned_task else None

    inv_part = None
    if spare_part_id:
        inv_part = db.session.get(SparePart, int(spare_part_id))
        if inv_part and not part_name:
            part_name = inv_part.name
    else:
        inv_part = SparePart.query.filter(db.func.lower(SparePart.name) == part_name.lower()).first()

    estimated_total_cost = round(quantity_requested * estimated_unit_price, 2)

    req_obj = PurchaseRequest(
        request_code=_next_request_code(),
        complaint_id=complaint_id,
        task_id=task_id,
        staff_id=staff_profile.id,
        requested_by_user_id=user.id,
        spare_part_id=inv_part.id if inv_part else None,
        part_name=part_name,
        specifications=specifications,
        quantity_requested=quantity_requested,
        unit=unit,
        estimated_unit_price=estimated_unit_price,
        estimated_total_cost=estimated_total_cost,
        reason=reason,
        supplier_info=supplier_info,
        supporting_doc_url=supporting_doc_url,
        status='Submitted'
    )
    db.session.add(req_obj)
    db.session.flush()

    notify_admins(
        f"Spare Parts Request {req_obj.request_code}",
        f"{staff_profile.name} requested {quantity_requested} {unit} of '{part_name}' (Est. ₹{estimated_total_cost:,.2f}) for {complaint_id}.",
        'info',
        complaint_id=complaint_id
    )

    db.session.commit()
    return jsonify({
        'message': 'Purchase request submitted for Admin approval.',
        'purchase_request': req_obj.to_dict()
    }), 201


@inventory_bp.route('/purchase-requests/<int:req_id>/review', methods=['POST'])
@token_required(allowed_roles=['admin'])
def review_purchase_request(req_id):
    """Admin reviews a purchase request: Under Review, Approve, Reject, or Cancel."""
    req_obj = db.session.get(PurchaseRequest, req_id)
    if not req_obj:
        return jsonify({'error': 'Purchase request not found.'}), 404

    if req_obj.requested_by_user_id == request.current_user.id and request.current_user.role == 'staff':
        return jsonify({'error': 'Staff cannot approve their own purchase requests.'}), 403

    data = request.get_json() or {}
    action = (data.get('action') or '').strip()  # 'Under Review', 'Approve', 'Reject', 'Cancel'
    admin_remarks = (data.get('admin_remarks') or '').strip()
    rejection_reason = (data.get('rejection_reason') or admin_remarks).strip()

    if action not in ('Under Review', 'Approve', 'Reject', 'Cancel'):
        return jsonify({'error': 'Action must be Under Review, Approve, Reject, or Cancel.'}), 400

    if action == 'Reject' and not rejection_reason:
        return jsonify({'error': 'Rejection reason is required when rejecting a purchase request.'}), 400

    if action == 'Under Review':
        req_obj.status = 'Under Review'
        req_obj.admin_remarks = admin_remarks or req_obj.admin_remarks
    elif action == 'Cancel':
        if req_obj.status == 'Received':
            return jsonify({'error': 'Cannot cancel a request that has already been received into inventory.'}), 400
        req_obj.status = 'Cancelled'
        req_obj.admin_remarks = admin_remarks
    elif action == 'Reject':
        req_obj.status = 'Rejected'
        req_obj.rejection_reason = rejection_reason
        req_obj.admin_remarks = admin_remarks
        req_obj.reviewed_by_user_id = request.current_user.id
        req_obj.reviewed_at = datetime.now(timezone.utc)
    elif action == 'Approve':
        approved_qty = int(data.get('approved_quantity') if data.get('approved_quantity') is not None else req_obj.quantity_requested)
        if approved_qty < 1:
            return jsonify({'error': 'Approved quantity must be at least 1.'}), 400

        actual_unit = data.get('actual_unit_price')
        actual_total = data.get('actual_total_cost')
        if actual_unit is not None and actual_unit != '':
            actual_unit_val = float(actual_unit)
            if actual_unit_val < 0:
                return jsonify({'error': 'Actual unit price cannot be negative.'}), 400
        else:
            actual_unit_val = float(req_obj.estimated_unit_price or 0)

        if actual_total is not None and actual_total != '':
            actual_total_val = float(actual_total)
            if actual_total_val < 0:
                return jsonify({'error': 'Actual total cost cannot be negative.'}), 400
        else:
            actual_total_val = round(approved_qty * actual_unit_val, 2)

        req_obj.status = 'Approved'
        req_obj.approved_quantity = approved_qty
        req_obj.actual_unit_price = actual_unit_val
        req_obj.actual_total_cost = actual_total_val
        if data.get('supplier_info'):
            req_obj.supplier_info = data['supplier_info'].strip()
        if data.get('purchase_reference'):
            req_obj.purchase_reference = data['purchase_reference'].strip()
        req_obj.admin_remarks = admin_remarks
        req_obj.rejection_reason = None
        req_obj.reviewed_by_user_id = request.current_user.id
        req_obj.reviewed_at = datetime.now(timezone.utc)
        # IMPORTANT: Do NOT update inventory stock on approval — only when received!

    if req_obj.staff and req_obj.staff.user_id:
        msg = f"Your purchase request {req_obj.request_code} ({req_obj.part_name}) status is now '{req_obj.status}'."
        if req_obj.status == 'Rejected':
            msg += f" Reason: {req_obj.rejection_reason}"
        elif req_obj.status == 'Approved':
            msg += f" Approved Qty: {req_obj.approved_quantity}, Actual Cost: ₹{float(req_obj.actual_total_cost or 0):,.2f}."
        notify_user(
            req_obj.staff.user_id,
            f"Purchase Request {req_obj.request_code}: {req_obj.status}",
            msg,
            'alert' if req_obj.status == 'Rejected' else 'info',
            complaint_id=req_obj.complaint_id
        )

    db.session.commit()
    return jsonify({
        'message': f'Purchase request {req_obj.status.lower()}.',
        'purchase_request': req_obj.to_dict()
    }), 200


@inventory_bp.route('/purchase-requests/<int:req_id>/order', methods=['POST'])
@token_required(allowed_roles=['admin'])
def mark_purchase_ordered(req_id):
    req_obj = db.session.get(PurchaseRequest, req_id)
    if not req_obj:
        return jsonify({'error': 'Purchase request not found.'}), 404
    if req_obj.status not in ('Approved', 'Under Review'):
        return jsonify({'error': f'Request must be Approved before marking Ordered (current: {req_obj.status}).'}), 400

    data = request.get_json() or {}
    if data.get('supplier_info'):
        req_obj.supplier_info = data['supplier_info'].strip()
    if data.get('purchase_reference'):
        req_obj.purchase_reference = data['purchase_reference'].strip()
    if data.get('actual_unit_price') is not None:
        unit_val = float(data['actual_unit_price'])
        if unit_val < 0:
            return jsonify({'error': 'Unit price cannot be negative.'}), 400
        req_obj.actual_unit_price = unit_val
        qty = req_obj.approved_quantity or req_obj.quantity_requested
        req_obj.actual_total_cost = round(qty * unit_val, 2)
    if data.get('actual_total_cost') is not None:
        total_val = float(data['actual_total_cost'])
        if total_val < 0:
            return jsonify({'error': 'Total cost cannot be negative.'}), 400
        req_obj.actual_total_cost = total_val

    req_obj.status = 'Ordered'
    req_obj.ordered_at = datetime.now(timezone.utc)
    if not req_obj.approved_quantity:
        req_obj.approved_quantity = req_obj.quantity_requested

    if req_obj.staff and req_obj.staff.user_id:
        notify_user(
            req_obj.staff.user_id,
            f"Purchase Request {req_obj.request_code} Ordered",
            f"Spare part '{req_obj.part_name}' ({req_obj.approved_quantity} {req_obj.unit}) has been ordered. Ref: {req_obj.purchase_reference or 'N/A'}.",
            'info',
            complaint_id=req_obj.complaint_id
        )

    db.session.commit()
    return jsonify({'message': 'Purchase request marked as Ordered.', 'purchase_request': req_obj.to_dict()}), 200


@inventory_bp.route('/purchase-requests/<int:req_id>/receive', methods=['POST'])
@token_required(allowed_roles=['admin'])
def mark_purchase_received(req_id):
    """
    Mark purchase request Received and update spare parts inventory ONCE.
    Prevents duplicate stock updates via `inventory_updated` guard.
    """
    req_obj = db.session.get(PurchaseRequest, req_id)
    if not req_obj:
        return jsonify({'error': 'Purchase request not found.'}), 404

    if req_obj.inventory_updated or req_obj.status == 'Received':
        return jsonify({'error': 'Inventory has already been updated for this purchase request.'}), 400

    if req_obj.status not in ('Approved', 'Ordered'):
        return jsonify({'error': f'Request must be Approved or Ordered before receiving (current: {req_obj.status}).'}), 400

    data = request.get_json() or {}
    received_qty = int(data.get('received_quantity') or req_obj.approved_quantity or req_obj.quantity_requested)
    if received_qty < 1:
        return jsonify({'error': 'Received quantity must be at least 1.'}), 400

    actual_unit = data.get('actual_unit_price')
    if actual_unit is not None and actual_unit != '':
        unit_cost = float(actual_unit)
        if unit_cost < 0:
            return jsonify({'error': 'Actual unit price cannot be negative.'}), 400
        req_obj.actual_unit_price = unit_cost
        req_obj.actual_total_cost = round(received_qty * unit_cost, 2)
    else:
        unit_cost = float(req_obj.actual_unit_price if req_obj.actual_unit_price is not None else req_obj.estimated_unit_price or 0)
        if req_obj.actual_total_cost is None:
            req_obj.actual_total_cost = round(received_qty * unit_cost, 2)

    if data.get('purchase_reference'):
        req_obj.purchase_reference = data['purchase_reference'].strip()

    # Locate or create spare part in inventory
    part = None
    if req_obj.spare_part_id:
        part = db.session.get(SparePart, req_obj.spare_part_id)
    if not part:
        part = SparePart.query.filter(db.func.lower(SparePart.name) == req_obj.part_name.strip().lower()).first()

    if not part:
        cat = req_obj.complaint.category if req_obj.complaint else 'General'
        part = SparePart(
            part_code=_next_part_code(),
            name=req_obj.part_name,
            category=cat,
            description=req_obj.specifications or req_obj.reason,
            available_qty=0,
            reserved_qty=0,
            min_threshold=5,
            unit=req_obj.unit,
            unit_cost=unit_cost,
            supplier_name=req_obj.supplier_info
        )
        db.session.add(part)
        db.session.flush()

    prev_qty = part.available_qty
    part.available_qty = prev_qty + received_qty
    if unit_cost > 0:
        part.unit_cost = unit_cost
    if req_obj.supplier_info:
        part.supplier_name = req_obj.supplier_info

    req_obj.spare_part_id = part.id
    req_obj.approved_quantity = received_qty
    req_obj.status = 'Received'
    req_obj.received_at = datetime.now(timezone.utc)
    req_obj.inventory_updated = True

    db.session.add(InventoryTransaction(
        part_id=part.id,
        transaction_type='PURCHASE_RECEIVED',
        quantity_change=received_qty,
        previous_qty=prev_qty,
        new_qty=part.available_qty,
        unit_cost=unit_cost,
        reference_type='purchase_request',
        reference_id=req_obj.request_code,
        performed_by_user_id=request.current_user.id,
        remarks=f"Received via {req_obj.request_code} for complaint {req_obj.complaint_id}. Ref: {req_obj.purchase_reference or 'N/A'}"
    ))

    if req_obj.staff and req_obj.staff.user_id:
        notify_user(
            req_obj.staff.user_id,
            f"Spare Parts Received: {req_obj.request_code}",
            f"{received_qty} {req_obj.unit} of '{req_obj.part_name}' received and added to inventory ({part.part_code}).",
            'resolution',
            complaint_id=req_obj.complaint_id
        )

    db.session.commit()
    return jsonify({
        'message': 'Purchase received and inventory updated.',
        'purchase_request': req_obj.to_dict(),
        'part': part.to_dict()
    }), 200
