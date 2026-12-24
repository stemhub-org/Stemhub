"""Emails go out through any provider's SMTP server, never in clear."""
from __future__ import annotations

from unittest.mock import MagicMock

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
    for name in (*SETTINGS, "SMTP_PORT"):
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
