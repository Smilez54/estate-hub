from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.contrib.auth import get_user_model
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import AccessToken

from .events import PUBLIC, STAFF, user_group


@database_sync_to_async
def user_from_token(token: str):
    try:
        user_id = AccessToken(token)["user_id"]
    except (TokenError, KeyError):
        return None
    return get_user_model().objects.filter(pk=user_id, is_active=True).first()


class EventsConsumer(AsyncJsonWebsocketConsumer):
    """
    One socket per browser tab. Everyone joins the public group on connect.

    To receive private events the client sends {"type": "auth", "token": "<access token>"}
    as a message (not in the URL, so tokens never end up in server logs). Sending
    {"type": "auth", "token": null} signs the socket out again.
    """

    async def connect(self):
        self.private_groups = []
        await self.channel_layer.group_add(PUBLIC, self.channel_name)
        await self.accept()

    async def disconnect(self, code):
        await self.channel_layer.group_discard(PUBLIC, self.channel_name)
        await self._leave_private()

    async def receive_json(self, content, **kwargs):
        if content.get("type") == "ping":
            await self.send_json({"type": "pong"})
            return
        if content.get("type") != "auth":
            return

        await self._leave_private()
        token = content.get("token")
        if not token:
            await self.send_json({"type": "auth.anonymous"})
            return

        user = await user_from_token(token)
        if user is None:
            await self.send_json({"type": "auth.failed"})
            return

        self.private_groups = [user_group(user.pk)] + ([STAFF] if user.is_staff else [])
        for group in self.private_groups:
            await self.channel_layer.group_add(group, self.channel_name)
        await self.send_json({"type": "auth.ok", "data": {"user_id": user.pk}})

    async def _leave_private(self):
        for group in self.private_groups:
            await self.channel_layer.group_discard(group, self.channel_name)
        self.private_groups = []

    async def broadcast(self, event):
        await self.send_json(event["payload"])
