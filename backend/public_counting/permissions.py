"""Permission codes of public egg counting (#458); profile names never authorize."""

PUBLIC_COUNTING_MANAGE = "public_counting.manage"
PUBLIC_COUNTING_REVIEW = "public_counting.review"

ADMIN_CODES = (PUBLIC_COUNTING_MANAGE, PUBLIC_COUNTING_REVIEW)
# [ASSUMPTION] #458: the entomologist reviews public submissions; the owner confirms or drops it.
ENTOMOLOGIST_CODES = (PUBLIC_COUNTING_REVIEW,)
