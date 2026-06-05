# HitScor Mobile Prototype

Expo React Native app for scoring darts games and streaming camera frames to the local Python backend.

## Run

```powershell
cd Frontend
npm install
npm start
```

Open the app with Expo Go or an emulator. Replace the default backend URL in the app with your computer's LAN IP:

```text
ws://YOUR_COMPUTER_LAN_IP:8000/ws/frames
```

Keep the phone and backend computer on the same Wi-Fi network.

## Current prototype features

- Add and rename players
- Choose 501, 301, or Count Up
- Track whose turn it is
- Log scores manually, including quick-score buttons
- Undo the last throw
- Manually reorder players and edit scores
- Save games locally on the device
- View, load, and delete saved games
- Open the camera tracker panel and stream frames to the backend
