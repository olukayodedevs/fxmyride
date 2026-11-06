# FxMyRide — iPhone quote push notifications

## What this release adds

- The owner dashboard has a **Phone alerts** tab.
- When a customer **completes** a quote/callback request, the app saves it first, then attempts to send a Web Push alert. Partially completed enquiries do not trigger a push.
- Tapping the alert opens that specific enquiry in the protected `/admin` dashboard. It deliberately omits the customer's name, phone number and full enquiry details from lock-screen text.
- The owner can enable, disable or test notifications from an iPhone. Only signed-in owner accounts can manage subscriptions.
- The signing key and subscriptions are stored in the existing persistent SQLite database. No third-party notification account, Apple Developer membership or VAPID environment variables are required.
- The system sends best-effort notifications. Delivery depends on Apple Push, iOS settings, network connectivity and Focus mode. It is not a guaranteed emergency notification service.

## Prerequisites

1. The new release must be safely deployed to **https://fxmyride.ca**. Code pushed to GitHub does not update production automatically.
2. iPhone running **iOS 16.4 or newer** with notifications enabled.
3. The **Home Screen web app**, not a normal Safari/Chrome tab. Open **https://fxmyride.ca/admin** in Safari, tap **Share → Add to Home Screen**, turn on **Open as Web App** if offered, tap **Add**, then launch the new icon.
4. Sign in as the **owner** inside the installed web app.

## Enable and test

1. In the Home Screen app, open **Phone alerts**.
2. Tap **Enable notifications on this iPhone**. Tap **Allow** when iOS asks.
3. Tap **Send test notification**. The dashboard will confirm that Apple accepted the test push; check your iPhone's Lock Screen / Notification Center for actual delivery.
4. Send a **real test quote** through the public website and confirm the phone alert appears. Do not assume it works until this end-to-end test succeeds.
5. To stop alerts on a device, open **Phone alerts → Disable on this iPhone**.

If alerts are absent, check iOS **Settings → Notifications → FxMyRide**, Focus, connectivity, whether the web app was opened from its Home Screen icon, and the server's outbound HTTPS access to `web.push.apple.com`. If the app was uninstalled/reinstalled, enable it again.

## Deployment / security

- Review and test this feature branch in the usual workflow before merging.
- Follow the repository's **existing manual release and rollback instructions**. Back up the live database and uploads; do **not** overwrite them with a local test database.
- The new tables `push_keys` and `push_subscriptions` are **additive**. The signing private key is stored in the persistent SQLite database and included in SQLite backups; treat backups as secret-bearing data.
- Restore the database consistently if restoring notifications; replacing `push_keys` invalidates existing subscriptions, requiring re-enrollment.
- Notifications use Apple Web Push endpoints only and require an authenticated owner session to enroll; staff cannot enroll devices through the admin API.
- No native iOS App Store app is required. This is a standards-based installed web app.
