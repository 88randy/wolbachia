"""#381: the demo seed ranks its epi weeks inside the seasonality tables on any date."""

from datetime import date, timedelta

import pytest

from core.time import epi_week_label
from organizations.demo_seed.history import (
    MEAN_EGGS_BY_WEEK,
    SHIFT_DAYS,
    WEEKS,
    visit_day,
)
from organizations.demo_seed.lab_history import weeks_ago_of


def seeded_weeks(today: date, convention: str) -> list[str]:
    """Epi weeks of every reading visit (the placement visit, WEEKS + 1, has no bag)."""
    return sorted(
        {
            epi_week_label(visit_day(today, weeks_ago, shift), convention)
            for weeks_ago in range(1, WEEKS + 1)
            for shift in SHIFT_DAYS
        }
    )


@pytest.mark.parametrize("convention", ["mmwr", "iso"])
def test_a_date_that_seeds_nine_epi_weeks_still_ranks_every_week(convention):
    weeks = seeded_weeks(date(2026, 11, 30), convention)  # the date CI first failed on
    assert len(weeks) == WEEKS + 1
    ranks = [weeks_ago_of(weeks, week) for week in weeks]
    assert ranks == [8, 8, 7, 6, 5, 4, 3, 2, 1]
    assert set(ranks) <= MEAN_EGGS_BY_WEEK.keys()


@pytest.mark.parametrize("convention", ["mmwr", "iso"])
def test_no_date_of_the_year_ranks_outside_the_seasonality_tables(convention):
    start = date(2026, 1, 1)
    for offset in range(365):
        weeks = seeded_weeks(start + timedelta(days=offset), convention)
        assert set(map(lambda week: weeks_ago_of(weeks, week), weeks)) <= MEAN_EGGS_BY_WEEK.keys()
