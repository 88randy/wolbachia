from importlib import import_module

from django.apps import AppConfig


class PrivacyConfig(AppConfig):
    name = "privacy"

    def ready(self) -> None:
        import_module("privacy.institution_schema")
        from privacy.handlers import register_notice_handlers
        from privacy.producers import register_privacy_notice_producer

        register_notice_handlers()
        register_privacy_notice_producer()
