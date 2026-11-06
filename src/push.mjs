// Native Web Push (RFC 8291 / 8188 / VAPID), deliberately without npm dependencies.
import {
  createPrivateKey, createPublicKey, diffieHellman, generateKeyPairSync,
  hkdfSync, randomBytes, sign, createCipheriv
} from 'node:crypto';

const b64 = bytes => Buffer.from(bytes).toString('base64url');
const bytes = value => Buffer.from(value, 'base64url');
const httpError = (message, status = 400) => Object.assign(new Error(message), { status });

export function vapidKeys(db) {
  const existing = db.prepare('SELECT public_key, private_key FROM push_keys WHERE id=1').get();
  if (existing) return existing;
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const { x, y, d } = privateKey.export({ format: 'jwk' });
  const publicKey = b64(Buffer.concat([Buffer.from([4]), bytes(x), bytes(y)]));
  db.prepare('INSERT OR IGNORE INTO push_keys (id,public_key,private_key) VALUES (1,?,?)').run(publicKey, d);
  return db.prepare('SELECT public_key, private_key FROM push_keys WHERE id=1').get();
}

function validateSubscription(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw httpError('Invalid push subscription.');
  const { endpoint, keys } = value;
  if (typeof endpoint !== 'string' || endpoint.length > 2048) throw httpError('Invalid push endpoint.');
  let url;
  try { url = new URL(endpoint); } catch { throw httpError('Invalid push endpoint.'); }
  // This feature is currently for iPhones only. Do not permit arbitrary URLs (SSRF).
  if (url.protocol !== 'https:' || url.hostname !== 'web.push.apple.com' || url.port || url.username || url.password || !url.pathname.startsWith('/')) {
    throw httpError('Only Apple iPhone push subscriptions are supported.');
  }
  if (!keys || typeof keys !== 'object' || typeof keys.p256dh !== 'string' || typeof keys.auth !== 'string'
    || keys.p256dh.length > 128 || keys.auth.length > 64) throw httpError('Invalid push keys.');
  const clientKey = bytes(keys.p256dh), authSecret = bytes(keys.auth);
  if (clientKey.length !== 65 || clientKey[0] !== 4 || authSecret.length !== 16) throw httpError('Invalid push keys.');
  try { createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: b64(clientKey.subarray(1, 33)), y: b64(clientKey.subarray(33)) }, format: 'jwk' }); }
  catch { throw httpError('Invalid push keys.'); }
  return { endpoint: url.href, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}

export function subscribe(db, ownerId, value) {
  const subscription = validateSubscription(value);
  db.prepare('INSERT INTO push_subscriptions (endpoint,user_id,subscription,created_at) VALUES (?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET user_id=excluded.user_id,subscription=excluded.subscription,created_at=excluded.created_at')
    .run(subscription.endpoint, ownerId, JSON.stringify(subscription), Date.now());
  // Keep a bounded number of owner devices and limit the effect of compromised sessions.
  db.prepare('DELETE FROM push_subscriptions WHERE endpoint IN (SELECT endpoint FROM push_subscriptions WHERE user_id=? ORDER BY created_at DESC LIMIT -1 OFFSET 8)').run(ownerId);
  return { ok: true };
}

export function unsubscribe(db, ownerId, endpoint) {
  if (typeof endpoint !== 'string' || endpoint.length > 2048) throw httpError('Invalid push endpoint.');
  db.prepare('DELETE FROM push_subscriptions WHERE user_id=? AND endpoint=?').run(ownerId, endpoint);
  return { ok: true };
}

export function subscriptionStatus(db, ownerId) {
  return { publicKey: vapidKeys(db).public_key,
    deviceCount: db.prepare('SELECT COUNT(*) AS n FROM push_subscriptions WHERE user_id=?').get(ownerId).n };
}

function encryptPayload(subscription, payload) {
  const receiverRaw = bytes(subscription.keys.p256dh), auth = bytes(subscription.keys.auth);
  const receiver = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: b64(receiverRaw.subarray(1,33)), y: b64(receiverRaw.subarray(33)) }, format: 'jwk' });
  const senderKeys = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const senderJwk = senderKeys.publicKey.export({ format: 'jwk' });
  const senderRaw = Buffer.concat([Buffer.from([4]), bytes(senderJwk.x), bytes(senderJwk.y)]);
  const shared = diffieHellman({ privateKey: senderKeys.privateKey, publicKey: receiver });
  const info = Buffer.concat([Buffer.from('WebPush: info\0'), receiverRaw, senderRaw]);
  const ikm = Buffer.from(hkdfSync('sha256', shared, auth, info, 32));
  const salt = randomBytes(16);
  const key = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const plaintext = Buffer.concat([Buffer.from(payload, 'utf8'), Buffer.from([2])]);
  if (plaintext.length > 3993) throw httpError('Push payload too large.');
  const cipher = createCipheriv('aes-128-gcm', key, nonce);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);
  const recordSize = Buffer.alloc(4); recordSize.writeUInt32BE(4096);
  return Buffer.concat([salt, recordSize, Buffer.from([senderRaw.length]), senderRaw, ciphertext]);
}

export function makePushRequest(db, subscription, data) {
  const sub = validateSubscription(subscription);
  const { public_key: publicKey, private_key: privateKey } = vapidKeys(db);
  const p = bytes(publicKey);
  const jwtHeader = b64(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const audience = new URL(sub.endpoint).origin;
  const claims = b64(JSON.stringify({ aud: audience, exp: Math.floor(Date.now() / 1000) + 3600, sub: 'mailto:info@fxmyride.ca' }));
  const unsigned = `${jwtHeader}.${claims}`;
  const key = createPrivateKey({ key: { kty: 'EC', crv: 'P-256', x: b64(p.subarray(1,33)), y: b64(p.subarray(33)), d: privateKey }, format: 'jwk' });
  const signature = b64(sign('sha256', Buffer.from(unsigned), { key, dsaEncoding: 'ieee-p1363' }));
  return { url: sub.endpoint, headers: {
    'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream',
    'Authorization': `vapid t=${unsigned}.${signature}, k=${publicKey}`, 'TTL': '60',
  }, body: encryptPayload(sub, JSON.stringify(data)) };
}

async function deliver(db, row, data) {
  let subscription;
  try { subscription = JSON.parse(row.subscription); }
  catch { return false; }
  try {
    const request = makePushRequest(db, subscription, data);
    const response = await fetch(request.url, { method: 'POST', headers: request.headers, body: request.body, signal: AbortSignal.timeout(8000) });
    if (response.status === 404 || response.status === 410) db.prepare('DELETE FROM push_subscriptions WHERE endpoint=?').run(row.endpoint);
    return response.ok;
  } catch { return false; }
}

export async function notifyNewLead(db, lead) {
  const rows = db.prepare("SELECT p.endpoint, p.subscription FROM push_subscriptions p JOIN users u ON p.user_id=u.id WHERE u.is_owner=1 AND u.active=1").all();
  if (!rows.length) return;
  const data = { title: 'New FxMyRide quote request', body: `${lead.service} request in ${lead.city || 'your service area'}. Tap to view.`, url: '/admin?lead=' + encodeURIComponent(lead.id), tag: 'fxmyride-' + lead.id };
  await Promise.allSettled(rows.map(row => deliver(db, row, data)));
}

export async function sendTestPush(db, ownerId, endpoint) {
  if (typeof endpoint !== 'string' || endpoint.length > 2048) throw httpError('Invalid push endpoint.');
  const row = db.prepare('SELECT endpoint, subscription FROM push_subscriptions WHERE user_id=? AND endpoint=?').get(ownerId, endpoint);
  if (!row) throw httpError('Enable notifications on this iPhone first.', 404);
  const ok = await deliver(db, row, { title: 'FxMyRide test notification', body: 'Your iPhone is connected for quote alerts.', url: '/admin', tag: 'fxmyride-test-' + Date.now() });
  if (!ok) throw httpError('Apple did not accept this test push. Try turning alerts off and on again.', 502);
  return { ok: true };
}
