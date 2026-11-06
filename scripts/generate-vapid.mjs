// Run in your own trusted terminal; do not commit the generated private key.
import {createECDH} from 'node:crypto';
const pair=createECDH('prime256v1');
pair.generateKeys();
console.error('FxMyRide Web Push key pair generated. Keep the private key in the server-only .env and your secure password vault.');
console.error('Do not paste these values into chat, screenshots, GitHub or public logs. Keep this pair for all existing iPhone subscriptions.');
console.log('WEB_PUSH_VAPID_PUBLIC_KEY='+pair.getPublicKey().toString('base64url'));
console.log('WEB_PUSH_VAPID_PRIVATE_KEY='+pair.getPrivateKey().toString('base64url'));
console.log('WEB_PUSH_VAPID_SUBJECT=mailto:info@fxmyride.ca');
console.log('PUSH_ALERTS_ENABLED=false');
