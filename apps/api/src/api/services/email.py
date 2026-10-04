import smtplib
import ssl
from email.message import EmailMessage
from html import escape
from importlib.resources import files

from api.core.config import config


def _password_reset_html(reset_url: str) -> str:
  template = files("api.email_templates").joinpath("password_reset.html").read_text(encoding="utf-8")
  return template.replace("{{ reset_url }}", escape(reset_url, quote=True))


def send_password_reset_email(email: str, reset_url: str) -> None:
  message = EmailMessage()
  message["Subject"] = "Reset your Chess Tutor password"
  message["From"] = config.MAIL_FROM
  message["To"] = email
  message.set_content(
    "We received a request to reset your password. "
    f"Use this link within 45 minutes: {reset_url}\n\n"
    "If you did not request this, you can ignore this email."
  )
  message.add_alternative(_password_reset_html(reset_url), subtype="html")

  context = ssl.create_default_context()
  with smtplib.SMTP(config.SMTP_HOST, config.SMTP_PORT, timeout=20) as smtp:
    smtp.starttls(context=context)
    smtp.login(config.SMTP_USERNAME, config.SMTP_PASSWORD)
    smtp.send_message(message)