# FxMyRide final admin alerts — one-time setup and release checklist

**State:** Source code is implemented on the feature branch, but external delivery is **disabled** until the Owner configures and explicitly authorizes it. Do not place any provider tokens in this repository, screenshots, customer messages, or support logs. Do not deploy without Owner approval.

## What the code does
- New public callback/service requests, apartment event requests, and newly created CRM customer profiles create deduplicated notification-event metadata. Existing Resend callback email continues unless a complete new email-alert configuration is enabled.
- With production HTTPS and explicit enablement, a subscribed owner or other all-record staff member who can view leads can receive Web Push while the app/browser is closed, the phone is asleep, or the session cookie expires. Disabled staff accounts are excluded. The notification contains **no name, phone, vehicle, address, or other private customer data**. Tapping opens the admin sign-in/dashboard as needed.
- Optional owner-recipient Resend email contains customer name, phone, service, city and details. Optional owner SMS is a generic private-information-free alert. Each is independently opt-in.
- Staff invitations are manual/copy-link by default. An explicit email delivery selection can be used only after a verified provider, production HTTPS, and separate authorization flag exist.
- Notification-event statuses are \`accepted\`, \`failed\`, \`no_devices\` or \`not_configured\`. Accepted means **the provider accepted the request**, not that the user read it. There is no persistent retry queue yet; inspect failed statuses and provider dashboards for delivery issues.

## Push: iPhone and Android
1. Serve the private FxMyRide website on its real **HTTPS domain**; \`SITE_URL\` must be the correct HTTPS origin and \`NODE_ENV=production\`. A local \`http://192.168.x.x:3000\` address cannot register iPhone push.
2. Generate a new pair of VAPID keys in a trusted shell. On Windows/macOS/Linux with Node 24:
   \`\`\`sh
   node --input-type=module -e "import {createECDH} from 'node:crypto';const e=createECDH('prime256v1');e.generateKeys();console.log('WEB_PUSH_VAPID_PUBLIC_KEY='+e.getPublicKey().toString('base64url'));console.log('WEB_PUSH_VAPID_PRIVATE_KEY='+e.getPrivateKey().toString('base64url'))"
   \`\`\`
   Store the private key **only** as a secret on the server. Do not rotate keys without resubscribing devices.
3. Set \`WEB_PUSH_VAPID_PUBLIC_KEY\`, \`WEB_PUSH_VAPID_PRIVATE_KEY\`, and \`WEB_PUSH_VAPID_SUBJECT=mailto:your-verified-address@domain\` privately.
4. After reviewing all external-action integrations, the Owner may opt in with \`PUSH_ALERTS_ENABLED=true\` and \`EXTERNAL_ACTIONS_AUTHORIZED=true\`. **The second flag may also enable other production integrations**; review them before switching it on.
5. On an iPhone (iOS 16.4+), add the HTTPS admin website to the Home Screen and launch **from the Home Screen icon**; open **My account → Phone, email and SMS alerts → Enable push on this device** and accept the browser permission. On Android Chrome, add/install the HTTPS web app and enable notifications in the same place. Repeat on each device.
6. Sign out or leave the phone offline, submit a separate test request, and confirm a generic lock-screen alert arrives without showing customer details. Opening the alert will require reauthentication after an expired/revoked session. Push permissions and saved device subscriptions are independent of the web login cookie.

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
