import asyncio
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.workers.acquisition_manager import acquisition_manager, ws_hub

router = APIRouter(tags=["WebSocket Streaming"])


@router.websocket("/ws/assets/{asset_id}")
async def asset_telemetry_ws(websocket: WebSocket, asset_id: int, client_id: str | None = None) -> None:
    await websocket.accept()
    cid = client_id or uuid.uuid4().hex[:12]
    queue = await ws_hub.register(asset_id, cid)
    seq = 0
    try:
        # Send immediate current snapshot if a session is active
        rt = acquisition_manager.get_runtime(asset_id)
        if rt and rt.latest_snapshot:
            await websocket.send_json(
                {
                    "event_type": "initial_snapshot",
                    "schema_version": "2.0",
                    "asset_id": asset_id,
                    "session_id": rt.session_db_id,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                    "sequence_number": seq,
                    "data_source": rt.data_source,
                    "payload": rt.latest_snapshot,
                }
            )
            seq += 1

        while True:
            try:
                msg = await asyncio.wait_for(queue.get(), timeout=15.0)
                await websocket.send_json(msg)
            except asyncio.TimeoutError:
                await websocket.send_json(
                    {
                        "event_type": "heartbeat",
                        "schema_version": "2.0",
                        "asset_id": asset_id,
                        "session_id": rt.session_db_id if (rt := acquisition_manager.get_runtime(asset_id)) else None,
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                        "sequence_number": seq,
                        "data_source": rt.data_source if rt else "none",
                        "payload": {"status": "alive"},
                    }
                )
                seq += 1
    except WebSocketDisconnect:
        pass
    finally:
        await ws_hub.unregister(asset_id, cid)
