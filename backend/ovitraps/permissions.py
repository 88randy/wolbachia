"""Explicit read permissions; sync writes retain field_event.sync."""

OVITRAP_READ = "ovitrap.read"
READING_READ = "reading.read"
RELOCATION_READ = "relocation.read"
# A supervisor voids an accepted reading from the web; the phone's own void stays author-only.
READING_VOID = "reading.void"
# Registering sticker batches is an inventory write (warehouse, admin, supervisor): there is no
# dedicated label permission, so it reuses the one that lets a profile register lots.
OVITRAP_LABEL_MINT = "lot.create"
# Printing bag stickers is the same inventory task as printing ovitrap stickers.
BAG_LABEL_MINT = OVITRAP_LABEL_MINT
OVITRAP_REMOVAL_RESOLVE = "removal.resolve"
READ_CODES = (OVITRAP_READ, READING_READ, RELOCATION_READ)
RELOCATION_DECIDE = "relocation.decide"
