# HitScor Backend Prototype

Python + FastAPI + OpenCV service that receives mobile camera frames over WebSocket.

## Run

```powershell
cd Backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

Health check:

```text
http://localhost:8000/health
```

Mobile clients on the same Wi-Fi should connect to:

```text
ws://YOUR_COMPUTER_LAN_IP:8000/ws/frames
```

This prototype detects a probable board circle and a dart-line candidate, then maps the dart tip to a dartboard segment/ring to produce a score. Detection accuracy should improve after camera mounting and board calibration are stable.

## Test

```powershell
cd Backend
.\.venv\Scripts\Activate.ps1
pytest
```

Tests verify board detection, dart-tip detection, and score calculation against your own photos with manually-written expected answers. See [tests/fixtures/README.md](tests/fixtures/README.md) for how to add an image and its answer file.
