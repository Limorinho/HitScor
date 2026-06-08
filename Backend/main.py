from __future__ import annotations

import base64
import json
import math
from dataclasses import asdict, dataclass
from typing import Any

import cv2
import numpy as np
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware


app = FastAPI(title="HitScor Dart Tracker Prototype")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@dataclass
class DetectionResult:
    frame_width: int
    frame_height: int
    board_detected: bool
    board_center: tuple[int, int] | None
    board_radius: int | None
    dart_tip: tuple[int, int] | None
    score: int | None
    message: str


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.websocket("/ws/frames")
async def frames(websocket: WebSocket) -> None:
    await websocket.accept()

    try:
        while True:
            payload = await websocket.receive()
            frame_bytes = _extract_frame_bytes(payload)

            if not frame_bytes:
                await websocket.send_json({"error": "No frame bytes received"})
                continue

            frame = _decode_jpeg(frame_bytes)
            if frame is None:
                await websocket.send_json({"error": "Could not decode frame"})
                continue

            result = analyse_frame(frame)
            await websocket.send_json(asdict(result))
    except WebSocketDisconnect:
        return


def _extract_frame_bytes(payload: dict[str, Any]) -> bytes | None:
    if payload.get("bytes") is not None:
        return payload["bytes"]

    text = payload.get("text")
    if not text:
        return None

    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        return None

    image = data.get("image")
    if not image:
        return None

    if "," in image:
        image = image.split(",", 1)[1]

    try:
        return base64.b64decode(image)
    except ValueError:
        return None


def _decode_jpeg(frame_bytes: bytes) -> np.ndarray | None:
    buffer = np.frombuffer(frame_bytes, dtype=np.uint8)
    return cv2.imdecode(buffer, cv2.IMREAD_COLOR)


def analyse_frame(frame: np.ndarray) -> DetectionResult:
    height, width = frame.shape[:2]
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    gray = cv2.medianBlur(gray, 5)

    circles = cv2.HoughCircles(
        gray,
        cv2.HOUGH_GRADIENT,
        dp=1.2,
        minDist=max(width, height) // 3,
        param1=90,
        param2=42,
        minRadius=max(20, min(width, height) // 8),
        maxRadius=max(40, min(width, height) // 2),
    )

    board_center: tuple[int, int] | None = None
    board_radius: int | None = None
    if circles is not None:
        circle = np.uint16(np.around(circles[0][0]))
        board_center = (int(circle[0]), int(circle[1]))
        board_radius = int(circle[2])

    dart_tip = find_dart_tip_candidate(frame, board_center, board_radius)
    score = calculate_score(dart_tip, board_center, board_radius)

    return DetectionResult(
        frame_width=width,
        frame_height=height,
        board_detected=board_center is not None,
        board_center=board_center,
        board_radius=board_radius,
        dart_tip=dart_tip,
        score=score,
        message=(
            "Frame processed."
            if score is not None
            else "Frame processed. Waiting for a clear board and dart detection before scoring."
        ),
    )


SEGMENT_ORDER = (20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5)
SEGMENT_ANGLE_DEGREES = 360 / len(SEGMENT_ORDER)

# Ring boundaries as a fraction of the detected board radius, based on
# standard dartboard proportions (assumes board_radius is the outer edge
# of the double ring, i.e. the circle Hough detection locks onto).
INNER_BULL_RATIO = 0.037
OUTER_BULL_RATIO = 0.094
TREBLE_RING_RATIOS = (0.582, 0.629)
DOUBLE_RING_RATIOS = (0.953, 1.0)


def calculate_score(
    dart_tip: tuple[int, int] | None,
    board_center: tuple[int, int] | None,
    board_radius: int | None,
) -> int | None:
    if dart_tip is None or board_center is None or not board_radius:
        return None

    dx = dart_tip[0] - board_center[0]
    dy = dart_tip[1] - board_center[1]
    distance_ratio = float(np.hypot(dx, dy)) / board_radius

    if distance_ratio <= INNER_BULL_RATIO:
        return 50
    if distance_ratio <= OUTER_BULL_RATIO:
        return 25
    if distance_ratio > DOUBLE_RING_RATIOS[1]:
        return 0

    segment = _segment_for_angle(dx, dy)
    if TREBLE_RING_RATIOS[0] < distance_ratio <= TREBLE_RING_RATIOS[1]:
        return segment * 3
    if DOUBLE_RING_RATIOS[0] < distance_ratio <= DOUBLE_RING_RATIOS[1]:
        return segment * 2
    return segment


def _segment_for_angle(dx: float, dy: float) -> int:
    angle = math.degrees(math.atan2(dx, -dy)) % 360
    index = int((angle + SEGMENT_ANGLE_DEGREES / 2) % 360 // SEGMENT_ANGLE_DEGREES)
    return SEGMENT_ORDER[index]


def find_dart_tip_candidate(
    frame: np.ndarray,
    board_center: tuple[int, int] | None,
    board_radius: int | None,
) -> tuple[int, int] | None:
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    edges = cv2.Canny(gray, 80, 180)

    lines = cv2.HoughLinesP(
        edges,
        rho=1,
        theta=np.pi / 180,
        threshold=70,
        minLineLength=40,
        maxLineGap=12,
    )
    if lines is None:
        return None

    candidates: list[tuple[float, tuple[int, int]]] = []
    for line in lines[:, 0]:
        x1, y1, x2, y2 = [int(v) for v in line]
        length = float(np.hypot(x2 - x1, y2 - y1))
        if length < 40:
            continue

        endpoints = [(x1, y1), (x2, y2)]
        if board_center and board_radius:
            endpoints.sort(
                key=lambda point: abs(
                    np.hypot(point[0] - board_center[0], point[1] - board_center[1])
                    - board_radius
                )
            )
        candidates.append((length, endpoints[0]))

    if not candidates:
        return None

    candidates.sort(reverse=True, key=lambda item: item[0])
    return candidates[0][1]

