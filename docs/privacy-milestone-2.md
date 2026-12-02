# Milestone 2 privacy implementation plan

Build on `develop-privacy`, in issue order, using the existing Django/DRF and
React clients. Each delivery gets focused type, lint, formatting and module
tests, then a conventional backend commit and a normal branch push. No PR.
The build-phase rules take precedence over full-suite/review ceremony.

1. **#438:** reuse the motorcycle scope predicate before and under the fuel
   lock; prove revoked scope, nondisclosure and historical review authority.
2. **#439:** derive public figures from effective sources and current laboratory
   results. Share the laboratory arithmetic with W53. Suppress a canonical
   week/quadrant matrix by distinct contributors, apply complementary suppression
   and withhold unsafe margins across routes. Preserve null/suppressed/no-data
   states through the portal tables, charts, maps and CSV. Document configurable
   defaults and verify 9/10 boundaries, differencing, isolation and lab parity.
3. **#440:** authenticate institution reads using W66 keys only, project the same
   protected figures within the key's center/quadrant, and retain one safe audit
   event per call. Check each refusal, scope and suppression at the HTTP boundary.
   Use a metadata-only migration for the audit extension; unknown keys have no
   invented tenant or key identity. Document the W71 API examples in `docs/`.
4. **#121 checklist:** exclude voided/unapplied readings and voided or blind-hidden
   counts. Explicit void inclusion adds a flag and never bypasses blindness or
   unapplied-source exclusion. Verify the delivered CSV and XLSX content.
5. **#120 checklist:** propagate the export purpose and require an exact live
   recipient/purpose/field/scope authorization before decrypting an RFC. Verify
   omission notes for absent/mismatched/revoked/expired grants and release for
   an exact match.

Record engineering assumptions in `decisions.md`. Regenerate the API client
twice from backend source at the end of the block and confirm idempotence.
Use only the `wolbachia-privacy` PostgreSQL container on host port 55900;
reuse its test database and remove that compose stack after the block.
