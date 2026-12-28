"""
WebSocket connection manager.
Manages per-user WebSocket connections for real-time push notifications.
"""
import asyncio
import json
from typing import Optional
from datetime import datetime

from fastapi import WebSocket
from app.core.logger import get_logger

logger = get_logger(__name__)


class ConnectionManager:
    """
    Manages active WebSocket connections per user.
    A user can have multiple connections (multiple tabs/devices).
    """

    def __init__(self):
        # user_id -> set of WebSocket connections
        self._connections: dict[str, set[WebSocket]] = {}
        self._lock = asyncio.Lock()

    async def connect(self, user_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        async with self._lock:
            if user_id not in self._connections:
                self._connections[user_id] = set()
            self._connections[user_id].add(websocket)
        logger.info("ws_connected", user_id=user_id, total=len(self._connections.get(user_id, set())))

    async def disconnect(self, user_id: str, websocket: WebSocket) -> None:
        async with self._lock:
            if user_id in self._connections:
                self._connections[user_id].discard(websocket)
                if not self._connections[user_id]:
                    del self._connections[user_id]
        logger.info("ws_disconnected", user_id=user_id)

    async def send_to_user(self, user_id: str, event: str, data: dict) -> None:
        """Send a message to all connections of a specific user."""
        message = json.dumps({
            "event": event,
            "data": data,
            "timestamp": datetime.utcnow().isoformat(),
        })

        connections = self._connections.get(user_id, set()).copy()
        if not connections:
            return

        dead_connections = []
        for ws in connections:
            try:
                await ws.send_text(message)
            except Exception:
                dead_connections.append(ws)

        # Clean up dead connections
        if dead_connections:
            async with self._lock:
                for ws in dead_connections:
                    if user_id in self._connections:
                        self._connections[user_id].discard(ws)
                    if user_id in self._connections and not self._connections[user_id]:
                        del self._connections[user_id]

    async def broadcast(self, event: str, data: dict) -> None:
        """Send a message to all connected users."""
        message = json.dumps({
            "event": event,
            "data": data,
            "timestamp": datetime.utcnow().isoformat(),
        })

        all_connections = []
        for user_conns in self._connections.values():
            all_connections.extend(user_conns)

        for ws in all_connections:
            try:
                await ws.send_text(message)
            except Exception:
                pass

    def is_connected(self, user_id: str) -> bool:
        return user_id in self._connections and len(self._connections[user_id]) > 0

    @property
    def active_connections_count(self) -> int:
        return sum(len(conns) for conns in self._connections.values())

    @property
    def active_users_count(self) -> int:
        return len(self._connections)


# Singleton instance
ws_manager = ConnectionManager()
