from importlib import import_module

from django.apps import AppConfig


class PrivacyConfig(AppConfig):
    name = "privacy"

    def ready(self) -> None:
        import_module("privacy.institution_schema")
        from privacy.producers import register_privacy_notice_producer

        register_privacy_notice_producer()
