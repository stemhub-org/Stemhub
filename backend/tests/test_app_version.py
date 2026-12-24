"""The oldest desktop app version the backend still accepts."""
import pytest
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.testclient import TestClient

from stemhub.app_version import MinimumAppVersionMiddleware, minimum_app_version


def _client(minimum: str | None) -> TestClient:
    app = FastAPI()
    app.add_middleware(MinimumAppVersionMiddleware, minimum=minimum)
    app.add_middleware(CORSMiddleware, allow_origins=["app://stemhub"])
    app.get("/")(lambda: "ok")
    return TestClient(app)


@pytest.mark.parametrize(("minimum", "sent", "status"), [
    ("1.2.0", "1.1.9", 426),
    ("1.2.0", "0.99.99", 426),
    ("1.2.0", "1.2.0", 200),
    ("1.2.0", "1.10.0", 200),
    ("1.2.0", "1.2.0-beta.3", 200),
    ("1.2.0", "1.1.0+build.7", 426),
    ("1.2.0", "nonsense", 426),
    ("1.2.0", None, 200),  # the website and the plugin
    (None, "0.0.1", 200),
])
def test_only_an_app_older_than_the_minimum_is_refused(minimum, sent, status) -> None:
    response = _client(minimum).get("/", headers={"X-StemHub-App-Version": sent} if sent else {})
    assert response.status_code == status


def test_the_refusal_names_the_minimum_and_is_readable_by_the_app_window() -> None:
    response = _client("1.2.0").get("/", headers={"X-StemHub-App-Version": "1.0.0", "Origin": "app://stemhub"})
    assert response.json() == {"detail": {"error": "app_update_required", "minimum_version": "1.2.0"}}
    assert response.headers["access-control-allow-origin"] == "app://stemhub"


def test_the_setting_is_optional_but_a_typo_stops_the_backend(monkeypatch) -> None:
    monkeypatch.setenv("STEMHUB_MIN_APP_VERSION", " ")
    assert minimum_app_version() is None
    monkeypatch.setenv("STEMHUB_MIN_APP_VERSION", "1.2.0")
    assert minimum_app_version() == "1.2.0"
    monkeypatch.setenv("STEMHUB_MIN_APP_VERSION", "1.2")
    with pytest.raises(RuntimeError, match="STEMHUB_MIN_APP_VERSION"):
        minimum_app_version()
