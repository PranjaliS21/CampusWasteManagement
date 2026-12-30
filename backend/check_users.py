from app import app
from models import db, User

with app.app_context():
    for u in User.query.all():
        print(u.email, '|', u.role, '|', u.account_status)
