"""Emails go out through Resend or any provider's SMTP server, never in clear."""
from __future__ import annotations

from unittest.mock import MagicMock

import httpx
import pytest

from stemhub import mailer

SETTINGS = {
    "SMTP_HOST": "smtp.example.com",
    "SMTP_USERNAME": "stemhub",
    "SMTP_PASSWORD": "not-a-real-one",
    "EMAIL_FROM": "StemHub <hello@example.com>",
}


@pytest.fixture
def server(monkeypatch) -> MagicMock:
    for name in (*SETTINGS, "SMTP_PORT", "RESEND_API_KEY"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setattr(mailer, "ENVIRONMENT", "production")
    server = MagicMock()
    server.__enter__.return_value = server
    for name in ("SMTP", "SMTP_SSL"):
        monkeypatch.setattr(mailer.smtplib, name, MagicMock(return_value=server))
    return server


def _set(monkeypatch, **more: str) -> None:
    for name, value in {**SETTINGS, **more}.items():
        monkeypatch.setenv(name, value)


def test_without_settings_no_email_can_go_out(server) -> None:
    assert mailer.can_send_email() is False
    with pytest.raises(mailer.EmailNotConfigured):
        mailer.send_email("maya@example.com", "Hello", "Text")


def test_an_email_goes_out_encrypted(monkeypatch, server) -> None:
    _set(monkeypatch)
    assert mailer.can_send_email() is True
    mailer.send_email("maya@example.com", "Été", "Bonjour à toi")
    assert mailer.smtplib.SMTP.call_args.args == ("smtp.example.com", 587)
    names = [call[0] for call in server.method_calls]
    assert names.index("starttls") < names.index("login") < names.index("send_message")
    assert server.starttls.call_args.kwargs["context"].check_hostname is True
    server.login.assert_called_once_with("stemhub", "not-a-real-one")
    message = server.send_message.call_args.args[0]
    assert (message["To"], message["From"], message["Subject"]) == ("maya@example.com", SETTINGS["EMAIL_FROM"], "Été")
    assert message.get_content().strip() == "Bonjour à toi"
    assert message["Date"] and message["Message-ID"].endswith("@example.com>")


def test_port_465_is_encrypted_from_the_start(monkeypatch, server) -> None:
    _set(monkeypatch, SMTP_PORT="465")
    mailer.send_email("maya@example.com", "Hello", "Text")
    mailer.smtplib.SMTP.assert_not_called()
    assert mailer.smtplib.SMTP_SSL.call_args.kwargs["context"].check_hostname is True
    server.starttls.assert_not_called()


def test_only_a_test_server_on_a_developers_computer_may_be_unencrypted(monkeypatch, server) -> None:
    _set(monkeypatch)
    server.has_extn.return_value = False
    mailer.send_email("maya@example.com", "Hello", "Text")
    server.starttls.assert_called_once()  # smtplib raises when the server can't.
    server.reset_mock()
    monkeypatch.setattr(mailer, "ENVIRONMENT", "local")
    monkeypatch.setenv("SMTP_HOST", "localhost")
    mailer.send_email("maya@example.com", "Hello", "Text")
    server.starttls.assert_not_called()
    monkeypatch.setenv("SMTP_HOST", "smtp.example.com")
    mailer.send_email("maya@example.com", "Hello", "Text")
    server.starttls.assert_called_once()


@pytest.fixture
def resend(monkeypatch, server) -> MagicMock:
    post = MagicMock(return_value=httpx.Response(200, json={"id": "49a3999c"}))
    monkeypatch.setattr(mailer.httpx, "post", post)
    monkeypatch.setenv("RESEND_API_KEY", "not-a-real-key")
    monkeypatch.setenv("EMAIL_FROM", SETTINGS["EMAIL_FROM"])
    return post


def test_with_a_resend_key_an_email_goes_out_over_https(resend, server) -> None:
    assert mailer.can_send_email() is True
    mailer.send_email("maya@example.com", "Été", "Bonjour à toi")
    assert resend.call_args.args == ("https://api.resend.com/emails",)
    sent = resend.call_args.kwargs
    assert sent["json"] == {
        "from": SETTINGS["EMAIL_FROM"], "to": ["maya@example.com"], "subject": "Été", "text": "Bonjour à toi"
    }
    assert sent["headers"]["Authorization"] == "Bearer not-a-real-key"
    # Resend refuses the requests without one.
    assert sent["headers"]["User-Agent"]
    assert sent["timeout"] == mailer.TIMEOUT_SECONDS


def test_resend_is_used_rather_than_smtp_when_both_are_set(monkeypatch, resend) -> None:
    _set(monkeypatch)
    mailer.send_email("maya@example.com", "Hello", "Text")
    resend.assert_called_once()
    mailer.smtplib.SMTP.assert_not_called()


def test_a_resend_key_needs_a_sender(monkeypatch, resend) -> None:
    monkeypatch.delenv("EMAIL_FROM")
    assert mailer.can_send_email() is False
    with pytest.raises(mailer.EmailNotConfigured):
        mailer.send_email("maya@example.com", "Hello", "Text")
    resend.assert_not_called()


def test_a_key_pasted_with_a_line_break_still_works(monkeypatch, resend) -> None:
    monkeypatch.setenv("RESEND_API_KEY", " not-a-real-key\n")
    mailer.send_email("maya@example.com", "Hello", "Text")
    assert resend.call_args.kwargs["headers"]["Authorization"] == "Bearer not-a-real-key"
    monkeypatch.setenv("RESEND_API_KEY", " \n")
    assert mailer.can_send_email() is False


def test_an_email_resend_refuses_says_why_without_the_key(resend) -> None:
    resend.return_value = httpx.Response(403, json={"name": "validation_error", "message": "The domain is not verified."})
    with pytest.raises(mailer.EmailRefused, match="403.*domain is not verified") as refused:
        mailer.send_email("maya@example.com", "Hello", "Text")
    assert "not-a-real-key" not in str(refused.value)


@pytest.mark.parametrize("key", ["not-a-real\nkey", "not-a-real key", "not-a-real\u200bkey"])
def test_a_broken_resend_key_is_never_shown(monkeypatch, resend, key) -> None:
    monkeypatch.setenv("RESEND_API_KEY", key)
    with pytest.raises(mailer.EmailNotConfigured) as refused:
        mailer.send_email("maya@example.com", "Hello", "Text")
    assert "not-a-real" not in str(refused.value)
    resend.assert_not_called()
