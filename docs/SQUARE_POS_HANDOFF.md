# Square Point of Sale phone handoff (development branch only)

The **Collect with Square app** button appears when a staff member opens an invoice in **Customers → invoice**. The amount comes from the server-calculated outstanding CAD invoice balance, not a user-entered number. The button opens Square Point of Sale on that same iPhone or Android device.

## Requirements

1. A Square seller account activated for in-person payments in Canada, with Square Point of Sale installed and Tap to Pay configured on each supported phone.
2. A Square Developer application with Point of Sale API **Web Callback URL** registered exactly as `https://YOUR-HTTPS-STAGING-HOST/square-pos-return`.
3. Run FxMyRide on a separate **HTTPS development/staging host**. Local `http://192.168.x.x:3000` cannot serve as the Square-registered HTTPS callback. **Do not repoint production or deploy this branch to live.**
4. Put these values only in the staging environment (never commit secrets or .env):

```env
SITE_URL=https://YOUR-HTTPS-STAGING-HOST
SQUARE_POS_APP_ID=sq0idp-YOUR-SQUARE-APP-ID
SQUARE_POS_WEB_CALLBACK_URL=https://YOUR-HTTPS-STAGING-HOST/square-pos-return
SQUARE_POS_HANDOFF_ENABLED=true
```

Feature is **off by default**. The Square application ID is a public identifier, not a private access token. A Square Payments API token is **not** configured by this feature. The endpoint requires staff authentication, finance.view permission, invoice access and a valid outstanding CAD balance.

## Important payment safeguards

- Handoff and returning from the Square app **do not mark the invoice paid**.
- The callback is **not authenticated proof** of payment; no payment record is written from callback parameters. Staff must verify the transaction in the Square Dashboard before recording it manually in FxMyRide.
- Avoid retries until the prior attempt is resolved, to prevent double charges.
- Square Point of Sale API does **not** support Sandbox tests. First test the app handoff and cancellation on a real phone; Square documents cash testing before any real card test. A real card test requires explicit approval because it can charge money.
- Automated Square transaction reconciliation and secure provider credential management are **not yet built**. Do not enable live deployment until verified payment capture/reconciliation, duplicate protection, and refund handling are accepted.

Official guides:
- https://developer.squareup.com/docs/pos-api/build-mobile-web
- https://developer.squareup.com/docs/pos-api/web-technical-reference
- https://developer.squareup.com/docs/pos-api/what-it-does
