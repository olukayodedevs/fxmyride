# FxMyRide Business Manager 2.0 — Integrated Development Scope

Status: IN DEVELOPMENT. This file is an implementation contract, not evidence that features are complete.
Branch: `feature/customer-experience-upgrades`. Never merge into `main` without owner approval.

## Release rules
- Use a separate development database and never point development at production credentials or data.
- Create a verified, restorable pre-migration backup before schema changes. Preserve dated backups and test both current and legacy restore paths.
- Use additive migrations with schema versioning; never silently discard customer or booking records.
- Preserve the public site, existing booking forms, apartment landing pages, service pricing and existing SEO routes.
- Role-based permissions, audit events, validation, rate limits, and no secrets in logs.
- Customer email/SMS and payments remain opt-in and disabled until configured, approved, and tested.
- Do not automatically confirm a requested appointment. Separate enquiry, quote, confirmed job, scheduled, in-progress, completed, invoiced and paid states.
- No production deployment until all acceptance tests and owner review pass.

## Phase 1 — Operations
- Dashboard with actionable upcoming work, pending requests and operational metrics.
- Customer CRM, vehicle profiles, service histories, searchable notes.
- Work orders, technician assignment, job statuses, checklists and attachments.
- Day/week/month/agenda calendar, availability, time blocks, travel buffers and conflict prevention.
- Apartment event requests and service days integrated into planning; request is not a confirmed job.
- Confirmation and reminder email templates, delivery tracking and manual resend.

## Phase 2 — Website control
- Visual editor for existing page content, hero headings, buttons, images and service copy.
- Managed media library with image upload, safe file validation, alt text, image optimization and deletion protections.
- SEO manager for titles, descriptions, canonical URLs, robots settings, social previews and structured data.
- Slug changes with collision checks and permanent redirects; preserve old backlinks.
- Draft, preview, publish, revision history and rollback.
- Apartment and other campaign landing page templates.

## Phase 3 — Finance and automation
- Estimates, approval workflow, line items, taxes, invoices, receipts and payment status.
- Provider-backed payments, webhook signature validation, idempotency and refunds where supported.
- Email and consent-based SMS templates with event triggers, delivery history, retry policy and opt-outs.
- Technician checklists and customer review requests.
- Never send automated messages to real customers from development.

## Phase 4 — Advanced management
- Authenticated customer portal with strict per-customer access.
- Inventory, stock adjustments and low-stock alerts.
- Recurring maintenance recommendations and customer opt-in reminders.
- Route planning with travel-time buffers and service area rules.
- Analytics: conversion, revenue, workload, repeat customers and campaign attribution.
- Multiple technicians, shifts and workload planning.

## Shared data architecture
Design separate entities for customers, vehicles, enquiries, jobs, appointments, staff assignments, event campaigns, quotes, invoices, payments, inventory, media, page revisions, SEO rules, communication templates, notification outbox and delivery logs. Link via stable IDs and enforce referential integrity. Existing leads and bookings must be migrated or linked non-destructively.

## Acceptance tests before release
1. Existing public pages, pricing, navigation, booking forms and Collegeview Commons request flow still work.
2. Existing Admin authentication, permissions and audit history still work.
3. Existing backup can be restored into a clean environment and migrated forward; newly created backup can restore all new tables and uploaded media.
4. Job calendar detects overlaps and honors time blocks and staff availability.
5. Request does not equal confirmed booking; confirmation occurs only through explicit workflow.
6. Content preview does not publish; revisions and SEO redirects can be rolled back.
7. No customer emails, SMS or payments are sent from development.
8. All modules have automated API/security tests and desktop/mobile browser QA.
9. Integration secrets are server-side only, and payment webhooks are verified.
10. Deployment and rollback runbook is tested before any main-branch merge.

## Implementation status
- Existing development work: redesigned admin, request management, customer directory, monthly calendar and audit explorer. These require regression testing.
- All other features: PLANNED, NOT YET IMPLEMENTED.
- The full platform must not be represented as completed until the tests above pass.
