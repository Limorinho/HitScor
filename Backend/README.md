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

This prototype detects a probable board circle and a dart-line candidate. Actual dart scoring should come after camera mounting, board calibration, and segment mapping are stable.
