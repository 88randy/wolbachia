"""Action codes; profile names never authorize a lab operation."""

from lab.larval.permissions import ADMIN_CODES as LARVAL_ADMIN_CODES
from lab.larval.permissions import ENTOMOLOGIST_CODES as LARVAL_ENTOMOLOGIST_CODES

SAMPLE_READ = "sample.read"
BAG_RECEIVE = "bag.receive"
COUNT_CREATE = "egg_count.create"
COUNT_READ = "egg_count.read"
COUNT_VOID = "egg_count.void"
# Void/replace a count written by somebody else (supervisor, admin); COUNT_VOID alone is the author's.
COUNT_VOID_ANY = "egg_count.void_any"
REJECTION_CREATE = "lab_rejection.create"
METHOD_READ = "lab_method.read"
METHOD_MANAGE = "lab_method.manage"
METHOD_VERIFY = "lab_method.verify"
RECOUNT_CREATE = "recount.create"
RECOUNT_ADJUDICATE = "recount.adjudicate"
PADDLE_REUSE = "egg_paddle.reuse"
ANNOTATION_EXPORT = "egg_annotation.export"
ENTOMOLOGIST_CODES = (
    SAMPLE_READ,
    "sample.receive",
    "sample.result_create",
    BAG_RECEIVE,
    COUNT_CREATE,
    COUNT_READ,
    COUNT_VOID,
    REJECTION_CREATE,
    METHOD_READ,
    RECOUNT_CREATE,
    *LARVAL_ENTOMOLOGIST_CODES,
)
ADMIN_CODES = (
    "sample.collect",
    "sample.void",
    *ENTOMOLOGIST_CODES,
    COUNT_VOID_ANY,
    METHOD_MANAGE,
    METHOD_VERIFY,
    RECOUNT_ADJUDICATE,
    PADDLE_REUSE,
    ANNOTATION_EXPORT,
    *LARVAL_ADMIN_CODES,
)
