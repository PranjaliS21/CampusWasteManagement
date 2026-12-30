import os
import uuid
from flask import Blueprint, request, jsonify, current_app, send_from_directory
from werkzeug.utils import secure_filename
from routes.auth import token_required

uploads_bp = Blueprint('uploads', __name__, url_prefix='/api/uploads')


def _allowed_file(filename, allowed_exts):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in allowed_exts


@uploads_bp.route('', methods=['POST'])
@token_required()
def upload_file():
    """Upload a supporting image or document and return its URL."""
    if 'file' not in request.files:
        return jsonify({'error': 'No file part in request.'}), 400

    file = request.files['file']
    if not file or not file.filename:
        return jsonify({'error': 'No file selected.'}), 400

    allowed = current_app.config.get('ALLOWED_EXTENSIONS', {'png', 'jpg', 'jpeg', 'webp', 'pdf'})
    if not _allowed_file(file.filename, allowed):
        return jsonify({'error': f'Invalid file type. Allowed: {sorted(allowed)}'}), 400

    upload_folder = current_app.config.get('UPLOAD_FOLDER')
    os.makedirs(upload_folder, exist_ok=True)

    safe_orig = secure_filename(file.filename)
    ext = safe_orig.rsplit('.', 1)[1].lower()
    unique_name = f"{uuid.uuid4().hex[:12]}_{safe_orig}"
    if not unique_name.lower().endswith(f".{ext}"):
        unique_name = f"{unique_name}.{ext}"

    save_path = os.path.join(upload_folder, unique_name)
    file.save(save_path)

    return jsonify({
        'message': 'File uploaded successfully',
        'filename': unique_name,
        'original_name': file.filename,
        'url': f'/api/uploads/{unique_name}'
    }), 201


@uploads_bp.route('/<path:filename>', methods=['GET'])
def serve_upload(filename):
    """Serve uploaded evidence or complaint attachment files."""
    upload_folder = current_app.config.get('UPLOAD_FOLDER')
    safe_name = secure_filename(os.path.basename(filename))
    if not safe_name or not os.path.exists(os.path.join(upload_folder, safe_name)):
        return jsonify({'error': 'File not found.'}), 404
    return send_from_directory(upload_folder, safe_name)
