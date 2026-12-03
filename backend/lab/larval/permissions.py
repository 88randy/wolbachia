"""Action codes of the optional larval module (W42); profile names never authorize."""

LARVAL_SURVEY_READ = "larval_survey.read"
LARVAL_SURVEY_CREATE = "larval_survey.create"
LARVAL_SURVEY_VOID = "larval_survey.void"
LARVAL_MODULE_ENABLE = "larval_module.enable"
ENTOMOLOGIST_CODES = (LARVAL_SURVEY_READ, LARVAL_SURVEY_CREATE)
ADMIN_CODES = (*ENTOMOLOGIST_CODES, LARVAL_SURVEY_VOID, LARVAL_MODULE_ENABLE)
