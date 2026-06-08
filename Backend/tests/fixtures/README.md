# Test fixtures

Drop dartboard photos here together with a JSON sidecar describing the
manually-verified answer for that photo. The test suite picks up any image
that has a matching JSON file and skips the rest.

## Adding an image

The easiest way to find the pixel coordinates and write the JSON file is the
annotation helper — it shows the photo, you click the three points, type in
the score, and it writes the sidecar for you:

```powershell
cd Backend
.\.venv\Scripts\Activate.ps1
python tools/annotate_fixture.py tests/fixtures/throw01.jpg
```

Click, in order: the board center, a point on the board's outer edge (used to
work out the radius), then the dart tip. Press `s` to save, `r` to redo the
clicks, `q` to quit without saving.

If you'd rather write the JSON by hand, name it the same as the image (just a
different extension), e.g. `throw01.jpg` + `throw01.json`: 

```json
{
  "board_center": [320, 240],
  "board_radius": 180,
  "dart_tip": [410, 200],
  "score": 60
}
```

- `board_center` — `[x, y]` pixel coordinates of the board's center, as you'd
  measure it by eye on the image
- `board_radius` — pixel radius of the board, out to the outer edge of the
  double ring (the circle the board-detection step locks onto)
- `dart_tip` — `[x, y]` pixel coordinates of where the dart tip touches the
  board
- `score` — the score that throw is worth (e.g. `20`, `60` for a treble 20,
  `50` for bullseye, `25` for outer bull, `0` for a miss)

Set any field to `null` to skip the corresponding check for that image, e.g.
a board-only photo with no dart in it:

```json
{
  "board_center": [320, 240],
  "board_radius": 180,
  "dart_tip": null,
  "score": null
}
```

Supported image formats: `.jpg`, `.jpeg`, `.png`. Images without a matching
`.json` file are ignored by the test suite.

## Running the tests

```powershell
cd Backend
.\.venv\Scripts\Activate.ps1
pytest
```

With no fixtures added yet, the tests report as skipped — add an image +
JSON pair and re-run to start verifying detection and scoring against your
manual answers.
