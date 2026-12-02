"""The project page asks the storage whether a preview exists (issue #339):
a storage that fails must not stop the page from opening."""
from __future__ import annotations

import logging
import uuid
from unittest.mock import MagicMock

from stemhub.routers.projects import _project_has_preview


def test_the_storage_answer_is_returned():
    storage = MagicMock()
    storage.has_project_preview.return_value = True
    project_id = uuid.uuid4()

    assert _project_has_preview(storage, project_id) is True
    storage.has_project_preview.assert_called_once_with(project_id)


def test_a_failing_storage_means_no_preview_and_is_logged(caplog):
    storage = MagicMock()
    storage.has_project_preview.side_effect = RuntimeError("invalid_grant: Bad Request")
    project_id = uuid.uuid4()

    with caplog.at_level(logging.WARNING, logger="stemhub.routers.projects"):
        assert _project_has_preview(storage, project_id) is False

    assert str(project_id) in caplog.text
