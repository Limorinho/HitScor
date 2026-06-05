# HitScor

Darts scoring app with computer-vision dart detection.

- **Frontend** — Expo React Native app for managing games and streaming camera frames
- **Backend** — Python / FastAPI service that processes frames with OpenCV to detect the board and dart tip

## Structure

```
HitScor/
├── Frontend/   # Expo React Native app
└── Backend/    # FastAPI + OpenCV frame processor
```

## Quick start

Run the backend first, then the frontend. Both must be on the same Wi-Fi network.

See [Backend/README.md](Backend/README.md) and [Frontend/README.md](Frontend/README.md) for per-service setup instructions.

## Status

Early prototype. Board circle detection and dart-line candidate detection are working. Actual segment scoring requires camera mounting, board calibration, and segment mapping.
