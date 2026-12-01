"""Label generation is independent of ordinary resource reads."""

from inventory.permissions import LOT_READ
from lab.permissions import SAMPLE_READ
from ovitraps.permissions import OVITRAP_READ, READING_READ
from releases.permissions import RELEASE_READ

LABEL_PERMISSIONS = {
    "lot": "lot.label",
    "ovitrap": "ovitrap.label",
    "bag": "bag.label",
    "release-device": "release_device.label",
    "sample": "sample.label",
}

READ_PERMISSIONS = {
    "lot": LOT_READ,
    "ovitrap": OVITRAP_READ,
    "bag": READING_READ,
    "release-device": RELEASE_READ,
    "sample": SAMPLE_READ,
}

ADMIN_CODES = tuple(LABEL_PERMISSIONS.values())
