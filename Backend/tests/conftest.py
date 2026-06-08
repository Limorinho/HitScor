from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import cv2
import numpy as np

FIXTURES_DIR = Path(__file__).parent / "fixtures"
IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png"}


@dataclass
class Fixture:
    name: str
    image: np.ndarray
    board_center: tuple[int, int] | None
    board_radius: int | None
    dart_tip: tuple[int, int] | None
    score: int | None


def _as_point(value: Any) -> tuple[int, int] | None:
    return (int(value[0]), int(value[1])) if value is not None else None


def _load_fixture(image_path: Path) -> Fixture:
    answers = json.loads(image_path.with_suffix(".json").read_text())

    image = cv2.imread(str(image_path))
    if image is None:
        raise RuntimeError(f"Could not read fixture image: {image_path}")

    return Fixture(
        name=image_path.stem,
        image=image,
        board_center=_as_point(answers.get("board_center")),
        board_radius=answers.get("board_radius"),
        dart_tip=_as_point(answers.get("dart_tip")),
        score=answers.get("score"),
    )


def _discover_fixtures() -> list[Fixture]:
    fixtures = []
    for image_path in sorted(FIXTURES_DIR.iterdir()):
        if image_path.suffix.lower() not in IMAGE_SUFFIXES:
            continue
        if not image_path.with_suffix(".json").exists():
            continue
        fixtures.append(_load_fixture(image_path))
    return fixtures


def pytest_generate_tests(metafunc):
    if "fixture" in metafunc.fixturenames:
        fixtures = _discover_fixtures()
        metafunc.parametrize("fixture", fixtures, ids=[f.name for f in fixtures])
