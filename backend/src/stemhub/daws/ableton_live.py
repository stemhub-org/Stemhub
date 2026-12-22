"""Ableton Live: its projects are saved and restored, but not read yet."""
from .base import DawAdapter

ABLETON_LIVE = DawAdapter(name="Ableton Live", project_extensions=(".als",))
