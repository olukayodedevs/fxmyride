# FxMyRide Phases 4–9 development checkpoint

Date: 2026-10-30. This is an implemented development checkpoint, not acceptance of all phases or a production release.

## Source and integration

- Repository: olukayodedevs/fxmyride.
- Source: `feature/phase4-9-documents-retention`, commit `92e10fea916a7dffcfa00336133dc048d0850096`.
- Target development integration: `feature/customer-experience-upgrades`, inspected baseline `8f37b0f4d040f21998ba75792e911aa8731e336c`.
- Review branch: `feature/phase4-9-platform-completion`. Its GitHub commit history identifies the published checkpoint; local source import has a synthetic root and must never be pushed over remote history.
- Existing retention work is included. Shared migrations, API dispatch, permission enforcement and admin navigation integrate the new modules in the review branch. Keep the PR in draft until browser acceptance and remaining functional gaps are resolved.
- No main merge, deployment, production database access, live messaging or real payment processing was performed.

## Implemented scope and remaining acceptance work

| Phase | Implemented in this checkpoint | Remaining work / limits |
| --- | --- | --- |
| 4: Settings and security | Settings catalogue distinguishes enforced settings from saved defaults; role templates/custom-role backend; invitation acceptance; session controls; sensitive approval; MFA replay safeguards; server-side action permissions; assigned-record restrictions; permission auditing. | Full custom-role editor and cross-role browser acceptance. Saved defaults are not represented as globally enforced policies. |
| 5: Documents and data protection | Issued invoice snapshots; stable PDF regeneration; credit notes/corrections backend; payment idempotency; holds; period locks; encrypted database/media backup and verification; disabled-by-default scheduler; expiring authenticated exports; privacy requests with holds and finance preservation. | Offsite backup transport and disaster recovery on a separate host; end-to-end credit-note download UI; fuller correction/period-lock controls; verified legal retention requirements. Legacy backup CLI still makes plaintext staging backups and is not the encrypted scheduler. |
| 6: Commercial and events | Effective-dated integer-cent prices, eligibility/promotions/tax quotes and explicit public-package publication; event/property/template/recurrence backend; capacity/waitlist registration; assignment/check-in/conversion; inventory reservation; scheduling conflict and availability checks; required job checklists/completion notes. | Complete admin forms for all event template/recurrence/inventory operations; full estimate-to-catalogue workflow acceptance; labour-cost profitability accounting. Registration remains a request and never confirms an appointment automatically. |
| 7: Content and reviews | Editorial revisions, autosave, approval, rollback and scheduling backend; SEO description/canonical fields and redirects; article counts; media protection; one-use verified review requests, consent, moderation and responses backend; public review form. | Autosave recovery UI, public rendering of business responses and richer moderation/media controls; full browser/editor acceptance. |
| 8: Automation and integrations | Consent-aware draft rules, conditional triggers, approvals, idempotency, retry metadata/history, quiet hours, opt-out enforcement; hooks for completion/scheduling/estimate/invoice events; signed/replay-protected integration envelopes; reporting and health endpoints. | Native provider adapters, real connection checks, scheduled retry execution and external failure alerts. Webhook format is an FxMyRide gateway envelope, not a native Stripe/Twilio/Resend signature implementation. Financial analytics need reconciliation for all credit/correction cases; contribution reporting excludes labour. No live action adapters are enabled. |
| 9: UI and QA | Unified Business controls entry with permission-aware modules, settings forms, document/catalogue/event/data-protection/editorial/automation controls, search and pagination, loading/error states, save/cancel, responsive CSS and focus states; invitation/review forms. | Browser interaction, mobile/tablet layout, keyboard and accessibility acceptance are unverified. Chromium installation failed; no usable browser binary. Do not call this phase complete based on syntax/API tests. |

## Executed verification

- Original source baseline: 30 tests passed.
- Final `npm test`: **64 passed, 0 failed, 0 skipped** on Node 24.22.1.
- `node --check`: **44 JavaScript/MJS files passed** across source, public, tests, scripts and server.
- The 11 platform integration tests exercise issued-document immutability/cache regeneration, financial redaction/module permissions/record scopes, scheduling and checklists, catalogue pricing, waitlists and conversion, encrypted backup restoration/export minimization, signed webhook forgery/replay rejection, HTTP route compatibility, consent-aware automatic draft creation/idempotency, privacy/holds/token revocation, and repeated additive migration of legacy issued invoices.
- Governance and growth unit tests cover additional permission, account and editorial rules. Existing tests continue to pass.
- Tests use temporary development data. Browser visual tests, Docker execution, production rollout, external-provider tests and offsite restore drills were **not run**.

## Security and operation notes

- Backups require `BACKUP_ENCRYPTION_KEY` (64 hex characters); `BACKUP_ROOT` optionally selects protected storage. Keep the key outside the backup directory. Scheduler is disabled until configured. Verify recovery including independent key recovery before release.
- Backup verify-restore uses isolated temporary data; it does not overwrite the running database. It does not prove offsite recoverability.
- Finalized financial evidence is retained separately from the expiring PDF cache. Legacy issued records are explicitly labelled imported snapshots. No legal compliance certification is implied.
- Exports require authentication, permissions, owner-bound short-lived tokens and exclude credential tables. Invitation/review links are bearer secrets: distribute privately; the application does not send them in this checkpoint.
- Privacy processing preserves financial evidence and honors holds. Review tokens expire, event identifiers are anonymized uniquely and communication consent is withdrawn. No real customer data was processed.
- Automation produces drafts only. Existing external notification paths additionally require production configuration and `EXTERNAL_ACTIONS_AUTHORIZED=true`; do not set this without separate authorization and provider acceptance testing.
- Gateway webhook verification requires a timestamp and HMAC over the exact raw body, configured provider secret, replay checks and a bounded body. It records receipts without performing external business actions.
- Migration orchestration uses a savepoint; migrations are additive and repeatable in tests. Before any real rollout, take and verify a backup. Do not downgrade code against a migrated live database without a separately tested recovery plan.

## Files and next checkpoint

New modules: `src/governance.mjs`, `financial-documents.mjs`, `data-protection.mjs`, `commercial-events.mjs`, `growth.mjs`, `automation-platform.mjs`, `workspace-operations.mjs`, `platform.mjs`, `action-pages.mjs`; new public controls/styles and account forms; new governance/growth/platform integration tests.

Existing integration points changed: `src/db.mjs`, `admin-api.mjs`, `app.mjs`, `permissions.mjs`, `security.mjs`, `backup.mjs`, `invoice-pdf.mjs`, `apartment-events.mjs`, `pages.mjs`, `public/admin.js`, and `server.mjs`. The Git diff is the authoritative full file list.

Resume with browser acceptance once a browser is available, fix observed UI defects, then complete the remaining backend-to-UI workflows listed above. Native provider and offsite capabilities require actual service configuration and separate authorization before external execution. Preserve the tested checkpoint and avoid repeating source discovery and the original baseline checks.

Production approval remains required for main merge/deployment, production data changes, customer messaging and real payment/refund actions. These are not requested merely to save this development checkpoint.

## Batch A continuation — 2026-10-30 (not yet accepted)

- Added authenticated credit-note PDF endpoint at `GET /api/admin/credit-note-pdf?id=<uuid>&download=1`, requiring both `finance.view` and `documents.view`, with assigned-work-order scope checks, existing immutable credit-note rendering, and document-access audit events.
- Added Business controls for credit-note downloads, invoice corrections (credit plus replacement draft), accounting-period locks/unlocks with sensitive approval, and custom-role creation/editing with version checks and permission selection.
- Added a credit-note PDF HTTP regression test covering authentication, invalid IDs, download headers, PDF signature, and audit event.
- **Validation:** `public/business-manager.js` parsed successfully as browser JavaScript. **Node tests and browser acceptance were not executed** in this continuation because a runnable checkout was unavailable; the container could not resolve GitHub. The previously reported 64 passing tests do **not** cover these new changes.
- **Next:** Obtain a normal checkout of this branch, run Node 24 `npm test` and `node --check`, fix failures, exercise role editor and financial forms in browser with test data, then mark Batch A accepted. Do not proceed to Batch B before acceptance.

