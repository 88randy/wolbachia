import type { privacyNotice as esPrivacyNotice } from "../es-MX/privacyNotice.ts";
export const privacyNotice: Record<keyof typeof esPrivacyNotice, string> = {
  "privacyNotice.gate.title": "Privacy notice",
  "privacyNotice.gate.intro":
    "To keep using the platform, read version {version} of the notice and confirm you read it.",
  "privacyNotice.gate.bodyLabel": "Notice text",
  "privacyNotice.gate.accept": "I confirm I read the notice",
  "privacyNotice.gate.signOut": "Sign out",
  "privacyNotice.gate.optionalTitle": "Optional uses",
  "privacyNotice.gate.optionalHint":
    "They are not required. You can continue without accepting them.",
  "privacyNotice.gate.loading": "Loading the privacy notice.",
  "privacyNotice.gate.failed": "Your confirmation could not be saved. Try again.",
  "privacyNotice.gate.loadFailed": "The notice could not be loaded. Try again.",
  "privacyNotice.gate.retry": "Retry",
  "privacyNotice.admin.title": "Privacy notice",
  "privacyNotice.admin.description":
    "Every published version is kept and never edited. Publishing a new one asks everyone to confirm it again.",
  "privacyNotice.admin.publish": "Publish version",
  "privacyNotice.admin.publishDescription":
    "Write the text in Spanish; English is optional and, if missing, Spanish is shown.",
  "privacyNotice.admin.version": "Version",
  "privacyNotice.admin.versionHint": "A short unique identifier, for example 2026-02.",
  "privacyNotice.admin.bodyEs": "Text in Spanish (Mexico)",
  "privacyNotice.admin.bodyEn": "Text in English (optional)",
  "privacyNotice.admin.purposes": "Optional uses",
  "privacyNotice.admin.purposesHint": "Codes separated by commas. Leave empty if there are none.",
  "privacyNotice.admin.submit": "Publish",
  "privacyNotice.admin.published": "Version published.",
  "privacyNotice.admin.history": "Published versions",
  "privacyNotice.admin.historyEmpty": "No version has been published yet.",
  "privacyNotice.admin.colVersion": "Version",
  "privacyNotice.admin.colEffective": "Effective from",
  "privacyNotice.admin.colAuthor": "Published by",
  "privacyNotice.admin.colLanguages": "Languages",
  "privacyNotice.admin.colPurposes": "Optional uses",
  "privacyNotice.admin.noPurposes": "None",
  "privacyNotice.admin.unknownAuthor": "System",
  "privacyNotice.admin.errorExists": "A version with that identifier already exists.",
  "privacyNotice.admin.errorBeforeCurrent":
    "The effective date cannot be earlier than the current version's.",
  "privacyNotice.admin.errorGeneric": "It could not be published. Check the data and try again.",
  "privacyNotice.admin.loadFailed": "The history could not be loaded. Try again.",
};
