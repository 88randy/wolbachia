---
id: 193
status: "Checklist-defined fail-closed behavior"
owner: "Owner / backend-dev"
---
W57 transfer purpose (#120 checklist) is explicit and optional, with an empty default that authorizes no RFC. Derive HTTP choices from the authorization model, currently only `uieb_shipment`; do not invent a second purpose for testing. The prepared and final grant sets match the same recipient, purpose, `rfc` field, live interval and exact center/quadrant. A null quadrant is an exact context, consistent with #118, not a wildcard. Omission or an internal mismatch gives blank RFC plus `rfc_not_authorized`; an unregistered HTTP choice returns coded 400 before selection. Revoked/expired grants and absent protected values remain blank.
