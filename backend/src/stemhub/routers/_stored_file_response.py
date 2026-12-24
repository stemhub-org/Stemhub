from fastapi.responses import FileResponse

from stemhub.storage import FetchedFile


class StoredFileResponse(FileResponse):
    """Sends a stored file, then discards the copy fetched for it, however the
    request ends: a refused Range or a client that leaves too."""

    def __init__(self, file: FetchedFile, **kwargs) -> None:
        super().__init__(path=file.path, **kwargs)
        self._file = file

    async def __call__(self, scope, receive, send) -> None:
        try:
            await super().__call__(scope, receive, send)
        finally:
            self._file.discard()
