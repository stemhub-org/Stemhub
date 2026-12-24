"""Sends emails, through Resend when RESEND_API_KEY is set, or else through an
SMTP server, which every email provider has (SMTP_*). Resend is reached over
HTTPS: some hosts, such as Railway's cheaper plans, block SMTP."""
import os
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formatdate, make_msgid, parseaddr

import httpx

ENVIRONMENT = os.getenv("ENVIRONMENT", "local").lower()
TIMEOUT_SECONDS = 20
# Submission, where the connection becomes encrypted, and the port encrypted from the start.
DEFAULT_PORT = 587
IMPLICIT_TLS_PORT = 465
RESEND_URL = "https://api.resend.com/emails"
# Enough of Resend's answer to know why it refused an email.
MAX_REASON_LENGTH = 300


class EmailNotConfigured(RuntimeError):
    pass


class EmailRefused(RuntimeError):
    pass


def can_send_email() -> bool:
    return bool((_resend_key() or os.getenv("SMTP_HOST")) and os.getenv("EMAIL_FROM"))


def send_email(to: str, subject: str, text: str) -> None:
    """Blocks until the server took the email: call it from a thread."""
    if not can_send_email():
        raise EmailNotConfigured("Set EMAIL_FROM, and RESEND_API_KEY or SMTP_HOST")
    sender = os.environ["EMAIL_FROM"]
    key = _resend_key()
    if key:
        _send_with_resend(key, sender, to, subject, text)
    else:
        _send_with_smtp(sender, to, subject, text)


def _resend_key() -> str:
    return os.getenv("RESEND_API_KEY", "").strip()


def _send_with_resend(key: str, sender: str, to: str, subject: str, text: str) -> None:
    # As a header, httpx would refuse it with the whole key in its error, which is logged.
    if not key.isascii() or not key.isprintable() or " " in key:
        raise EmailNotConfigured("RESEND_API_KEY has a space, a line break or another unexpected character in it")
    answer = httpx.post(
        RESEND_URL,
        # Resend refuses requests without a User-Agent.
        headers={"Authorization": f"Bearer {key}", "User-Agent": "stemhub-backend"},
        json={"from": sender, "to": [to], "subject": subject, "text": text},
        timeout=TIMEOUT_SECONDS,
    )
    if not answer.is_success:
        raise EmailRefused(f"Resend answered {answer.status_code}: {answer.text[:MAX_REASON_LENGTH]}")


def _send_with_smtp(sender: str, to: str, subject: str, text: str) -> None:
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
