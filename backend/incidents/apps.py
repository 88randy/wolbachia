from django.apps import AppConfig


class IncidentsConfig(AppConfig):
    name = "incidents"

    def ready(self) -> None:
        from field_sync.registry import EventHandler, register
        from incidents.handlers import (
            CODES,
            COMMENT_CODES,
            apply_incident,
            apply_incident_comment,
        )
        from incidents.payloads import (
            EmergencyAccidentPayload,
            IncidentCommentPayload,
            IncidentReportPayload,
        )
        from incidents.review import IncidentCommentReviewAdapter, IncidentReviewAdapter

        register(
            EventHandler(
                "incident.report",
                1,
                IncidentReportPayload,
                apply_incident,
                codes=CODES,
                review_adapter=IncidentReviewAdapter(),
            )
        )
        # A reply is not shift work: it may arrive after the shift closed (#327).
        register(
            EventHandler(
                "incident.comment",
                1,
                IncidentCommentPayload,
                apply_incident_comment,
                codes=COMMENT_CODES,
                checks_shift=False,
                review_adapter=IncidentCommentReviewAdapter(),
            )
        )
        register(
            EventHandler(
                "emergency.accident",
                1,
                EmergencyAccidentPayload,
                apply_incident,
                codes=CODES,
                review_adapter=IncidentReviewAdapter(),
            )
        )
