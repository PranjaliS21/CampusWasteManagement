import os
from dotenv import load_dotenv

# Load .env file from backend directory
base_dir = os.path.abspath(os.path.dirname(__file__))
load_dotenv(os.path.join(base_dir, '.env'))
load_dotenv(os.path.join(base_dir, '.env.example'), override=False)

class Config:
    SECRET_KEY = os.environ.get('SECRET_KEY') or __import__('secrets').token_hex(32)
    FLASK_ENV = os.environ.get('FLASK_ENV', 'development')
    DEBUG = os.environ.get('FLASK_DEBUG', '1') == '1'

    # Database parameters
    DB_USER = os.environ.get('DB_USER', 'root')
    DB_PASSWORD = os.environ.get('DB_PASSWORD', '')
    DB_HOST = os.environ.get('DB_HOST', '127.0.0.1')
    DB_PORT = os.environ.get('DB_PORT', '3306')
    DB_NAME = os.environ.get('DB_NAME', 'campus_db')

    # Uploads folder
    UPLOAD_FOLDER = os.path.join(base_dir, 'uploads')
    MAX_CONTENT_LENGTH = 10 * 1024 * 1024  # 10 MB max attachment upload
    ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'webp', 'pdf'}

    # CORS & Google OAuth configuration
    CORS_ORIGIN = os.environ.get('CORS_ORIGIN', 'http://localhost:5173')
    GOOGLE_CLIENT_ID = os.environ.get('GOOGLE_CLIENT_ID', '').strip()
    GOOGLE_CLIENT_SECRET = os.environ.get('GOOGLE_CLIENT_SECRET', '').strip()
    GOOGLE_AUTO_PROVISION_STUDENT = os.environ.get('GOOGLE_AUTO_PROVISION_STUDENT', 'True').lower() in ('true', '1', 'yes')
    # Empty list means all verified Google accounts (including Gmail) are allowed for Student SSO
    ALLOWED_GOOGLE_DOMAINS = [
        d.strip().lower()
        for d in os.environ.get('ALLOWED_GOOGLE_DOMAINS', '').split(',')
        if d.strip()
    ]

    # Auth extras
    PASSWORD_RESET_EXPIRY_MINUTES = int(os.environ.get('PASSWORD_RESET_EXPIRY_MINUTES', '30'))
    FRONTEND_BASE_URL = os.environ.get('FRONTEND_BASE_URL', 'http://localhost:5173')

    # Construct MySQL Database URI
    MYSQL_URI = f"mysql+pymysql://{DB_USER}:{DB_PASSWORD}@{DB_HOST}:{DB_PORT}/{DB_NAME}"
    SQLITE_URI = f"sqlite:///{os.path.join(base_dir, 'campus_db.sqlite')}"

    USE_SQLITE_FALLBACK = os.environ.get('USE_SQLITE_FALLBACK', 'True').lower() in ('true', '1', 'yes')

    @classmethod
    def get_database_uri(cls):
        # Test if MySQL can be reached
        try:
            import pymysql
            conn = pymysql.connect(
                host=cls.DB_HOST,
                user=cls.DB_USER,
                password=cls.DB_PASSWORD,
                port=int(cls.DB_PORT),
                database=cls.DB_NAME,
                connect_timeout=2
            )
            conn.close()
            print(f"[CampusCare DB] Connected successfully to MySQL ({cls.DB_NAME} at {cls.DB_HOST}:{cls.DB_PORT})")
            return cls.MYSQL_URI
        except Exception as e:
            if cls.USE_SQLITE_FALLBACK:
                print(f"[CampusCare DB Notice] MySQL unreachable ({e}). Using SQLite fallback database ({cls.SQLITE_URI}) for seamless development.")
                return cls.SQLITE_URI
            else:
                print(f"[CampusCare DB Error] MySQL connection failed: {e}")
                return cls.MYSQL_URI

    SQLALCHEMY_DATABASE_URI = None
    SQLALCHEMY_TRACK_MODIFICATIONS = False

