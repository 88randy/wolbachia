"""Seed MX 2026-2028: the mandatory rest days of Ley Federal del Trabajo art. 74 (#462 S5).

[ASSUMPTION] Entered as data for the owner to review; it is not a legal determination.
Fraction IX (election days) is not seeded: ordinary federal elections fall on a Sunday, and
local or extraordinary ones are added by a platform admin (country set) or an organization
admin (overlay) as a new revision. Later years are added from the platform screen.
"""

from datetime import date, timedelta

from django.apps.registry import Apps
from django.db import migrations
from django.db.backends.base.schema import BaseDatabaseSchemaEditor

YEARS = (2026, 2027, 2028)
MONDAY = 0


def _nth_monday(year: int, month: int, nth: int) -> date:
    first = date(year, month, 1)
    return first + timedelta(days=(MONDAY - first.weekday()) % 7 + 7 * (nth - 1))


def mx_rest_days(year: int) -> list[dict[str, str]]:
    days = [
        (date(year, 1, 1), "holidays.name.newYear"),  # I
        (_nth_monday(year, 2, 1), "holidays.name.constitutionDay"),  # II, for Feb 5
        (_nth_monday(year, 3, 3), "holidays.name.benitoJuarezBirthday"),  # III, for Mar 21
        (date(year, 5, 1), "holidays.name.laborDay"),  # IV
        (date(year, 9, 16), "holidays.name.independenceDay"),  # V
        (_nth_monday(year, 11, 3), "holidays.name.revolutionDay"),  # VI, for Nov 20
        (date(year, 12, 25), "holidays.name.christmas"),  # VIII
    ]
    # VII: every six years when the federal executive power is transmitted (Oct 1 since 2024).
    if (year - 2024) % 6 == 0:
        days.append((date(year, 10, 1), "holidays.name.executivePowerTransmission"))
    return [
        {"date": day.isoformat(), "name_key": key, "name": ""} for day, key in sorted(days)
    ]


def seed(apps: Apps, schema_editor: BaseDatabaseSchemaEditor) -> None:
    version = apps.get_model("holidays", "HolidayCalendarVersion")
    alias = schema_editor.connection.alias
    for year in YEARS:
        if not version.objects.using(alias).filter(country="MX", year=year).exists():
            version.objects.using(alias).create(
                country="MX", year=year, revision=1, dates=mx_rest_days(year)
            )


class Migration(migrations.Migration):
    dependencies = [("holidays", "0001_holiday_calendar_versions")]

    # Reverse keeps the rows: versions are insert-only.
    operations = [migrations.RunPython(seed, migrations.RunPython.noop)]
