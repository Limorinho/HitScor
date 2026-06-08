"""Interactive helper for building test-fixture answer files.

Click three points on a dartboard photo — the board center, a point on the
board's outer edge, and the dart tip — then type in the score. Writes a JSON
sidecar next to the image in the format the test suite expects
(see Backend/tests/fixtures/README.md).

Usage:
    python tools/annotate_fixture.py tests/fixtures/throw01.jpg
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import cv2

WINDOW = "Annotate fixture (r=restart, s=save, q=quit without saving)"
STEPS = ["board center", "a point on the board's outer edge", "dart tip"]
COLORS = [(0, 215, 255), (255, 191, 0), (60, 60, 255)]  # BGR: amber, blue, red


def main() -> None:
    if len(sys.argv) != 2:
        print("Usage: python tools/annotate_fixture.py path/to/image.jpg")
        raise SystemExit(1)

    image_path = Path(sys.argv[1])
    image = cv2.imread(str(image_path))
    if image is None:
        print(f"Could not read image: {image_path}")
        raise SystemExit(1)

    points: list[tuple[int, int]] = []

    def redraw() -> None:
        canvas = image.copy()
        for (x, y), color in zip(points, COLORS):
            cv2.drawMarker(canvas, (x, y), color, cv2.MARKER_CROSS, 20, 2)
        if len(points) >= 2:
            radius = round(math.hypot(points[1][0] - points[0][0], points[1][1] - points[0][1]))
            cv2.circle(canvas, points[0], radius, COLORS[1], 1)
        cv2.imshow(WINDOW, canvas)

    def prompt() -> None:
        if len(points) < len(STEPS):
            print(f"Click the {STEPS[len(points)]}...")
        else:
            print("All points set. Press 's' to save, 'r' to restart, 'q' to quit.")

    def on_click(event, x, y, flags, userdata) -> None:
        if event == cv2.EVENT_LBUTTONDOWN and len(points) < len(STEPS):
            points.append((x, y))
            print(f"  {STEPS[len(points) - 1]}: ({x}, {y})")
            redraw()
            prompt()

    cv2.namedWindow(WINDOW, cv2.WINDOW_NORMAL)
    cv2.setMouseCallback(WINDOW, on_click)
    redraw()
    prompt()

    while True:
        key = cv2.waitKey(20) & 0xFF
        if key == ord("q"):
            print("Quit without saving.")
            break
        if key == ord("r"):
            points.clear()
            redraw()
            prompt()
        if key in (ord("s"), 13) and len(points) == len(STEPS):
            save(image_path, points)
            break

    cv2.destroyAllWindows()


def save(image_path: Path, points: list[tuple[int, int]]) -> None:
    center, edge, dart_tip = points
    radius = round(math.hypot(edge[0] - center[0], edge[1] - center[1]))

    raw_score = input("Score for this throw (e.g. 20, 60, 50, 25, 0; blank for null): ").strip()
    score = int(raw_score) if raw_score else None

    answer = {
        "board_center": list(center),
        "board_radius": radius,
        "dart_tip": list(dart_tip),
        "score": score,
    }

    answer_path = image_path.with_suffix(".json")
    answer_path.write_text(json.dumps(answer, indent=2) + "\n")
    print(f"Saved {answer_path}")


if __name__ == "__main__":
    main()
