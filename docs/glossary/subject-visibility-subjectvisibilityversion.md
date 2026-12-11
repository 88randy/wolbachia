---
table: "training-and-evaluations-101"
order: 60
term: "visibilidad para la persona"
code_name: "subject visibility (`SubjectVisibilityVersion`)"
---
Insert-only, per Training or EvaluationRubric setting of what a member reads of their own records: `full`, `outcome_only` or `selected` parts; latest revision wins, default `outcome_only`. API: `/trainings/{id}/visibility/`, `/evaluation-rubrics/{id}/visibility/`; read through `/me/trainings/` and `/me/evaluations/` (#460).
