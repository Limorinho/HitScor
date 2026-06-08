from __future__ import annotations

import math

import pytest

from main import analyse_frame

TIP_TOLERANCE_PX = 30


def test_dart_tip_within_tolerance(fixture):
    if fixture.dart_tip is None:
        pytest.skip(f"{fixture.name}: no expected dart tip to verify")

    result = analyse_frame(fixture.image)

    assert result.dart_tip is not None, f"{fixture.name}: expected a dart tip to be detected"

    distance = math.hypot(
        result.dart_tip[0] - fixture.dart_tip[0],
        result.dart_tip[1] - fixture.dart_tip[1],
    )
    assert distance <= TIP_TOLERANCE_PX, (
        f"{fixture.name}: detected dart tip {result.dart_tip} is {distance:.1f}px "
        f"from expected {fixture.dart_tip} (tolerance {TIP_TOLERANCE_PX}px)"
    )
