---
id: 42
status: "Accepted (2026-11-03, #3)"
owner: "PYROBYTE / Client"
---
A rule version's `effective_from` is requested as a local date: today takes effect at `now()` (always allowed; the latest `effective_from` wins), a future date at 00:00 in the organization's timezone (at most 365 days ahead, one non-voided version per date), a past date is rejected (`effective_from_in_past`). A scheduled version is corrected by voiding it and adding another. Rule parameters are per organization, with no regional override
