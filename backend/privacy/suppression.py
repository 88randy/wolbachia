"""One deterministic small-cell mask shared by all public aggregate margins."""

from dataclasses import dataclass

from django.conf import settings


@dataclass(frozen=True)
class Cell:
    period: str
    area: str
    contributors: int


def policy_version() -> str:
    """Include configured defaults so consumers can distinguish different policies."""
    return (
        f"{settings.PORTAL_SUPPRESSION_POLICY_VERSION}:k{settings.PORTAL_MIN_CELL}"
        f":openqa{int(settings.PORTAL_EXCLUDE_OPEN_BLIND_COUNTS)}"
    )


def suppressed_cells(cells: list[Cell]) -> set[tuple[str, str]]:
    """Protect nonempty primary cells and the second cell needed by either margin."""
    hidden = {
        (cell.period, cell.area)
        for cell in cells
        if 0 < cell.contributors < settings.PORTAL_MIN_CELL
    }
    groups: dict[tuple[str, str], list[Cell]] = {}
    for cell in cells:
        if cell.contributors:
            groups.setdefault(("period", cell.period), []).append(cell)
            groups.setdefault(("area", cell.area), []).append(cell)
    while True:
        before = len(hidden)
        for group in groups.values():
            if sum((cell.period, cell.area) in hidden for cell in group) != 1:
                continue
            companions = [cell for cell in group if (cell.period, cell.area) not in hidden]
            if companions:
                companion = min(
                    companions, key=lambda cell: (cell.contributors, cell.period, cell.area)
                )
                hidden.add((companion.period, companion.area))
        if len(hidden) == before:
            return hidden
