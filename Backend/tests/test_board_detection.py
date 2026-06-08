from __future__ import annotations

import math

import pytest

from main import analyse_frame

CENTER_TOLERANCE_PX = 25
RADIUS_TOLERANCE_RATIO = 0.15


def test_board_center_and_radius_within_tolerance(fixture):
    if fixture.board_center is None or fixture.board_radius is None:
        pytest.skip(f"{fixture.name}: no expected board position to verify")

    result = analyse_frame(fixture.image)

    assert result.board_detected, f"{fixture.name}: expected the board to be detected"
    assert result.board_center is not None
    assert result.board_radius is not None

    center_distance = math.hypot(
        result.board_center[0] - fixture.board_center[0],
        result.board_center[1] - fixture.board_center[1],
    )
    assert center_distance <= CENTER_TOLERANCE_PX, (
        f"{fixture.name}: detected board center {result.board_center} is "
        f"{center_distance:.1f}px from expected {fixture.board_center} "
        f"(tolerance {CENTER_TOLERANCE_PX}px)"
    )

    radius_diff_ratio = abs(result.board_radius - fixture.board_radius) / fixture.board_radius
    assert radius_diff_ratio <= RADIUS_TOLERANCE_RATIO, (
        f"{fixture.name}: detected board radius {result.board_radius} differs "
        f"from expected {fixture.board_radius} by {radius_diff_ratio:.0%} "
        f"(tolerance {RADIUS_TOLERANCE_RATIO:.0%})"
    )
