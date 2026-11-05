import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {openDatabase} from '../src/db.mjs';
import {migrateGrowth, handleGrowthAPI, submitVerifiedReview, resolveBlogRedirect, recordArticleView, publicReviewResponses} from '../src/growth.mjs';

const owner = {id: 'owner', name: 'Owner', username: 'owner', is_owner: 1, permissions: '[]'};
const writer = {id: 'writer', name: 'Writer', username: 'writer', is_owner: 0, permissions: JSON.stringify(['posts.create', 'posts.editOwn', 'media.upload'])};
const moderator = {id: 'moderator', name: 'Moderator', username: 'moderator', is_owner: 0, permissions: JSON.stringify(['reviews.manage'])};
const imageReader = {id: 'image-reader', name: 'Blog image reader', username: 'image-reader', is_owner: 0, permissions: JSON.stringify(['posts.create'])};
const article = (extra = {}) => ({title: 'Seasonal tire service guide', slug: 'tire-service-guide', excerpt: 'How to prepare your vehicle for a mobile tire service.',
  body: '<h2>Before service</h2><p>Park your vehicle on a suitable level surface and have the correct wheels ready for your service.</p>',
  published: false, workflow: 'draft', publish_at: null, category: 'Tires', cover: '', seo_title: 'Seasonal tire guide', ...extra});

function fixture(fn) {
  const directory = mkdtempSync(join(tmpdir(), 'fx-growth-'));
  const db = openDatabase(directory);
  migrateGrowth(db);
  for (const user of [owner, writer, moderator, imageReader]) db.prepare('INSERT OR IGNORE INTO users(id,username,name,password_hash,permissions,is_owner,created_at) VALUES(?,?,?,?,?,?,?)')
    .run(user.id, user.username, user.name, 'test', user.permissions, user.is_owner, Date.now());
  const call = (user, route, method = 'GET', data = {}, query = {}) => handleGrowthAPI({db, user, route, method, data, query: new URLSearchParams(query), config: {url: 'https://fxmyride.ca'}});
  try { return fn({db, call}); } finally { db.close(); rmSync(directory, {recursive: true, force: true}); }
}

function completedJob(db, {status = 'completed'} = {}) {
  const customer = randomUUID(), job = randomUUID(), now = Date.now();
  db.prepare('INSERT INTO customers(id,name,email,phone,created_at,updated_at) VALUES(?,?,?,?,?,?)').run(customer, 'Customer', 'customer@example.test', '5195550123', now, now);
  db.prepare('INSERT INTO work_orders(id,customer_id,title,status,created_at,updated_at) VALUES(?,?,?,?,?,?)').run(job, customer, 'Tire service', status, now, now);
  return {customer, job};
}

test('growth migration is repeatable and preserves edited public articles and legacy reviews', () => fixture(({db}) => {
  const before = db.prepare('SELECT * FROM posts').all();
  const beforeReviews = db.prepare('SELECT * FROM reviews').all();
  migrateGrowth(db); migrateGrowth(db);
  assert.deepEqual(db.prepare('SELECT * FROM posts').all(), before);
  assert.deepEqual(db.prepare('SELECT * FROM reviews').all(), beforeReviews);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM migrations WHERE name='phase7-growth-v1'").get().n, 1);
}));

test('editorial autosave is private, sanitized and does not publish or mutate article versions', () => fixture(({db, call}) => {
  const post = call(writer, 'posts', 'POST', article());
  const saved = call(writer, 'blog-editorial', 'POST', {action: 'autosave', id: post.id, version: 1, draft_key: post.id,
    content: {title: 'Working title', body: '<p>Short unfinished draft</p><script>alert(1)</script><img src=x onerror="x">'}});
  assert.equal(saved.base_version, 1);
  const original = db.prepare('SELECT * FROM posts WHERE id=?').get(post.id);
  assert.equal(original.version, 1); assert.equal(original.published, 0); assert.equal(original.title, article().title);
  const detail = call(writer, 'blog-editorial', 'GET', {}, {id: post.id});
  assert.equal(detail.autosaves.length, 1);
  assert.doesNotMatch(detail.autosaves[0].content.body, /<script|onerror/);
  assert.throws(() => call(moderator, 'blog-editorial', 'GET', {}, {id: post.id}), {status: 403});
  assert.throws(() => call(writer, 'blog-editorial', 'POST', {action: 'autosave', id: post.id, version: 2, content: {body: 'Draft'}}), {status: 409});
  call(writer, 'blog-editorial', 'POST', {action: 'discard_autosave', draft_key: post.id});
  assert.equal(call(writer, 'blog-editorial', 'GET', {}, {id: post.id}).autosaves.length, 0);
}));

test('editorial approval and scheduled visibility require a publisher and preserve version conflicts', () => fixture(({db, call}) => {
  const post = call(writer, 'posts', 'POST', article());
  assert.throws(() => call(writer, 'posts', 'PATCH', article({id: post.id, version: 1, published: true})), {status: 403});
  assert.throws(() => call(writer, 'posts', 'PATCH', article({id: post.id, version: 1, workflow: 'published'})), {status: 403});
  const submitted = call(writer, 'blog-editorial', 'POST', {action: 'submit', id: post.id, version: 1});
  assert.equal(submitted.version, 2);
  const future = Date.now() + 86400000;
  assert.throws(() => call(writer, 'blog-editorial', 'POST', {action: 'approve', id: post.id, version: 2, publish_at: future}), {status: 403});
  const approved = call(owner, 'blog-editorial', 'POST', {action: 'approve', id: post.id, version: 2, publish_at: future});
  assert.equal(approved.version, 3);
  assert.equal(recordArticleView(db, article().slug, future - 1), false);
  assert.equal(recordArticleView(db, article().slug, future), true);
  assert.throws(() => call(owner, 'posts', 'PATCH', article({id: post.id, version: 2})), {status: 409});
  assert.throws(() => call(writer, 'posts', 'PATCH', article({id: post.id, version: 3})), {status: 403});
  assert.equal(call(owner, 'blog-editorial', 'GET').calendar.find(item => item.id === post.id).publish_at, future);
}));

test('slug changes preserve old links, prevent alias theft and rollback creates an unpublished revision', () => fixture(({db, call}) => {
  const first = call(owner, 'posts', 'POST', article({published: true, workflow: 'published', seo_description: 'A useful service guide.', canonical_url: 'https://fxmyride.ca/blog/tire-service-guide'}));
  call(owner, 'posts', 'PATCH', article({id: first.id, version: 1, slug: 'updated-tire-guide', published: true, workflow: 'published'}));
  assert.equal(resolveBlogRedirect(db, '/blog/tire-service-guide'), '/blog/updated-tire-guide');
  assert.throws(() => call(owner, 'posts', 'POST', article({slug: 'tire-service-guide'})), {status: 409});
  call(owner, 'posts', 'PATCH', article({id: first.id, version: 2, slug: 'latest-tire-guide', published: true, workflow: 'published'}));
  assert.equal(resolveBlogRedirect(db, '/blog/tire-service-guide'), '/blog/latest-tire-guide');
  assert.equal(resolveBlogRedirect(db, '/blog/updated-tire-guide'), '/blog/latest-tire-guide');
  const revisions = call(owner, 'revisions', 'GET', {}, {id: first.id});
  assert.equal(revisions.length, 2);
  const original = revisions.find(row => JSON.parse(row.snapshot).slug === 'tire-service-guide');
  const comparison = call(owner, 'blog-editorial', 'POST', {action: 'compare', id: first.id, version: 3, revision_id: original.id});
  assert.ok(comparison.changes.some(change => change.field === 'slug'));
  const restored = call(owner, 'blog-editorial', 'POST', {action: 'rollback', id: first.id, version: 3, revision_id: original.id});
  assert.equal(restored.version, 4);
  const post = db.prepare('SELECT * FROM posts WHERE id=?').get(first.id);
  assert.equal(post.slug, article().slug); assert.equal(post.published, 0); assert.equal(post.workflow, 'draft');
  assert.equal(resolveBlogRedirect(db, '/blog/latest-tire-guide'), null);
  assert.throws(() => call(owner, 'posts', 'POST', article({slug: 'invalid-canonical', canonical_url: 'javascript:alert(1)'})), {status: 400});
}));

test('post read and revision access never expose another author draft to a create-only writer', () => fixture(({call}) => {
  const post = call(owner, 'posts', 'POST', article());
  assert.equal(call(writer, 'posts').some(item => item.id === post.id), false);
  assert.throws(() => call(writer, 'revisions', 'GET', {}, {id: post.id}), {status: 403});
  assert.throws(() => call(writer, 'blog-editorial', 'GET', {}, {id: post.id}), {status: 403});
  assert.throws(() => call(writer, 'posts', 'PATCH', article({id: post.id, version: 1})), {status: 403});
}));

test('verified review tokens are hashed, single use and restricted to completed customer jobs', () => fixture(({db, call}) => {
  const active = completedJob(db, {status: 'scheduled'});
  assert.throws(() => call(owner, 'review-requests', 'POST', {work_order_id: active.job, consent: true}), {status: 400});
  const {job} = completedJob(db);
  assert.throws(() => call(moderator, 'review-requests', 'POST', {work_order_id: job, consent: true}), {status: 403});
  assert.throws(() => call(owner, 'review-requests', 'POST', {work_order_id: job}), {status: 400});
  const request = call(owner, 'review-requests', 'POST', {work_order_id: job, consent: true});
  assert.equal(request.delivery, 'not_sent');
  assert.equal(request.token.length, 64);
  assert.notEqual(db.prepare('SELECT token_hash FROM review_requests WHERE id=?').get(request.id).token_hash, request.token);
  assert.equal(call(owner, 'review-requests').requests[0].token_hash, undefined);
  assert.throws(() => submitVerifiedReview(db, request.token, {name: 'Customer', quote: 'Helpful service and clear communication.', rating: 1, consent: false}), {status: 400});
  const submitted = submitVerifiedReview(db, request.token, {name: 'Customer', quote: 'Helpful service and clear communication.', rating: 1, consent: true});
  assert.equal(submitted.moderation, 'pending');
  const review = call(owner, 'reviews').find(item => item.id === submitted.reference);
  assert.equal(review.verified, 1); assert.equal(review.rating, 1); assert.equal(review.published, 0);
  assert.throws(() => submitVerifiedReview(db, request.token, {name: 'Customer', quote: 'Helpful service and clear communication.', rating: 5, consent: true}), {status: 410});
  assert.throws(() => call(owner, 'review-requests', 'POST', {work_order_id: job, consent: true}), {status: 409});
}));

test('review token rotation, expiry and revocation reject old invitations without creating feedback', () => fixture(({db, call}) => {
  const {job} = completedJob(db);
  const first = call(owner, 'review-requests', 'POST', {work_order_id: job, consent: true});
  const second = call(owner, 'review-requests', 'POST', {work_order_id: job, consent: true, expires_days: 1});
  const feedback = {name: 'Customer', quote: 'The service was completed as arranged.', rating: 3, consent: true};
  assert.throws(() => submitVerifiedReview(db, first.token, feedback), {status: 410});
  assert.throws(() => submitVerifiedReview(db, second.token, feedback, {now: second.expires_at}), {status: 410});
  call(owner, 'review-requests', 'POST', {action: 'revoke', id: second.id});
  assert.throws(() => submitVerifiedReview(db, second.token, feedback), {status: 410});
  assert.equal(db.prepare('SELECT COUNT(*) n FROM review_metadata WHERE verified=1').get().n, 0);
}));

test('verified feedback cannot be rewritten or fabricated and moderation honors consent withdrawal', () => fixture(({db, call}) => {
  const {job} = completedJob(db);
  const request = call(owner, 'review-requests', 'POST', {work_order_id: job, consent: true});
  const submitted = submitVerifiedReview(db, request.token, {name: 'Customer', quote: 'The service was completed as arranged.', rating: 2, consent: true});
  const id = submitted.reference;
  assert.throws(() => call(owner, 'reviews', 'POST', {id, name: 'Customer', quote: 'Rewritten positive review by staff.', rating: 5, permission: true}), {status: 409});
  assert.throws(() => call(owner, 'reviews', 'POST', {name: 'Invented', quote: 'Feedback that must never become verified.', rating: 5, permission: true, verified: true}), {status: 400});
  call(owner, 'reviews', 'POST', {action: 'moderate', id, moderation: 'approved'});
  assert.equal(db.prepare('SELECT published FROM reviews WHERE id=?').get(id).published, 1);
  assert.throws(() => call(moderator, 'reviews', 'POST', {action: 'response', id, response: 'Thank you for your feedback.', published: true}), {status: 403});
  call(owner, 'reviews', 'POST', {action: 'response', id, response: 'Thank you for your feedback.', published: true});
  assert.deepEqual(publicReviewResponses(db).map(row => row.response), ['Thank you for your feedback.']);
  call(owner, 'reviews', 'POST', {action: 'withdraw', id});
  assert.equal(db.prepare('SELECT published FROM reviews WHERE id=?').get(id).published, 0);
  assert.deepEqual(publicReviewResponses(db), []);
  assert.throws(() => call(owner, 'reviews', 'POST', {action: 'moderate', id, moderation: 'approved'}), {status: 409});
  assert.ok(db.prepare('SELECT COUNT(*) n FROM review_moderation_events WHERE review_id=?').get(id).n >= 3);
}));

test('legacy manual reviews remain explicitly unverified and growth reports only aggregate views', () => fixture(({db, call}) => {
  const manual = call(owner, 'reviews', 'POST', {name: 'Customer', quote: 'Real feedback entered with customer permission.', rating: 4, published: true, permission: true});
  assert.equal(manual.verified, false);
  const post = call(owner, 'posts', 'POST', article({published: true, workflow: 'published'}));
  recordArticleView(db, article().slug); recordArticleView(db, article().slug);
  const report = call(owner, 'growth');
  assert.equal(report.articles.find(item => item.id === post.id).views, 2);
  assert.equal(report.reviews.verified, 0);
  assert.throws(() => call(writer, 'growth'), {status: 403});
  assert.equal(handleGrowthAPI({db, user: owner, route: 'unknown', method: 'GET'}), undefined);
}));


test('Blog editors can browse shared media without permission to edit or delete it', () => fixture(({call}) => {
  const gallery = call(imageReader, 'media-management', 'GET');
  assert.ok(Array.isArray(gallery));
  assert.throws(() => call(imageReader, 'media-management', 'POST', {action:'archive',id:randomUUID()}), /access|permission/i);
  assert.throws(() => call(moderator, 'media-management', 'GET'), /access|permission/i);
}));
