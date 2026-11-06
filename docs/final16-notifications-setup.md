# FxMyRide final admin alerts — one-time setup and release checklist

**State:** The v2 branch contains the push implementation, but iPhone delivery requires private production VAPID configuration, enabling the push-only switch, reviewed deployment and device enrollment. Do not place any provider tokens in this repository, screenshots, customer messages, or support logs. Do not deploy without Owner approval.

## What the code does
- New public callback/service requests, apartment event requests, and newly created CRM customer profiles create deduplicated notification-event metadata. Existing Resend callback email continues unless a complete new email-alert configuration is enabled.
- With production HTTPS and explicit enablement, a subscribed owner or other all-record staff member who can view leads can receive Web Push while the app/browser is closed, the phone is asleep, or the session cookie expires. Disabled staff accounts are excluded. The notification contains **no name, phone, vehicle, address, or other private customer data**. Tapping opens the admin sign-in/dashboard as needed.
- Optional owner-recipient Resend email contains customer name, phone, service, city and details. Optional owner SMS is a generic private-information-free alert. Each is independently opt-in.
- Staff invitations are manual/copy-link by default. An explicit email delivery selection can be used only after a verified provider, production HTTPS, and separate authorization flag exist.
- Notification-event statuses are \`accepted\`, \`failed\`, \`no_devices\` or \`not_configured\`. Accepted means **the provider accepted the request**, not that the user read it. There is no persistent retry queue yet; inspect failed statuses and provider dashboards for delivery issues.

## iPhone Web Push (FxMyRide v2)

**Source of truth:** `feature/phase4-9-platform-completion`, not the earlier `feature/iphone-quote-push-alerts` branch. This feature already had service worker, VAPID encryption and event tracking; the current integration finishes iPhone setup, tests, and notification-to-request navigation without replacing v2.

### Private setup before using an iPhone

1. Review the v2 source, run all tests and use your existing backup / named-image release workflow. Nothing in GitHub auto-deploys to DigitalOcean. Do not copy a development database over production data.
2. Deploy the reviewed code to **https://fxmyride.ca** with `NODE_ENV=production` and `SITE_URL=https://fxmyride.ca`. Local `192.168.x.x:3000` is not a valid iPhone Web Push origin.
3. In a **private Windows PowerShell** in the checked-out v2 project, run `npm.cmd run vapid:generate`. This produces an EC P-256 public/private pair. Save those outputs **only** in your production server's private `/opt/fxmyride/.env` (and encrypted/off-server secret backups). Never paste the values into chat or commit them. Existing subscribed devices must be re-enrolled if you rotate the pair.
4. Set `WEB_PUSH_VAPID_PUBLIC_KEY`, `WEB_PUSH_VAPID_PRIVATE_KEY`, `WEB_PUSH_VAPID_SUBJECT=mailto:info@fxmyride.ca` and then opt in with `PUSH_ALERTS_ENABLED=true` in the production `.env`; recreate/restart **only the app** through your verified release procedure so it loads the new settings.
5. **Do not** set `EXTERNAL_ACTIONS_AUTHORIZED=true` merely for push alerts. Push has its **own** production-only switch; email, SMS and other integrations remain independently gated. Do not change any payment or messaging configuration just to enable iPhone alerts.

### Enrol and verify your iPhone

1. Use an iPhone running **iOS 16.4 or newer**. Open `https://fxmyride.ca/admin` in **Safari**, tap **Share → Add to Home Screen**, select **Open as Web App** if offered, and tap **Add**.
2. Open **FxMyRide Admin from the Home Screen icon**, not an ordinary Safari/Chrome tab. Sign in using your owner account. Open **My account → Phone, email and SMS alerts**.
3. Select **Enable push on this iPhone**, accept the iOS notification permission, then tap **Send test notification**. If you previously enrolled and reinstalled the app, use **Reconnect this iPhone**. The test sends no email/SMS and does not create any customer request.
4. A successful test API response means **Apple's push service accepted the request**. Confirm that a real notification actually appears on the iPhone Lock Screen / Notification Center.
5. Send a real test quote/callback request from another browser or device. Confirm a new notification arrives and tapping it opens the protected **Service requests** dashboard and the exact request. Test while the Home Screen app is closed and after a session expires.
6. If delivery is absent, check iPhone **Settings → Notifications → FxMyRide**, Focus/Do Not Disturb, internet connectivity, Home Screen installation, server HTTPS, server outbound access to `web.push.apple.com`, server flags and admin notification event statuses. `accepted` never guarantees display or delivery.
7. Use **Disable this device** on the admin account page to unsubscribe the iPhone.

The lock-screen text remains generic: no customer name, phone, email, vehicle or other private details are sent in the push payload. Notifications are best effort, and the phone's sound/vibration depends on iOS settings. Database backups include device subscriptions; keep the production database and its backups private.

## Email (Resend)
- Verify the email sending domain, the configured From address and recipient.
- Keep existing callback mail configuration and \`RESEND_API_KEY\`, \`EMAIL_FROM\`, and \`NOTIFICATION_EMAIL\` secure.
- Set \`EMAIL_ALERTS_ENABLED=true\` **only** after verifying those settings and approving automatic new-request/new-customer emails. The new flow logs provider acceptance/failure to notification-event metadata and uses deduplication.
- Set \`STAFF_INVITE_EMAIL_ENABLED=true\` separately if automatic invitation delivery is approved. Use only a public HTTPS invitation URL; otherwise use the manual Copy Link option. Staff invitation tokens are one-time sensitive secrets.
- Test a real request and a new CRM customer with a test phone number. Confirm the email includes correct name, phone, service and details and arrives in the actual inbox.

## Optional SMS (Twilio)
- Set \`SMS_ALERTS_ENABLED=true\`, \`TWILIO_ACCOUNT_SID\`, \`TWILIO_AUTH_TOKEN\`, \`TWILIO_FROM\`, and \`ALERT_SMS_TO\` only after confirming sender capability, Canadian SMS compliance, owner consent and paid-message costs.
- SMS sends a **generic** new-request/new-customer message and asks the recipient to sign in. It never includes a customer's phone number or private details in SMS.
- Test delivery, failures, cost limits, opt-out policy and rate limiting with a dedicated test recipient before widening access.

## Session security
The login session can still expire or be revoked; this is **intentional**. Never set administrator sessions to unlimited duration to receive push notifications. A subscribed enabled device can receive push even after login expiry. Sensitive customer data is shown **only after authentication**. Manually disabling push removes the saved device subscription; disabling the staff account stops sending alerts.

## Final acceptance and deployment
Run \`npm test\`, CI security checks and Docker build. Test actual iPhone Home Screen push and Android Chrome, both with and without valid sessions; browser permission denial; an expired push endpoint; new/duplicate requests; new/edited CRM customers; invitation manual vs verified email; unauthorised roles; and customer privacy on lock screens. Inspect provider dashboards and event history. Verify recurring technician availability across timezone/DST and booked-job conflicts, then perform one combined Owner iPhone + desktop walkthrough of all 36 admin tools.

**Do not merge/deploy, activate sending, change production secrets, or charge an SMS account without an explicit Owner decision.**
