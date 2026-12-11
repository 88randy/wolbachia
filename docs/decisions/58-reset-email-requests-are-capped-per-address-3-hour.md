---
id: 58
status: "Accepted (#4)"
owner: "PYROBYTE"
---
Reset email requests are capped per address (3/hour, env-configurable) on top of the per-IP throttle. Trade-off accepted: anyone who knows an address can delay its owner's reset up to an hour, in exchange for no inbox flooding. The address travels as a Celery argument (broker trusted) with a redacted `argsrepr`
