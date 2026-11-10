# FxMyRide — Unified Booking / Job / Customer Workflow

Status: Original workflow merged through PR #21. This document includes proposed mobile form corrections on **fix/booking-mobile-submit-and-vehicle-picker**; that fix is not live until reviewed, merged and deployed. Preserve encrypted backup policy, live customer database and private server configuration.

## The one-rule concept

A public enquiry is a LEAD, not a customer. Book job is the single staff confirmation action that creates or reuses the customer, creates the linked work order, optionally schedules a confirmed calendar appointment, optionally connects a vehicle and technician, and updates the lead to Booked. Either an online lead or a phone/walk-in can use the same short booking form. A customer may have multiple jobs, dates, invoices and payments. A job is manageable from Jobs, Calendar or Customer without changing dashboards.

Book job itself does not email customers, charge cards, record revenue or issue invoices.

## Entry 1: Online enquiry

1. Public quote/callback submission creates a service request. It stays a lead until staff books a job.
2. Default Service requests view highlights unbooked leads; the All filter retains booked, closed and older leads for history.
3. Staff reviews the enquiry, contacts the person to confirm the service, then clicks Book job. They can book immediately even if a date and place have not been agreed.
4. The booking form pre-fills name, phone, email, service and any existing address or vehicle context. Staff can correct the booking details without rewriting the original lead.
5. Required: **name, phone, job type**. Optional: **both appointment dates, email, address, city, postal code, notes, technician and any vehicle details**. Vehicle year, make and model use the existing public form's searchable NHTSA-backed selector, with an Other fallback for unlisted cars.
6. One save validates contact details and duplicates, then atomically creates the customer and job. If both dates are provided, also validate availability and create one confirmed calendar appointment. Without dates, the job is Confirmed but Unscheduled until staff adds dates later; the lead still becomes Booked. If anything fails, no partial customer/job/calendar record is left behind.
7. A previously booked lead cannot create another job. Open its existing job to modify.

## Entry 2: Phone call, walk-in, or returning customer

1. Click + Book job in the dashboard topbar, or Book another job in an existing customer's options.
2. Enter the same minimal details and optional extras.
3. Existing active customer contact matches are reused by normalized phone/email, and conflicting matches stop for manual review rather than merging two customers. A selected existing customer is reused.
4. The save opens the job workspace immediately. When dates were omitted, show Not scheduled; the job can be scheduled later from Modify booking. No separate create-customer, create-work-order or calendar steps.

## Unified management

### Jobs

Jobs > Manage opens the same shared job workspace. Primary actions are Modify booking, Invoices & payments and Technician where permissions allow. The compact Options menu also provides job status and customer history.

Modify booking opens the original booking form, prefilled with saved data. Staff can add the first appointment to an unscheduled job, or change an existing appointment without duplicating it. Dates are only needed when scheduling; once an appointment exists, they must be provided for safe edits. Scheduled times and dispatch constraints are checked. Completed or cancelled work must be reopened according to the existing rules.

Assign technician sets, changes or removes a technician and checks appointment overlap, travel buffer, availability and hours. Job checklist can be reviewed and updated in the same workspace. Change job status uses existing completion-checklist and accounting safeguards; Cancel booking requires confirmation and retains financial history.

### Calendar

Selecting a linked job event opens the same job-management workspace. This means any edits made from the calendar appear under Jobs and Customers. Manual standalone calendar creation is reserved for Block service time. Legacy unlinked calendar entries retain an editor and need separate review.

### Customers

Customers > Manage / Options opens one compact summary with contact facts, all linked jobs/bookings and all visible invoices. A single Book another job action creates a repeat booking. Full profile is available for advanced contact/vehicle editing, but not required for everyday booking.

Customer options include job/booking history, invoice history with PDF links, new booking, editing the full profile, archive, and owner-restricted moving to Trash. Issued financial history must never be deleted by customer actions.

### Invoices & payments

From a job, Invoices & payments lists invoice numbers, status, totals and balances and links straight to PDF view/download. Authorized staff can create a manually reviewed invoice, prepare an email draft (PDF attached by staff), or record confirmed cash/e-transfer/card/cheque/other payments. Email drafts are NOT sent automatically. When separately configured, a compatible technician phone can open the Square POS app from the invoice; this is a handoff, not automatic payment verification. Square handoff is not proof of a completed transaction and must be verified before recording payment.

## Permission and safety requirements

- Leads remain leads until an explicit completed Book job transaction.
- No automatic external email, SMS, payment charge, or customer notification is triggered by a booking.
- Booking and dispatcher privileges are separate from basic read access. Staff assigned-only scope can read only assigned jobs; they cannot browse unrestricted other customers.
- Accounting and finance actions obey the existing permissions, immutable invoice snapshots and cash receipt checks.
- Records are stored in the existing SQLite customer database; no database reset or destructive migration is necessary.
- Business hours and booking buffers are validated on every appointment save.
- Notification diagnostics include private per-user push failure codes; reconnect renews subscriptions when VAPID keys rotate, but real-world Apple delivery still requires a deployed setup, HTTPS Home Screen installation, permission and a successful test.

## Manual acceptance tests before deploying

1. Submit an online lead. Confirm no customer is created. Book it with only name, phone and job type; verify one linked customer, one Confirmed job, no calendar appointment and lead status Booked. Then schedule it and verify exactly one calendar event.
2. Book a phone caller with an existing customer's phone/email. Verify one customer and a separate new job, without duplicate profiles.
3. Edit the booking from Jobs and then from Calendar; the same booking ID and date changes should be visible in both.
4. Assign and unassign technicians, and reject overlapping/blocked/unavailable slots without partial database writes.
5. Open the customer. Find their jobs, appointment history and invoices immediately; view and download an invoice PDF.
6. Create an invoice and enter a manually confirmed partial payment. Verify balances, preserved issued documents and restricted finance roles.
7. Check that unbooked leads do not appear as customer prospects in Customers and that Block service time doesn't create a fake customer.
8. Test owner, dispatcher and assigned-only staff access, plus archived/duplicate contacts, expired sessions and an empty optional vehicle form.
9. On iPhone, verify the Book job button saves with only three required fields, shows a success message, never silently jumps to the top, provides visible errors next to Save, and does not cause horizontal scrolling. Check the searchable year/make/model picker against the public form, optional unlisted vehicles, Back/close and unsaved-edit warning.
10. For phone push, verify the server flags without displaying secrets, installed iPhone Home Screen app, iOS permission, registered subscription and provider response status; provider acceptance alone is not proof the phone displayed it.
11. Before a release: full CI, dependency/security checks, reviewed database migration, encrypted off-server backup, production smoke test and live health check.

Do not merge this draft work or deploy it without explicit owner approval. Reconcile this branch with current main and current server deployment scripts first.
