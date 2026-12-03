"""Push small JSON events to connected browsers over WebSockets.

Groups:
  public       every visitor (logged in or not)
  staff        admins
  user-<id>    one signed-in user, on every device they have open
"""

import logging

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db import transaction

logger = logging.getLogger(__name__)

PUBLIC = "public"
STAFF = "staff"


def user_group(user_id) -> str:
    return f"user-{user_id}"


def _send_now(groups, event_type, data):
    layer = get_channel_layer()
    if layer is None:
        return
    message = {"type": "broadcast", "payload": {"type": event_type, "data": data}}
    for group in set(groups):
        try:
            async_to_sync(layer.group_send)(group, message)
        except Exception:  # a dropped event must never break the request that caused it
            logger.exception("Could not send %s to %s", event_type, group)


def send(groups, event_type: str, data: dict) -> None:
    """Send after the current transaction commits, so clients never fetch data that isn't saved."""
    groups = [g for g in groups if g]
    transaction.on_commit(lambda: _send_now(groups, event_type, data))
