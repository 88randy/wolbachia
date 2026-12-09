"""Read-only dashboard permission codes (one per dashboard, scoped by the grant work scope)."""

OPERATIONS_READ = "analytics.operations.read"
ENTOMOLOGY_READ = "analytics.entomology.read"
WOLBACHIA_READ = "analytics.wolbachia.read"
SNAPSHOT_READ = "analytics.snapshot.read"
SNAPSHOT_FREEZE = "analytics.snapshot.freeze"

SUPERVISOR_CODES = (OPERATIONS_READ, ENTOMOLOGY_READ, SNAPSHOT_READ)
COORDINATOR_CODES = (
    OPERATIONS_READ,
    ENTOMOLOGY_READ,
    WOLBACHIA_READ,
    SNAPSHOT_READ,
    SNAPSHOT_FREEZE,
)
ENTOMOLOGIST_CODES = (ENTOMOLOGY_READ, WOLBACHIA_READ, SNAPSHOT_READ)
ADMIN_CODES = (
    OPERATIONS_READ,
    ENTOMOLOGY_READ,
    WOLBACHIA_READ,
    SNAPSHOT_READ,
    SNAPSHOT_FREEZE,
)
