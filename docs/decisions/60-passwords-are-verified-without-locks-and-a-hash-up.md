---
id: 60
status: "Accepted (#4)"
owner: "PYROBYTE"
---
Passwords are verified without locks and a hash upgrade is saved under the same `User` row lock as the reset, only if the stored hash is still the verified one (not `django.contrib.auth.authenticate`, whose upgrade save is unlocked). One global row lock order: User, Device, DeviceSession, TokenPair; user locks are `FOR NO KEY UPDATE` (accounts/README.md)
