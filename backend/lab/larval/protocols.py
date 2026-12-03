"""Named calculation protocols: fixed code-owned definitions, never an arbitrary formula editor.

[ASSUMPTION] `op08-historical-v1` adopts the historical Secretaria de Salud vector manual
(printed p.67, table 3) per decision OP08. That is not a verification of the 2024 Annex 5
edition. IPP and ICPP are adopted by default; ICP, IRP and Breteau are the planner's proposal and
yield no value until an organization adopts them explicitly.
"""

from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

PROTOCOL_CODE = "op08-historical-v1"
SPECIES = ("aedes_aegypti", "aedes_albopictus")  # [ASSUMPTION] Aedes vectors only.
SCALE = 100
VALUE_PLACES = Decimal("0.1")


@dataclass(frozen=True)
class MetricDefinition:
    code: str
    numerator: str
    denominator: str
    unit: str
    default_adopted: bool
    aliases: tuple[str, ...] = ()


METRICS = (
    MetricDefinition(
        "ipp", "total_pupae", "houses_inspected", "pupae_per_100_houses", True, ("pupae_index",)
    ),
    MetricDefinition("icpp", "houses_positive_pupae", "houses_inspected", "percent", True),
    MetricDefinition("icp", "houses_positive", "houses_inspected", "percent", False),
    MetricDefinition("irp", "containers_positive", "containers_inspected", "percent", False),
    MetricDefinition(
        "breteau", "containers_positive", "houses_inspected", "containers_per_100_houses", False
    ),
)
METRIC_CODES = tuple(metric.code for metric in METRICS)
DEFAULT_ADOPTED = tuple(metric.code for metric in METRICS if metric.default_adopted)
# Only these metrics have a band store (#411); IPP and ICPP are never classified.
BANDED_METRICS = ("icp", "irp", "breteau")


def evaluate(numerator: int, denominator: int) -> Decimal | None:
    """`SCALE * numerator / denominator` rounded half-up once; a zero denominator is None."""
    if denominator == 0:
        return None
    return (Decimal(SCALE * numerator) / Decimal(denominator)).quantize(
        VALUE_PLACES, rounding=ROUND_HALF_UP
    )
