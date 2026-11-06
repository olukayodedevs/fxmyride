# Business Controls guided experience (development only)

Updated 2026-11-05. This change is on `feature/phase4-9-platform-completion`; it has not been merged or deployed to production.

## What is implemented

- All 17 tools have short purpose statements, clearer actions, a common mobile layout, and an Advanced actions/details section instead of a wall of forms. Existing backend permission checks are preserved.
- Icon-led Operations/Management list and scroll-to-content-after-load. Fast taps are queued, and saves retain their approximate scroll position with specific success feedback.
- Media Library has real image upload via the existing authenticated `/api/admin/media` endpoint, thumbnail gallery, search, Active/Used/Unused/Archived filtering, preview, alt-text editing, copy link, reference checking, archive/restore and backend-protected removal. Used/Unused counts are retrieved from content references on the server.
- Editorial Calendar displays articles by month/status with authenticated previews. Autosave recovery shows readable text and a copy action; it never overwrites a published article automatically.
- Reviews has a searchable moderation inbox and review links from existing completed jobs. Sending invitations is still manual.
- Event Operations has service-day overview, resident requests and task shortcuts for scheduling, staff, stock, and settings.
- Financial documents now have a replacement-invoice line-item builder with estimated subtotal/tax/total, and explicit confirmations for high-risk actions.
- Service Catalogue has searchable service cards with active status and price/publishing actions.
- Staff Availability has a weekly team calendar and day-level form shortcuts.
- Job Checklists can select a real work order and complete/undo individual tasks with a progress meter. The backend remains the source of truth for completion enforcement.
- Settings show which settings actually affect operations and provide an explicit, non-saving Restore recommended values option.
- Staff Roles shows a searchable directory. Invitations and roles remain permission-gated; invitation links are not automatically emailed.
- Secure Exports shows readable expiration choices, restricted to the backend's current maximum of one hour.
- Privacy has a pre-application impact report, customer selector where access permits, required approval and safety confirmations.
- Automation Centre shows scenario cards and live state of **draft generation only**. No actual customer message is sent by these controls.
- Analytics shows a period filter, KPIs, job bars, and previous-period comparison; recorded payments are not represented as net profit.
- System Health shows current-environment diagnostics and does not claim live production verification.
- Integration Centre retains provider cards and setup guidance. Presence of a credential is not represented as a verified live connection.

## Not yet complete

These are intentionally **not** represented as live features:
- OAuth connections/credential provisioning and verified provider adapters (Resend, Twilio, Stripe, calendar, accounting).
- Real Square Tap to Pay acceptance/testing and verified payment reconciliation. Handoff remains disabled without staging HTTPS and approved Square setup.
- Automatic email/SMS sending, external accounting syncing, and offsite backup provider setup.
- In-place replacement of referenced uploaded images. Upload a new file, then update references through content editing.
- Single-click server-side autosave restoration into a new/published article (current UI safely previews/copies the content).
- Actual end-to-end visual testing on different mobile devices and assistive technologies.

## Safe verification

Run `npm test` and visually inspect `/admin` on a local or staging environment. Check both owner and limited-permission users, empty and populated libraries, small screens, modal focus and scrolling, and safe failure paths. Check no real charges, deployments, external sends or production DB changes occur without explicit approval.
