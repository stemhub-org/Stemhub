"""Sends emails through an SMTP server, which every email provider has:
changing provider only changes the settings (SMTP_*, EMAIL_FROM)."""
import os
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formatdate, make_msgid, parseaddr

ENVIRONMENT = os.getenv("ENVIRONMENT", "local").lower()
TIMEOUT_SECONDS = 20
# Submission, where the connection becomes encrypted, and the port encrypted from the start.
DEFAULT_PORT = 587
IMPLICIT_TLS_PORT = 465


class EmailNotConfigured(RuntimeError):
    pass


def can_send_email() -> bool:
    return bool(os.getenv("SMTP_HOST") and os.getenv("EMAIL_FROM"))


def send_email(to: str, subject: str, text: str) -> None:
    """Blocks until the server took the email: call it from a thread."""
    if not can_send_email():
        raise EmailNotConfigured("SMTP_HOST and EMAIL_FROM are not set")
    sender = os.environ["EMAIL_FROM"]
    message = EmailMessage()
    message["From"] = sender
    message["To"] = to
    message["Subject"] = subject
    message["Date"] = formatdate()
    message["Message-ID"] = make_msgid(domain=parseaddr(sender)[1].rpartition("@")[2])
    message.set_content(text)
    with _connect() as server:
        username = os.getenv("SMTP_USERNAME")
        if username:
            server.login(username, os.getenv("SMTP_PASSWORD", ""))
        server.send_message(message)


def _connect() -> smtplib.SMTP:
    host = os.environ["SMTP_HOST"]
    port = int(os.getenv("SMTP_PORT") or DEFAULT_PORT)
    context = ssl.create_default_context()
    if port == IMPLICIT_TLS_PORT:
        return smtplib.SMTP_SSL(host, port, timeout=TIMEOUT_SECONDS, context=context)
    server = smtplib.SMTP(host, port, timeout=TIMEOUT_SECONDS)
    # Only a test server on the developer's computer may go without encryption.
    is_test_server = ENVIRONMENT == "local" and host in ("localhost", "127.0.0.1", "host.docker.internal")
    if not is_test_server:
        try:
            server.starttls(context=context)
        except Exception:
            server.close()
            raise
    return server
