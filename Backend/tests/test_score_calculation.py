from __future__ import annotations

import pytest

from main import calculate_score


def test_score_matches_manual_answer(fixture):
    if fixture.score is None:
        pytest.skip(f"{fixture.name}: no expected score to verify")

    # Uses the manually annotated dart/board positions (not the detector's
    # output) so this test isolates the scoring math from detection accuracy.
    score = calculate_score(fixture.dart_tip, fixture.board_center, fixture.board_radius)

    assert score == fixture.score, (
        f"{fixture.name}: calculated score {score} does not match manual answer "
        f"{fixture.score} for dart_tip={fixture.dart_tip}, "
        f"board_center={fixture.board_center}, board_radius={fixture.board_radius}"
    )
