"""Email delivery service for CampusCare authentication mails.

Uses SMTP credentials from environment variables. When SMTP credentials are
absent, emails are logged to the console so development still works without
real Gmail credentials.
"""

import os
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

from dotenv import load_dotenv

load_dotenv()

SMTP_HOST = os.environ.get('SMTP_HOST', 'smtp.gmail.com')
SMTP_PORT = int(os.environ.get('SMTP_PORT', '587'))
SMTP_USER = os.environ.get('SMTP_USER', '')
SMTP_PASSWORD = os.environ.get('SMTP_PASSWORD', '')
MAIL_FROM = os.environ.get('MAIL_FROM', SMTP_USER or 'CampusCare <no-reply@campuscare.edu>')


def send_email(to_email, subject, html_body):
    """Send an HTML email. Falls back to console logging when SMTP is unset."""
    if not SMTP_USER or not SMTP_PASSWORD:
        print(f"[CampusCare Mailer] SMTP not configured. Would send to {to_email}:")
        print(f"  Subject: {subject}")
        print(f"  Body: {html_body[:500]}...")
        return True

    try:
        msg = MIMEMultipart('alternative')
        msg['Subject'] = subject
        msg['From'] = MAIL_FROM
        msg['To'] = to_email
        msg.attach(MIMEText(html_body, 'html', 'utf-8'))

        with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=15) as server:
            server.starttls()
            server.login(SMTP_USER, SMTP_PASSWORD)
            server.sendmail(MAIL_FROM, [to_email], msg.as_string())
        print(f"[CampusCare Mailer] Sent '{subject}' to {to_email}")
        return True
    except Exception as e:
        print(f"[CampusCare Mailer] Failed to send email to {to_email}: {e}")
        return False


def send_password_reset_email(to_email, reset_link, expires_minutes=30):
    html_body = f"""
    <html>
    <body style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color:#2563eb;">CampusCare Password Reset</h2>
      <p>Hello,</p>
      <p>We received a request to reset your CampusCare password.</p>
      <p>Click the secure link below to choose a new password. This link is
         valid for <strong>{expires_minutes} minutes</strong> and can be used only once.</p>
      <p style="text-align:center; margin: 30px 0;">
        <a href="{reset_link}"
           style="background:#2563eb; color:#fff; padding:12px 28px;
                  border-radius:8px; text-decoration:none; font-weight:bold;">
          Reset My Password
        </a>
      </p>
      <p>Or paste this URL into your browser:</p>
      <p style="word-break: break-all; color:#555;">{reset_link}</p>
      <p style="color:#999; font-size:12px;">
        If you did not request this, you can safely ignore this email.
        Your password will not change.
      </p>
    </body>
    </html>
    """
    return send_email(to_email, 'CampusCare — Reset Your Password', html_body)
