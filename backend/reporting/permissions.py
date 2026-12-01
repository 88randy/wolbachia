"""Label generation is independent of ordinary resource reads."""

LABEL_PERMISSIONS = {
    "lot": "lot.label",
    "ovitrap": "ovitrap.label",
    "bag": "bag.label",
    "release-device": "release_device.label",
    "sample": "sample.label",
}

READ_PERMISSIONS = {
    "lot": "lot.read",
    "ovitrap": "ovitrap.read",
    "bag": "reading.read",
    "release-device": "release.read",
    "sample": "sample.read",
}

ADMIN_CODES = tuple(LABEL_PERMISSIONS.values())
