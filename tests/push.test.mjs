import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {generateKeyPairSync,createPublicKey,verify,diffieHellman,hkdfSync,createDecipheriv,randomBytes} from 'node:crypto';
import {vapidKeys, subscribe, unsubscribe, subscriptionStatus, makePushRequest, notifyNewLead} from '../src/push.mjs';
const raw = jwk => Buffer.concat([Buffer.from([4]),Buffer.from(jwk.x,'base64url'),Buffer.from(jwk.y,'base64url')]);
const b64 = b => Buffer.from(b).toString('base64url');
const key = pub => ({kty:'EC',crv:'P-256',x:b64(pub.subarray(1,33)),y:b64(pub.subarray(33))});
function dbFixture() {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE push_keys (id INTEGER PRIMARY KEY,public_key TEXT,private_key TEXT);CREATE TABLE users(id TEXT PRIMARY KEY,is_owner INTEGER,active INTEGER);CREATE TABLE push_subscriptions(endpoint TEXT PRIMARY KEY,user_id TEXT,subscription TEXT,created_at INTEGER);');
  db.prepare('INSERT INTO users VALUES(?,?,?)').run('owner',1,1);return db;
}
test('encrypts notifications with RFC 8291 aes128gcm and signs VAPID',()=>{
  const db=dbFixture();
  try {
    const receiver=generateKeyPairSync('ec',{namedCurve:'prime256v1'});const publicRaw=raw(receiver.publicKey.export({format:'jwk'}));const auth=randomBytes(16);
    const sub={endpoint:'https://web.push.apple.com/example',keys:{p256dh:b64(publicRaw),auth:b64(auth)}};
    assert.deepEqual(subscribe(db,'owner',sub),{ok:true});
    assert.equal(subscriptionStatus(db,'owner').deviceCount,1);
    assert.equal(vapidKeys(db).public_key,subscriptionStatus(db,'owner').publicKey);
    assert.throws(()=>subscribe(db,'owner',{...sub,endpoint:'https://evil.example/'}),/Apple/);
    const payload={title:'Test',body:'A new request',url:'/admin'};
    const req=makePushRequest(db,sub,payload);assert.equal(req.headers['Content-Encoding'],'aes128gcm');
    const match=req.headers.Authorization.match(/^vapid t=([^.]*)\.([^.]*)\.([^,]*), k=(.*)$/);
    assert.ok(match);
    const publicVapid=Buffer.from(match[4],'base64url');
    assert.ok(verify('sha256',Buffer.from(match[1]+'.'+match[2]),{key:createPublicKey({key:key(publicVapid),format:'jwk'}),dsaEncoding:'ieee-p1363'},Buffer.from(match[3],'base64url')));
    const jwt=JSON.parse(Buffer.from(match[2],'base64url').toString());assert.equal(jwt.aud,'https://web.push.apple.com');
    const body=req.body;const salt=body.subarray(0,16),rs=body.readUInt32BE(16),idlen=body[20];assert.equal(rs,4096);assert.equal(idlen,65);
    const sender=body.subarray(21,86),ciphertext=body.subarray(86),shared=diffieHellman({privateKey:receiver.privateKey,publicKey:createPublicKey({key:key(sender),format:'jwk'})});
    const ikm=Buffer.from(hkdfSync('sha256',shared,auth,Buffer.concat([Buffer.from('WebPush: info\0'),publicRaw,sender]),32));
    const aes=Buffer.from(hkdfSync('sha256',ikm,salt,Buffer.from('Content-Encoding: aes128gcm\0'),16));const nonce=Buffer.from(hkdfSync('sha256',ikm,salt,Buffer.from('Content-Encoding: nonce\0'),12));
    const decipher=createDecipheriv('aes-128-gcm',aes,nonce);decipher.setAuthTag(ciphertext.subarray(-16));const plain=Buffer.concat([decipher.update(ciphertext.subarray(0,-16)),decipher.final()]);
    assert.equal(plain.at(-1),2);assert.deepEqual(JSON.parse(plain.subarray(0,-1).toString()),payload);
    unsubscribe(db,'owner',sub.endpoint);assert.equal(subscriptionStatus(db,'owner').deviceCount,0);
  } finally { db.close(); }
});
test('no subscribers does not send web requests', async()=>{const db=dbFixture();try {await notifyNewLead(db,{id:'abc',service:'Tire',city:'Kitchener'});} finally {db.close();}});
