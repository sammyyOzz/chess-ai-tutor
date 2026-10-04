import smtplib

from api.services.email import send_password_reset_email as deliver_password_reset_email
from api.tasks.celery import celery_app


@celery_app.task(
  name="api.tasks.email.send_password_reset_email",
  autoretry_for=(OSError, smtplib.SMTPException),
  retry_backoff=True,
  retry_jitter=True,
  retry_kwargs={"max_retries": 3},
)
def send_password_reset_email(email: str, reset_url: str) -> None:
  deliver_password_reset_email(email, reset_url)