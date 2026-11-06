# FxMyRide admin UX redesign — three controlled batches

**Branch:** `feature/phase4-9-platform-completion` (existing development branch only)
**Status:** Batch 1 source integrated and CI green (recurring availability follow-up remains). Batch 2 source integrated and CI green; owner accepted the Batch 2 screens. Batch 3 source integrated as a single development-branch change, pending CI and authenticated screen QA. No main merge, deployment, customer data change, live send, or payment.
**Scope:** Every top-level admin navigation item (19/19) plus every Business Controls tool (17/17). The existing capabilities, permissions, records, service-day requests, financial evidence, and user workflows must be preserved.

## Design acceptance standards (apply to all three batches)

1. **One obvious primary action.** List/overview first; editing in a focused drawer, modal, or bounded workspace. Large multi-step forms only for genuinely multi-step or sensitive actions.
2. **Preserve functionality.** Keep server APIs, role checks, per-record access, version checks, revision history, audit logging, financial safeguards and live-action prohibitions. Do not reclassify an enquiry as a confirmed booking.
3. **Reduce cognitive load.** Standard pages show a search, status control and one primary CTA; secondary filters live under Filters. Avoid a universal filter strip on top of dedicated filters.
4. **Unsaved data protection.** Form and rich-text edits warn on leaving, if not saved; Save/Cancel have predictable outcomes. After failures, keep entered values, focus the first error, and report clearly what happened.
5. **Action integrity.** Archive differs from irreversible delete. Financial, privacy and permission changes show impact/confirmation and require current authorization. Every action reports its real result; draft is not sent; configuration is not connection.
6. **Visual system.** Preserve FxMyRide red, yellow and black branding: charcoal/black and white neutrals for the admin shell, red for the primary action, and restrained brand yellow for accent elements. Keep separate semantic success, warning and error colors for actual statuses. Maintain WCAG-friendly contrast, consistent borders, type scale, spacing, shadows and 44px minimum touch targets.
7. **Responsive and accessible.** Desktop: sidebar and focused content. Tablet: compact navigation. Mobile: tappable records/agenda rather than compressed data grids. All drawers, dialogs and tabs support keyboard operation, Escape, discernible labels, focus restoration and reduced motion.
8. **Navigation.** Shared destinations may have contextual shortcuts but only one authoritative editor for each kind of data. Preserve search/filter/scroll state when returning to a list.
9. **Real data, no decoration.** Avoid fake KPIs, placeholder statuses, invented dates and superficial charts. Use empty states with one next action. Show loading, no-permission and retry states.
10. **Acceptance per page.** Validate owner and restricted staff, empty and populated data, long names, many rows, invalid forms, network failures, keyboard controls, 360px/390px/768px/1024px/1440px viewports and exact workflow safety.

## Batch 1 — Daily operations, navigation and edit safety

**Goal:** Fast daily use without losing edits. A user can open, find, understand and act on jobs, requests and schedules without wandering between unrelated screens.

### Top-level menu (9/19)

| Page | Changes | Completion checks |
| --- | --- | --- |
| Overview | Make Overview the landing page; prioritize action-needed requests, today's jobs, unassigned jobs and outstanding invoices. Keep secondary KPIs below; provide record links. | Accurate KPIs; no fake “live” claims; each primary card navigates correctly. |
| Service requests | Preserve Active/Archived/Trash, follow-up and bulk safety; use row-open details and one main follow-up action; move Archive/Delete to secondary actions. | Data and entered follow-up survive navigation; protect purge and linked jobs; accessible details. |
| Jobs | Keep stage/counts and filters; add a job-first detail panel for status, technician, checklist, schedule and billing rather than always redirecting through Customers. | Correct job/customer linkage, no lost edits, no direct-confirmation of enquiries. |
| Job calendar | Make all desktop events and mobile agenda entries keyboard/tap actionable; provide accessible edit details, job selector, week/day/agenda modes and simple schedule/block flows. | Timezone and overlap prevention intact; event buttons open the selected record; mobile interaction verified. |
| Customers | Keep full CRM capabilities and the six-part advanced workflow; make basic profile edits and Add vehicle independent actions; preserve request conversion and billing. | No duplicate customer creation; no unsolicited invoicing; history and vehicles remain linked. |
| Dispatch | Prioritize Unassigned/Assigned/In progress; enable contextual assign/reassign from a job rather than a detached form. | Technician conflict/permissions and assignments preserved, readable mobile queue. |
| Inventory | Retain stock catalogue and usage audit; use a product drawer for adjustment, usage, reorder and history. | No negative inventory, intact stock allocation, permission-aware actions. |
| Communications | Separate Compose, Templates, Drafts/history, Settings and automation; a message draft flow is Customer → Message → Review. | Draft saves do not send; consent and invoice linking remain enforced; no duplicate drafts. |
| Reports | Differentiate from Overview; date-range summaries, trends and focused views without repeated dashboard content. | Filters and KPI periods match, invoices/receipts not misrepresented as profit. |

### Business Controls tools (4/17)

| Tool | Changes | Completion checks |
| --- | --- | --- |
| Appointments & Events | Preserve five-tab event workspace; connect selected resident to draft-job and scheduling steps with prefilled context. | Requests are never automatically confirmed; capacity and waitlist intact. |
| Jobs & Checklists | Keep progress meter and required flags; add selectable reusable checklists for frequent services without replacing mandatory tasks automatically. | Required tasks gate completion according to backend checks. |
| Technicians & Availability | Calendar/day tap opens prefilled availability editor; group hours, time off and overrides. | Staff/timezone/overlap rules intact. |
| Business Analytics | Shared reporting period, understandable headline KPIs and optional details instead of raw tables by default. | Financial classifications remain precise; restricted staff only see permitted figures. |

### Shared work delivered so far (still pending acceptance)

- Overview moved to initial navigation position.
- Overview's primary metrics now prioritize requests, technician assignment, low stock and outstanding invoices; less urgent KPIs are collapsed with direct shortcuts.
- General admin form/rich-text unsaved-edit warning added to sidebar/search/logout and browser unload; apartment form has an explicit edited-state hook.
- Existing apartment event field values are captured before adding/removing a service day; added blank dates instead of fixed sample dates; removal confirmation and save validation added.
- Desktop calendar events and mobile agenda items now open edit forms directly, with focus and touch styling.
- Large table explorer no longer stacks on top of specialized pages; small tables remain simple.
- Daily-work enhancement module provides focused request details, job/dispatch previews, customer quick actions, inventory inspection, and a three-stage no-send message composer.
- The job calendar now supports Month, Week, Day and Agenda views, date-aware navigation, editable event actions and a permission-aware request picker.
- Business Controls has non-destructive service checklist templates, targeted resident-request actions, daylight-saving-safe weekly availability and grouped detailed analytics.
- Regression tests, asset routes and cache-version references are updated. Manual browser testing, permissions validation, accessibility review and final Batch 1 acceptance remain required.

**Batch 1 gate:** Node 24 syntax + full tests + development browser walkthrough for all 13 owned screens; fix errors before calling the batch accepted. The source integration is not evidence that every UI interaction has been manually verified. No production release.

## Batch 2 — Website, content and simplified navigation

**Goal:** Everyday website editing should feel like an easy publishing and content workspace, not a wall of business configuration forms.

### Top-level menu (6/19)

| Page | Changes | Completion checks |
| --- | --- | --- |
| Business controls | Preserve 17 specialist tools and Operations/Management group; simplify navigation, breadcrumbs and search; stop competing editors across sections. | All 17 tools reachable according to permissions; no hidden critical actions. |
| Blog | Writing-first editor with clear title/body/cover, preview and Save draft; SEO/publish/revisions in secondary panels; confirmation on publish. | Autosave and revisions remain recoverable, media insertion preserves cursor and content, scheduled publishing stays correct. |
| Reviews | One genuine-feedback inbox with Pending/Published/Requests; inline moderation and public responses with safeguards. | Verified/consent rules enforced; no sample review published as genuine. |
| Services & prices | Service cards and per-service editor; show draft vs publicly published prices; avoid one long page of package fields. | Effective-date, package mapping, tax and pricing APIs remain correct. |
| Settings | Group contact, branding, homepage, buttons, service areas; distinct Save for each; preview without accidental publication. | No changes to private .env secrets or server-only settings. |
| Apartment events | Compact service-day list and details drawer; sections for dates/pricing/capacity/resident page; protect edits and removal. | Existing URLs and resident links preserved; conflicts and deadlines checked. |

### Business Controls tools (5/17)

| Tool | Changes | Completion checks |
| --- | --- | --- |
| Services & Pricing | Unified service catalogue and detail editor; clear previous/current/effective pricing and explicit website publish action. | No accidental public price changes. |
| Reviews & Responses | Shared moderation data and response editor with review kept in view. | Permissions and genuine/consent checks remain server-enforced. |
| Settings Centre | Clear active rule vs saved default distinction; task-based groups; advanced configuration collapsed. | “Recommended values” is preview-only until saved. |
| Media Library | Preserve visual thumbnail gallery, upload, search, alt, usage, archive/restore and protected delete; add focused image inspector, clearer progress and linked usage records. | Images cannot be deleted while referenced; Blog integration and valid file types work. |
| Editorial Calendar | Actionable article cards, workflow filters and revision/autosave compare/recover into draft. | Never overwrite a published article automatically. |

### Batch 2 source integration (QA not yet accepted)
- **Main Business Controls:** Context breadcrumb and convenient return to tool finder without hiding any of the 17 permission-gated tools.
- **Blog:** Grouped writing/media/SEO tabs, explicit publish confirmation, saved-article preview and existing autosave/revision logic preserved; editorial recovery opens only as a separate draft without replacing the original.
- **Reviews:** Filters for All, Published, Not published and Samples; direct path to the separate verified review inbox and requests. Manual reviews remain clearly distinguished from verified moderation.
- **Services & prices:** Website package cards and SEO service cards open one editor at a time; public price change confirmation; full settings payload preserved on PATCH; direct path to internal effective-dated catalogue.
- **Settings:** Contact/hours, brand, homepage and CTA groups with individual scoped saves that read latest settings first, plus a preview that does not publish. Existing 'Save all website settings' remains.
- **Apartment events:** Selectable service-day cards, existing per-field draft capture and single Save-all action preserved; link to event operations for residents and staffing.
- **Internal catalogue:** One service card list, edit-existing-service form and human-readable price-history names, explicit public package publishing unchanged.
- **Verified reviews:** One visual inbox with existing moderation and response forms preserved; duplicate mobile metadata table hidden when the inbox loads.
- **Settings Centre:** Per-group tabs retain independent validation, recommended default preview and individual save logic.
- **Media Library:** Responsive thumbnail inspector, dedicated image reference list and existing protected archival/deletion safeguards.
- **Editorial Calendar:** Direct Edit article option, recovery preview plus Load into a new unpublished draft action; revisions of published articles remain untouched.
- **Mobile record tables:** Both labels and actual values visible in narrow Business Controls layouts, with a single honest empty state and no invented data.
- **Security:** No changes to server authorization, invitation delivery, financial records or outbound sending. Owner screenshot findings tracked in GitHub issue #14, including outstanding recurring availability, staff presets, invitation UX, export affordances and PDF search names.

**Verification still required:** CI, real iOS Safari screenshots, 320px–1440px desktop/mobile, empty/populated datasets, staff roles, invalid/unsaved forms, publishing, media replacement by safe reupload, URL and price warnings, and read-only access. Batch 2 is not approved until these checks are complete.

**Batch 2 gate:** Browser acceptance in content-rich and empty libraries, image upload/references and writer/publisher roles; no main merge.

## Batch 3 — Administration, security, financial operations and final polish

**Goal:** Advanced actions stay powerful but clearly separated from day-to-day work; sensitive actions become understandable, deliberate, audited processes.

### Top-level menu (4/19)

| Page | Changes | Completion checks |
| --- | --- | --- |
| Staff access | Role presets + permission summary + custom-permission details; sensitive changes reviewed before Save. | Owner access preserved, session revocation and assigned-record restrictions intact. |
| Activity | Simple chronological feed, optional advanced filters, individual record detail. | No misleading “full audit” claim; latest 500 limitation and permission gate explicit. |
| Exports & backups | Unify export and protected backup access; distinguish JSON/CSV export from restore-ready encrypted archive. | Keys remain private; offsite and restore claims honest. |
| My account | Separate Profile, Password, Two-step verification and Sessions; guided authenticator/recovery-code setup. | Existing password, MFA and session security preserved; recovery codes revealed only as intended. |

### Business Controls tools (8/17)

| Tool | Changes | Completion checks |
| --- | --- | --- |
| Invoices & Documents | Invoice list + PDF actions; guided correction/credit/period lock with financial review and approval. | Immutable evidence, idempotency, tax totals and holds preserved. |
| Staff Roles & Invitations | Staff directory and role presets; guided unsent invite, status and revocation; permission comparison. | Invitation links never auto-email, roles scoped correctly. |
| Automation Centre | Draft-only rule builder: trigger, conditions, template, approval, preview; concise run history and retry states. | Never send live SMS/email or execute payments without separate authorization. |
| Integration Centre | Provider-by-provider status, requirements and setup instructions; advanced gateway settings tucked away. | Credential presence not mislabeled “connected”; no secrets exposed. |
| Backups & Recovery | Last verified backup and restore checks; safe Create backup primary action, recovery isolated and clearly labeled. | Encrypted backup verified; offsite status not overstated. |
| Secure Exports | Choose data → expiry → prepare/download; clear expiration. | Authenticated short-lived tokens, permitted records only. |
| Privacy Requests | Customer → impact preview → record request → approval → apply; guarded irreversible actions. | Legal holds, financial preservation, audit and permissions intact. |
| System Health | Clear status by current environment, latest errors and troubleshooting; no production-ready claim without checks. | Real diagnostics only; no fake green statuses. |

### Batch 3 source integration (QA still required)

- **Staff access:** Grouped permission matrix (select/clear per category); 15 example role presets for website, operations, customer service, review moderation and finance; counts and before-save review. Clear username validation. Role presets populate checkbox permissions, not an owner-grant mechanism. Server enforces permission ownership, record scope, and sensitive-action approval for elevated grants or staff reactivation/password resets; technician assigned-record restrictions are persisted.
- **Activity:** Lightweight chronological latest-500 timeline with expandable technical details, secondary filters and consistent empty state. This is not an unlimited audit archive.
- **Exports & backups:** Authorized entry points for portable JSON/CSV, time-limited secure exports and encrypted backup workflows. Portable exports are not restore-ready archives; offsite storage not presumed.
- **My account:** Separate profile, password, authenticator setup/disable and session management. Fresh authenticator secrets and recovery codes displayed only in direct user flow; session invalidation and reauthentication remain enforced.
- **Invoices & documents:** Customer name alongside invoice number for authorized lists and PDF actions, existing immutable snapshots and protected invoice corrections, credit notes, accounting locks and legal holds retained.
- **Staff roles & invitations:** Built-in role templates remain uneditable, custom roles gain grouped permission checkboxes and a before-save confirmation. Manual one-time invitation link has a copy button, no-send warning and local-network reachability warning.
- **Automation Centre:** Guided draft automation builder, explicit message-not-sent status, existing consent and retry controls retained. External delivery still disabled.
- **Integration Centre:** Provider configuration/verification navigation; unverified credentials are not described as connected.
- **Backups & Recovery:** Last verified archive summary and explicit restore-verification and offsite distinctions. Encrypted backup and legal hold safeguards retained.
- **Secure Exports:** Clear Download export and optional Copy secure link with expiry, without logging/exporting tokens.
- **Privacy Requests:** Guided preview/request/apply navigation and mandatory acknowledgement on irreversible anonymization, while server permissions, legal holds and financial evidence safeguards remain authoritative.
- **System Health:** Current-environment-only status labels, diagnostics and accurate error log visibility.
- **Design:** Consolidated red/charcoal tokens, responsive controls, readable phone cards, keyboard/focus styling and reduced-motion.

### Outstanding tracked items (GitHub issue #14)
- **Recurring technician weekly availability** remains a Batch 1 follow-up, not implemented by the Batch 3 security/content changes. It requires server-side conflict checking, timezone/DST rules and migration tests. One-off dated availability remains active; never claim recurring enforcement exists before server implementation and acceptance.
- **Automatic invitation email sending** remains disabled. A verified mail adapter and public HTTPS origin must be separately configured, approved, tested and enabled before implementing any live external email.
- **Invoice PDF filename:** existing backend already constructs customer + invoice number. Verify the real downloaded filename in browser before changing an immutable financial document flow.

**Batch 3 acceptance is pending:** full test suite, security and Docker checks, staff privilege and scope matrix, mobile iPhone/Safari screens, fresh/expired invitation links, MFA enrollment/recovery/session revocation, blocked privacy actions, backup verification, failed external integration status and rollback review. Do not merge or deploy until accepted.

**Batch 3 gate:** End-to-end regression across all 19 main pages plus 17 Business Controls, role matrix, responsive and keyboard acceptance, real CI green, deployment/rollback review. Owner approval required for any main merge or production rollout.

## Release discipline and checklists

- Each batch stays on the existing feature branch; keep PR #13 draft until all acceptance conditions pass.
- Use additive code/UI changes; do not change or migrate production records. Preserve original code history and reversible commits.
- Keep all external email/SMS, payment and provider actions off unless separately configured, tested and approved.
- Before each batch is accepted: `npm test`, `node --check public/admin.js`, `node --check public/business-manager.js`, relevant security checks, automated flow tests, and browser manual verification.
- Browser matrix: 360px, 390px, 768px, 1024px, 1440px; owner + restricted role; no-data, many-data, invalid input, permission denied and network errors.
- Review actual text labels, font contrast, focus restoration, Escape behavior, loading/saving/empty/error states, dialog scroll and page-position restoration individually.
- Do not advance to production even if tests pass; QA and owner approval are independent release gates.

## Status register

- **Batch 1:** 13 daily-work screens have targeted source-level UX improvements integrated together; automated checks and manual browser/role acceptance still determine whether the batch is approved.
- **Batch 2:** source changes integrated in one batch commit; CI and browser/role QA required before acceptance.
- **Batch 3:** all planned source-level administration and Business Controls improvements integrated as one development commit; CI and complete browser/role acceptance remain required.
- **Production:** untouched.

## Staff authority refinement — November 2026

Owner may appoint Administrators; Administrator can perform normal blog, dispatcher, finance, booking, inventory, customer service, reporting and staff work. Server blocks an Administrator from granting administrator authority, editing an Administrator account or using owner-reserved destructive/privacy/provider controls. Account access removal by Owner revokes sessions and permissions, retaining records for audit and restoration.

Staff Access and the custom role editor both support multiple role presets combined as a union, with final individual permission edits and review before saving. Record scope labels now explain all permitted versus assigned-only records.

Ownership transfer is a protected two-person process: Owner nominates an active Administrator for 24 hours with password/2FA, recipient accepts with separate password/2FA, after which both accounts sign out and the old Owner becomes an Administrator. Transfers may expire or be cancelled. Requires manual browser and security acceptance before any production deploy.

Notification proposal (NOT enabled): Reuse the existing production-gated Resend email for new callback requests, and separately implement consented admin-only PWA push notifications plus optional SMS. Never silently enable outbound email/SMS; avoid customer details in lock-screen push messages. Recurring technician availability is a separate unresolved follow-up tracked in issue #14.

## Final Issue #16 — consolidated development integration

**Feature-branch implementation; CI and physical device verification still required. No production merge or sends authorized.**

- Permanent weekly technician availability: effective-dated weekday hours in America/Toronto, repeat until changed, DST-safe coverage, one-off exceptions, protection of confirmed future bookings, permission checks and audit.
- New request/customer notifications: verified-HTTPS installed-web-app push opt-in; stored device subscriptions and VAPID-encrypted generic alerts; optional detailed Resend email and generic Twilio SMS, each separately disabled without flags, credentials and owner authorization. New callback requests, apartment service requests and new CRM customers create deduplicated alert events.
- Session behaviour: push subscriptions continue working while staff are offline or login cookies expire. Customer details remain behind authentication. Indefinite staff sessions are not required and have not been enabled.
- Staff invitations: manual copy-link remains default; email delivery explicitly selected and permitted only on production HTTPS with a verified Resend provider and STAFF_INVITE_EMAIL_ENABLED. Delivery result is recorded without logging invitation tokens.
- Setup instructions: docs/final16-notifications-setup.md. This does not change existing payment integrations or activate outbound delivery.
- Verification pending: CI, physical iPhone/Android Home Screen push, real provider inbox/SMS tests, recurring availability across time zones and DST, 19 main + 17 Business Controls screens, invoice PDF filename and protected workflows. Keep umbrella issue #16 open until those are accepted.
