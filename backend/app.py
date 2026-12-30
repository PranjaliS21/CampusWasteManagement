import os
from datetime import datetime, timezone
from flask import Flask, jsonify
from flask_cors import CORS
from config import Config
from models import (
    db, User, MaintenanceStaff, StaffSkill,
    Complaint, MaintenanceTask, MaintenanceItem,
    ComplaintHistory, Notification, SparePart,
    InventoryTransaction, PurchaseRequest
)


def create_app(config_class=Config):
    app = Flask(__name__)
    app.config.from_object(config_class)

    # Dynamic DB resolution (MySQL with SQLite development fallback)
    app.config['SQLALCHEMY_DATABASE_URI'] = config_class.get_database_uri()
    app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

    # Initialize extensions
    db.init_app(app)

    # Enable CORS for frontend origins
    CORS(app, resources={r"/api/*": {"origins": [
        config_class.CORS_ORIGIN,
        config_class.FRONTEND_BASE_URL,
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173"
    ]}}, supports_credentials=True)

    @app.after_request
    def add_security_headers(response):
        # Allow Google Sign-In / OAuth popups to communicate back to the opener
        response.headers.setdefault('Cross-Origin-Opener-Policy', 'same-origin-allow-popups')
        return response

    # Register API Blueprints
    from routes.auth import auth_bp
    from routes.complaints import complaints_bp
    from routes.staff import staff_bp
    from routes.tasks import tasks_bp
    from routes.analytics import analytics_bp
    from routes.notifications import notifications_bp
    from routes.inventory import inventory_bp
    from routes.uploads import uploads_bp

    app.register_blueprint(auth_bp)
    app.register_blueprint(complaints_bp)
    app.register_blueprint(staff_bp)
    app.register_blueprint(tasks_bp)
    app.register_blueprint(analytics_bp)
    app.register_blueprint(notifications_bp)
    app.register_blueprint(inventory_bp)
    app.register_blueprint(uploads_bp)

    @app.route('/api/health', methods=['GET'])
    def health_check():
        db_status = "connected"
        try:
            db.session.execute(db.text("SELECT 1"))
        except Exception as e:
            db_status = f"unreachable: {str(e)}"

        return jsonify({
            'status': 'healthy',
            'service': 'CampusCare API',
            'timestamp': datetime.now(timezone.utc).isoformat(),
            'database': {
                'status': db_status,
                'engine': app.config['SQLALCHEMY_DATABASE_URI'].split('://')[0]
            }
        }), 200

    @app.errorhandler(400)
    def bad_request(error):
        return jsonify({'error': 'Bad Request', 'message': str(error)}), 400

    @app.errorhandler(404)
    def not_found(error):
        return jsonify({'error': 'Not Found', 'message': 'The requested endpoint does not exist.'}), 404

    @app.errorhandler(500)
    def internal_error(error):
        return jsonify({'error': 'Internal Server Error', 'message': 'An unexpected server error occurred.'}), 500

    return app


def _ensure_columns(inspector, table_name, col_defs):
    existing = [c['name'] for c in inspector.get_columns(table_name)]
    for col_name, col_type in col_defs:
        if col_name not in existing:
            db.session.execute(db.text(
                f'ALTER TABLE {table_name} ADD COLUMN {col_name} {col_type}'
            ))
            print(f'[CampusCare Migration] Added {table_name}.{col_name} column.')


def seed_database_if_empty(app):
    """Ensures schema exists, applies additive migrations preserving existing records,
    and initializes default spare parts inventory if empty. NO demo accounts are created."""
    with app.app_context():
        db.create_all()

        try:
            inspector = db.inspect(db.engine)
            _ensure_columns(inspector, 'complaints', [
                ('custom_location', 'VARCHAR(200)'),
                ('is_manual_address', 'BOOLEAN NOT NULL DEFAULT 0'),
                ('address_building', 'VARCHAR(100)'),
                ('address_floor', 'VARCHAR(50)'),
                ('address_room', 'VARCHAR(50)'),
                ('address_landmark', 'VARCHAR(150)'),
                ('address_directions', 'TEXT'),
                ('verification_status', "VARCHAR(40) NOT NULL DEFAULT 'Submitted'"),
                ('verification_remarks', 'TEXT'),
                ('rejection_reason', 'TEXT'),
                ('resolution_summary', 'TEXT'),
                ('resolution_proof_url', 'VARCHAR(255)'),
                ('verified_at', 'DATETIME'),
                ('verified_by', 'INTEGER'),
                ('estimated_effort_hours', 'FLOAT NOT NULL DEFAULT 2.0'),
            ])
            _ensure_columns(inspector, 'users', [
                ('account_status', "VARCHAR(20) NOT NULL DEFAULT 'active'"),
                ('auth_provider', "VARCHAR(20) NOT NULL DEFAULT 'local'"),
                ('google_sub', 'VARCHAR(128)'),
            ])
            _ensure_columns(inspector, 'maintenance_staff', [
                ('specialization', 'VARCHAR(150)'),
            ])
            _ensure_columns(inspector, 'maintenance_tasks', [
                ('pending_reason', 'TEXT'),
                ('required_materials', 'TEXT'),
                ('proof_url', 'VARCHAR(255)'),
                ('resolution_summary', 'TEXT'),
                ('estimated_hours', 'FLOAT NOT NULL DEFAULT 2.0'),
                ('time_taken_hours', 'FLOAT'),
            ])
            _ensure_columns(inspector, 'notifications', [
                ('complaint_id', 'VARCHAR(20)'),
            ])

            # Seed initial spare parts catalog if spare_parts table is empty
            if SparePart.query.count() == 0:
                default_parts = [
                    ('SP001', '16A Modular Switch & Socket', 'Electrical', 'Heavy-duty flush switch unit', 18, 5, 'pcs', 145.0, 'Campus Electrical Depot'),
                    ('SP002', 'LED Tube Light 20W 4ft', 'Electrical', 'Cool daylight 6500K LED batten', 12, 6, 'pcs', 260.0, 'Campus Electrical Depot'),
                    ('SP003', 'Brass Ball Valve 1-inch', 'Plumbing', 'Corrosion-resistant shutoff valve', 4, 5, 'pcs', 420.0, 'Sri Devi Hardware'),
                    ('SP004', 'PVC Pipe Elbow & Coupler 3/4-inch', 'Plumbing', 'Schedule 40 PVC plumbing fitting', 25, 8, 'pcs', 55.0, 'Sri Devi Hardware'),
                    ('SP005', 'Marine Plywood Sheet 4x2ft', 'Furniture', 'Bench & desk top replacement board', 3, 4, 'sheets', 980.0, 'Udupi Timber Mart'),
                    ('SP006', 'Heavy-Duty 120L Waste Bin Liners', 'Waste', 'Compost & dry-waste bin bags (pack)', 0, 5, 'packs', 120.0, 'CleanCampus Supplies'),
                    ('SP007', 'Stainless Steel Door Hinge 4-inch', 'Infrastructure', 'Ball-bearing heavy door hinge', 14, 4, 'pcs', 165.0, 'Sri Devi Hardware'),
                ]
                for code, name, cat, desc, qty, thresh, unit, cost, sup in default_parts:
                    p = SparePart(
                        part_code=code, name=name, category=cat, description=desc,
                        available_qty=qty, reserved_qty=0, min_threshold=thresh,
                        unit=unit, unit_cost=cost, supplier_name=sup
                    )
                    db.session.add(p)

            db.session.commit()
        except Exception as mig_err:
            db.session.rollback()
            print(f'[CampusCare Migration] Warning: {mig_err}')


app = create_app()

if __name__ == '__main__':
    seed_database_if_empty(app)
    from services.accounts import ensure_authorized_accounts
    ensure_authorized_accounts()
    port = int(os.environ.get('PORT', 5000))
    print("==================================================")
    print(f"  CampusCare Flask Server running on http://127.0.0.1:{port}")
    print(f"  Health Check: http://127.0.0.1:{port}/api/health")
    print("==================================================")
    app.run(host='127.0.0.1', port=port, debug=True)
