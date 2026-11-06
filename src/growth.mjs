import {createHash, randomBytes, randomUUID} from 'node:crypto';
import {existsSync, lstatSync, mkdirSync, realpathSync, renameSync} from 'node:fs';
import path from 'node:path';
import {can, requirePermission} from './permissions.mjs';
import {cleanHTML, safeImage, publicPost} from './content.mjs';
import {validatePost} from './security.mjs';

const fail = (message, status = 400) => { throw Object.assign(Error(message), {status}); };
const hash = value => createHash('sha256').update(String(value)).digest('hex');
const text = (value, max = 300) => String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
const readJSON = (value, fallback = {}) => { try { return JSON.parse(value); } catch { return fallback; } };
const owns = (user, post) => !!post && (can(user, 'posts.editAll') || (post.author_id === user.id && can(user, 'posts.editOwn')));
const editorialAccess = user => ['posts.create', 'posts.editOwn', 'posts.editAll', 'posts.publish'].some(permission => can(user, permission));
const visible = (user, post) => can(user, 'posts.editAll') || can(user, 'posts.publish') || (post.author_id === user.id && editorialAccess(user));

function atomic(db, operation) {
  db.exec('SAVEPOINT growth_write');
  try { const result = operation(); db.exec('RELEASE growth_write'); return result; }
  catch (error) { db.exec('ROLLBACK TO growth_write; RELEASE growth_write'); throw error; }
}

export function migrateGrowth(db) {
  atomic(db, () => {
    const columns = db.prepare('PRAGMA table_info(posts)').all().map(column => column.name);
    if (!columns.includes('seo_description')) db.exec("ALTER TABLE posts ADD COLUMN seo_description TEXT NOT NULL DEFAULT ''");
    if (!columns.includes('canonical_url')) db.exec("ALTER TABLE posts ADD COLUMN canonical_url TEXT NOT NULL DEFAULT ''");
    db.exec(`
      CREATE TABLE IF NOT EXISTS blog_autosaves(
        id TEXT PRIMARY KEY, post_id TEXT REFERENCES posts(id), user_id TEXT NOT NULL REFERENCES users(id),
        draft_key TEXT NOT NULL, base_version INTEGER NOT NULL DEFAULT 0, content_json TEXT NOT NULL,
        saved_at INTEGER NOT NULL, UNIQUE(user_id,draft_key)
      );
      CREATE TABLE IF NOT EXISTS editorial_events(
        id TEXT PRIMARY KEY, post_id TEXT NOT NULL REFERENCES posts(id), user_id TEXT NOT NULL,
        action TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_editorial_post_date ON editorial_events(post_id,created_at);
      CREATE TABLE IF NOT EXISTS article_analytics(
        post_id TEXT NOT NULL REFERENCES posts(id), day TEXT NOT NULL,
        views INTEGER NOT NULL DEFAULT 0 CHECK(views>=0), PRIMARY KEY(post_id,day)
      );
      CREATE TABLE IF NOT EXISTS media_lifecycle(
        media_id TEXT PRIMARY KEY REFERENCES media(id), archived_at INTEGER, deleted_at INTEGER,
        changed_by TEXT NOT NULL DEFAULT '', updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS review_requests(
        id TEXT PRIMARY KEY, work_order_id TEXT NOT NULL REFERENCES work_orders(id),
        customer_id TEXT NOT NULL REFERENCES customers(id), token_hash TEXT NOT NULL UNIQUE,
        consent_recorded INTEGER NOT NULL DEFAULT 0, created_by TEXT NOT NULL,
        created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, revoked_at INTEGER,
        submitted_review_id TEXT REFERENCES reviews(id)
      );
      CREATE INDEX IF NOT EXISTS idx_review_request_job ON review_requests(work_order_id,created_at);
      CREATE TABLE IF NOT EXISTS review_metadata(
        review_id TEXT PRIMARY KEY REFERENCES reviews(id), work_order_id TEXT UNIQUE REFERENCES work_orders(id),
        customer_id TEXT REFERENCES customers(id), request_id TEXT UNIQUE REFERENCES review_requests(id),
        verified INTEGER NOT NULL DEFAULT 0 CHECK(verified IN (0,1)),
        consent INTEGER NOT NULL DEFAULT 0 CHECK(consent IN (0,1)), consent_at INTEGER,
        moderation TEXT NOT NULL DEFAULT 'pending' CHECK(moderation IN ('pending','approved','rejected','spam','withdrawn')),
        response TEXT NOT NULL DEFAULT '', response_published INTEGER NOT NULL DEFAULT 0,
        response_by TEXT NOT NULL DEFAULT '', response_at INTEGER,
        moderated_by TEXT NOT NULL DEFAULT '', moderated_at INTEGER, updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS review_moderation_events(
        id TEXT PRIMARY KEY, review_id TEXT NOT NULL REFERENCES reviews(id), user_id TEXT NOT NULL,
        action TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL
      );
    `);
    db.prepare('INSERT OR IGNORE INTO migrations(name) VALUES(?)').run('phase7-growth-v1');
  });
}

function emitAudit(db, user, audit, action, target = '') {
  if (audit) audit(action, target);
  else db.prepare('INSERT INTO audit(user_id,action,target,created_at) VALUES(?,?,?,?)').run(user.id, action, target, Date.now());
}

function getPost(db, id) {
  const post = db.prepare('SELECT * FROM posts WHERE id=?').get(String(id || ''));
  if (!post) fail('Article not found.', 404);
  return post;
}

function requirePostEditor(user, post, allowPublisher = false) {
  if (!owns(user, post) && !(allowPublisher && can(user, 'posts.publish'))) fail('You cannot edit this article.', 403);
  if (post.published && !can(user, 'posts.publish')) fail('A publisher must edit or unpublish a live article.', 403);
}

function assertVersion(post, version) {
  if (!Number.isInteger(version) || version !== post.version) fail('This article changed since you opened it. Reload before saving.', 409);
}

function snapshotPost(db, user, post, now) {
  db.prepare('INSERT INTO revisions(id,post_id,snapshot,user_id,created_at) VALUES(?,?,?,?,?)')
    .run(randomUUID(), post.id, JSON.stringify(post), user.id, now);
}

function canonicalURL(value, config) {
  if (!value) return '';
  if (typeof value !== 'string' || value.length > 500) fail('Enter a valid canonical article URL.');
  let url;
  try { url = new URL(value, config?.url || 'https://fxmyride.ca'); } catch { fail('Enter a valid canonical article URL.'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.hash || url.search) fail('Enter an HTTP or HTTPS canonical URL without credentials, query or fragment.');
  if (config?.production && url.protocol !== 'https:') fail('Use an HTTPS canonical URL.');
  return url.href;
}

function updateSlugRedirects(db, post, nextSlug, now) {
  if (!post || post.slug === nextSlug) return;
  const oldPath = '/blog/' + post.slug, nextPath = '/blog/' + nextSlug;
  // A historical URL belongs to its article. Never take another article's redirect.
  const nextRedirect = db.prepare('SELECT new_path FROM url_redirects WHERE old_path=?').get(nextPath);
  if (nextRedirect && nextRedirect.new_path !== oldPath) fail('That URL is reserved by an existing article redirect.', 409);
  db.prepare('DELETE FROM url_redirects WHERE old_path=?').run(nextPath);
  db.prepare('UPDATE url_redirects SET new_path=? WHERE new_path=? AND old_path LIKE ?').run(nextPath, oldPath, '/blog/%');
  db.prepare('INSERT INTO url_redirects(old_path,new_path,created_at) VALUES(?,?,?) ON CONFLICT(old_path) DO UPDATE SET new_path=excluded.new_path')
    .run(oldPath, nextPath, now);
}

function savePost(context, input, action = 'saved') {
  const {db, user, config, audit} = context;
  const old = input.id ? getPost(db, input.id) : null;
  if (old) { requirePostEditor(user, old, true); assertVersion(old, input.version); }
  else requirePermission(user, 'posts.create');
  if (input.published || input.workflow === 'published') requirePermission(user, 'posts.publish');
  let data;
  try { data = validatePost(input); } catch (error) { fail(error.message); }
  if (!['draft', 'review', 'published'].includes(data.workflow)) fail('Invalid workflow.');
  if (data.workflow === 'published' && !data.published) fail('A published workflow requires explicit publication.');
  if (data.publish_at !== null && (!Number.isSafeInteger(data.publish_at) || data.publish_at < 0 || data.publish_at > 8640000000000000)) fail('Invalid publish date.');
  if (db.prepare('SELECT id FROM posts WHERE slug=? AND id!=?').get(data.slug, old?.id || '')) fail('That URL is already used.', 409);
  const reserved = db.prepare('SELECT new_path FROM url_redirects WHERE old_path=?').get('/blog/' + data.slug);
  if (reserved && (!old || reserved.new_path !== '/blog/' + old.slug)) fail('That URL is reserved by an existing article redirect.', 409);
  const cover = safeImage(data.cover || '') ? data.cover : '';
  if (data.cover && !cover) fail('Choose an uploaded cover image.');
  if (cover && !text(data.cover_alt)) fail('Add descriptive alternative text for the cover image.');
  if (data.seo_description != null && (typeof data.seo_description !== 'string' || data.seo_description.length > 300)) fail('Keep the SEO description under 300 characters.');
  const body = cleanHTML(data.body);
  if (body.replace(/<[^>]*>/g, '').trim().length < 40) fail('Write at least 40 characters of article text.');
  const id = old?.id || randomUUID(), now = Date.now();
  const canonical = canonicalURL(data.canonical_url ?? old?.canonical_url ?? '', config);
  return atomic(db, () => {
    if (old) snapshotPost(db, user, old, now);
    updateSlugRedirects(db, old, data.slug, now);
    db.prepare(`INSERT INTO posts(id,slug,title,excerpt,body,published,created_at,updated_at,author_id,author_name,category,format,cover,cover_alt,seo_title,publish_at,workflow,version,seo_description,canonical_url)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET slug=excluded.slug,title=excluded.title,excerpt=excluded.excerpt,body=excluded.body,
        published=excluded.published,updated_at=excluded.updated_at,category=excluded.category,format='html',cover=excluded.cover,
        cover_alt=excluded.cover_alt,seo_title=excluded.seo_title,publish_at=excluded.publish_at,workflow=excluded.workflow,
        version=excluded.version,seo_description=excluded.seo_description,canonical_url=excluded.canonical_url`)
      .run(id, data.slug, data.title, data.excerpt, body, data.published ? 1 : 0, old?.created_at || now, now,
        old?.author_id || user.id, old?.author_name || user.name, text(data.category || 'Car Care', 80), 'html', cover,
        text(data.cover_alt), text(data.seo_title, 150), data.publish_at,
        data.published ? 'published' : data.workflow, (old?.version || 0) + 1,
        text(data.seo_description ?? old?.seo_description), canonical);
    db.prepare('INSERT INTO editorial_events(id,post_id,user_id,action,created_at) VALUES(?,?,?,?,?)').run(randomUUID(), id, user.id, action, now);
    emitAudit(db, user, audit, 'article.' + action, id);
    return {ok: true, id, version: (old?.version || 0) + 1};
  });
}

function postPayload(post) {
  return {...post, published: post.published === 1, publish_at: post.publish_at ?? null};
}

export function resolveBlogRedirect(db, requestedPath, now = Date.now()) {
  if (typeof requestedPath !== 'string' || !/^\/blog\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(requestedPath)) return null;
  const redirect = db.prepare('SELECT new_path FROM url_redirects WHERE old_path=?').get(requestedPath);
  if (!redirect || !/^\/blog\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(redirect.new_path) || redirect.new_path === requestedPath) return null;
  const target = db.prepare('SELECT * FROM posts WHERE slug=?').get(redirect.new_path.slice(6));
  // Draft destinations stay private; a redirect never makes a private article public.
  return target && publicPost(target, now) ? redirect.new_path : null;
}

export function recordArticleView(db, slug, now = Date.now()) {
  const post = db.prepare('SELECT * FROM posts WHERE slug=?').get(String(slug || ''));
  if (!post || !publicPost(post, now)) return false;
  const day = new Date(now).toISOString().slice(0, 10);
  db.prepare('INSERT INTO article_analytics(post_id,day,views) VALUES(?,?,1) ON CONFLICT(post_id,day) DO UPDATE SET views=views+1').run(post.id, day);
  return true;
}

function reviewRows(db, clause = '', values = []) {
  return db.prepare(`SELECT r.*,COALESCE(m.verified,0) verified,COALESCE(m.consent,0) consent,
    COALESCE(m.moderation,'legacy') moderation,COALESCE(m.response,'') response,
    COALESCE(m.response_published,0) response_published,m.work_order_id,m.customer_id,m.request_id
    FROM reviews r LEFT JOIN review_metadata m ON m.review_id=r.id ${clause} ORDER BY r.created_at DESC LIMIT 2000`).all(...values);
}

function addModeration(db, user, id, action, note = '') {
  db.prepare('INSERT INTO review_moderation_events(id,review_id,user_id,action,note,created_at) VALUES(?,?,?,?,?,?)')
    .run(randomUUID(), id, user.id, action, text(note, 500), Date.now());
}

function manageReview(context, data) {
  const {db, user, audit} = context;
  requirePermission(user, 'reviews.manage');
  const action = data.action || 'save';
  if (action === 'save') {
    if (data.permission !== true || typeof data.name !== 'string' || data.name.trim().length < 2 || data.name.length > 100 ||
      typeof data.quote !== 'string' || data.quote.trim().length < 10 || data.quote.length > 2000 ||
      !Number.isInteger(data.rating) || data.rating < 1 || data.rating > 5 ||
      (data.published !== undefined && typeof data.published !== 'boolean')) fail('Enter genuine feedback and confirm permission.');
    if (data.verified || data.work_order_id || data.request_id || data.customer_id) fail('Verification can only come from a completed-job review request.');
    const old = data.id ? db.prepare('SELECT * FROM reviews WHERE id=?').get(data.id) : null;
    if (data.id && !old) fail('Review not found.', 404);
    if (old?.is_demo) fail('Create a new real review; samples cannot be relabelled.');
    const meta = old ? db.prepare('SELECT * FROM review_metadata WHERE review_id=?').get(old.id) : null;
    if (meta?.verified) fail('Verified customer feedback cannot be rewritten. Use moderation or a business response.', 409);
    const id = old?.id || randomUUID(), now = Date.now();
    return atomic(db, () => {
      db.prepare(`INSERT INTO reviews(id,name,quote,rating,source,published,is_demo,created_at) VALUES(?,?,?,?,?,?,0,?)
        ON CONFLICT(id) DO UPDATE SET name=excluded.name,quote=excluded.quote,rating=excluded.rating,source=excluded.source,published=excluded.published`)
        .run(id, data.name.trim(), data.quote.trim(), data.rating, text(data.source, 150), data.published ? 1 : 0, now);
      db.prepare(`INSERT INTO review_metadata(review_id,verified,consent,consent_at,moderation,moderated_by,moderated_at,updated_at) VALUES(?,0,1,?,?,?,?,?)
        ON CONFLICT(review_id) DO UPDATE SET consent=1,consent_at=excluded.consent_at,moderation=excluded.moderation,
        moderated_by=excluded.moderated_by,moderated_at=excluded.moderated_at,updated_at=excluded.updated_at`)
        .run(id, now, data.published ? 'approved' : 'pending', user.id, now, now);
      addModeration(db, user, id, 'manual_feedback_recorded');
      emitAudit(db, user, audit, 'review.saved', id);
      return {ok: true, id, verified: false};
    });
  }
  const review = db.prepare('SELECT * FROM reviews WHERE id=? AND is_demo=0').get(String(data.id || ''));
  if (!review) fail('Review not found.', 404);
  const metadata = db.prepare('SELECT * FROM review_metadata WHERE review_id=?').get(review.id);
  if (action === 'moderate') {
    if (!['approved', 'rejected', 'spam', 'pending'].includes(data.moderation)) fail('Choose a valid review moderation state.');
    if (data.moderation === 'approved' && !metadata?.consent) fail('Publication requires recorded customer consent.', 409);
    if (metadata?.moderation === 'withdrawn' && data.moderation === 'approved') fail('Customer consent has been withdrawn.', 409);
    return atomic(db, () => {
      db.prepare('UPDATE reviews SET published=? WHERE id=?').run(data.moderation === 'approved' ? 1 : 0, review.id);
      db.prepare(`INSERT INTO review_metadata(review_id,moderation,moderated_by,moderated_at,updated_at) VALUES(?,?,?,?,?)
        ON CONFLICT(review_id) DO UPDATE SET moderation=excluded.moderation,moderated_by=excluded.moderated_by,moderated_at=excluded.moderated_at,updated_at=excluded.updated_at`)
        .run(review.id, data.moderation, user.id, Date.now(), Date.now());
      addModeration(db, user, review.id, data.moderation, data.note);
      emitAudit(db, user, audit, 'review.moderated', review.id);
      return {ok: true};
    });
  }
  if (action === 'response') {
    requirePermission(user, 'reviews.respond');
    if (typeof data.response !== 'string' || data.response.length > 2000 || typeof data.published !== 'boolean') fail('Enter a response of up to 2000 characters and its publication setting.');
    if (data.published && (!review.published || !metadata?.consent)) fail('Only a published, consented review can show a business response.', 409);
    return atomic(db, () => {
      db.prepare(`INSERT INTO review_metadata(review_id,response,response_published,response_by,response_at,updated_at) VALUES(?,?,?,?,?,?)
        ON CONFLICT(review_id) DO UPDATE SET response=excluded.response,response_published=excluded.response_published,response_by=excluded.response_by,response_at=excluded.response_at,updated_at=excluded.updated_at`)
        .run(review.id, text(data.response, 2000), data.published ? 1 : 0, user.id, Date.now(), Date.now());
      addModeration(db, user, review.id, 'response_saved');
      emitAudit(db, user, audit, 'review.response_saved', review.id);
      return {ok: true};
    });
  }
  if (action === 'withdraw') {
    return atomic(db, () => {
      db.prepare('UPDATE reviews SET published=0 WHERE id=?').run(review.id);
      db.prepare(`INSERT INTO review_metadata(review_id,consent,moderation,response_published,updated_at) VALUES(?,0,'withdrawn',0,?)
        ON CONFLICT(review_id) DO UPDATE SET consent=0,moderation='withdrawn',response_published=0,updated_at=excluded.updated_at`)
        .run(review.id, Date.now());
      addModeration(db, user, review.id, 'consent_withdrawn');
      emitAudit(db, user, audit, 'review.consent_withdrawn', review.id);
      return {ok: true};
    });
  }
  fail('Unknown review action.');
}

export function submitVerifiedReview(db, token, data, {now = Date.now(), networkHash = ''} = {}) {
  if (!/^[a-f0-9]{64}$/.test(String(token || ''))) fail('This review request is unavailable.', 404);
  if (data?.website) fail('Unable to submit this review.');
  const request = db.prepare('SELECT * FROM review_requests WHERE token_hash=?').get(hash(token));
  if (!request || request.revoked_at || request.expires_at <= now || request.submitted_review_id || !request.consent_recorded) fail('This review request is unavailable or has already been used.', 410);
  const job = db.prepare('SELECT * FROM work_orders WHERE id=? AND customer_id=?').get(request.work_order_id, request.customer_id);
  const customer = db.prepare('SELECT * FROM customers WHERE id=? AND deleted_at IS NULL AND archived_at IS NULL').get(request.customer_id);
  if (!job || job.status !== 'completed' || !customer) fail('This review request is unavailable.', 409);
  if (data?.consent !== true || typeof data.name !== 'string' || data.name.trim().length < 2 || data.name.length > 100 ||
    typeof data.quote !== 'string' || data.quote.trim().length < 10 || data.quote.length > 2000 ||
    !Number.isInteger(data.rating) || data.rating < 1 || data.rating > 5) fail('Enter your name, review and rating, and confirm permission to publish.');
  // Optional network identifiers must already be hashed by the HTTP layer; never store an IP.
  if (networkHash && !/^[a-f0-9]{64}$/.test(networkHash)) fail('Invalid request metadata.');
  return atomic(db, () => {
    if (db.prepare('SELECT review_id FROM review_metadata WHERE work_order_id=?').get(job.id)) fail('Feedback for this service has already been received.', 409);
    const id = randomUUID();
    db.prepare('INSERT INTO reviews(id,name,quote,rating,source,published,is_demo,created_at) VALUES(?,?,?,?,?,0,0,?)')
      .run(id, data.name.trim(), data.quote.trim(), data.rating, 'Verified service customer', now);
    db.prepare(`INSERT INTO review_metadata(review_id,work_order_id,customer_id,request_id,verified,consent,consent_at,moderation,updated_at)
      VALUES(?,?,?,?,1,1,?,'pending',?)`).run(id, job.id, customer.id, request.id, now, now);
    const consumed = db.prepare('UPDATE review_requests SET submitted_review_id=? WHERE id=? AND submitted_review_id IS NULL AND revoked_at IS NULL AND expires_at>?').run(id, request.id, now);
    if (!consumed.changes) fail('This review request is unavailable or has already been used.', 410);
    db.prepare('INSERT INTO audit(user_id,action,target,created_at) VALUES(?,?,?,?)').run('public', 'review.submitted', id, now);
    return {ok: true, reference: id, moderation: 'pending'};
  });
}

export function publicReviewResponses(db) {
  return db.prepare(`SELECT r.id,m.response FROM reviews r JOIN review_metadata m ON m.review_id=r.id
    WHERE r.published=1 AND r.is_demo=0 AND m.consent=1 AND m.response_published=1 AND m.response!=''`).all();
}

export function handleGrowthAPI(context) {
  const {db, user, route, method, data = {}, query = new URLSearchParams(), config, audit} = context;
  if (!['posts', 'revisions', 'blog-editorial', 'reviews', 'review-requests', 'growth', 'media-management'].includes(route)) return undefined;
  if (route === 'posts') {
    if (method === 'GET') {
      if (!editorialAccess(user)) fail('No blog access.', 403);
      return db.prepare('SELECT * FROM posts ORDER BY updated_at DESC').all().filter(post => visible(user, post));
    }
    if (!['POST', 'PATCH'].includes(method)) fail('Method not allowed.', 405);
    return savePost(context, data);
  }
  if (route === 'revisions') {
    if (method !== 'GET') fail('Method not allowed.', 405);
    const post = getPost(db, query.get('id'));
    if (!visible(user, post)) fail('No access to this article.', 403);
    return db.prepare('SELECT * FROM revisions WHERE post_id=? ORDER BY created_at DESC LIMIT 100').all(post.id);
  }
  if (route === 'blog-editorial') {
    if (!editorialAccess(user)) fail('No blog access.', 403);
    if (method === 'GET') {
      const draftKey = query.get('draft_key');
      if (draftKey !== null) {
        if (!/^[a-zA-Z0-9._-]{1,100}$/.test(draftKey)) fail('Use a valid draft key.');
        const saved = db.prepare('SELECT * FROM blog_autosaves WHERE user_id=? AND draft_key=?').get(user.id, draftKey);
        if (!saved) fail('Autosave not found.', 404);
        const post = saved.post_id ? getPost(db, saved.post_id) : null;
        if (post && !visible(user, post)) fail('No access to this article.', 403);
        return {draft_key: saved.draft_key, post_id: saved.post_id, base_version: saved.base_version, saved_at: saved.saved_at,
          current_version: post?.version || 0, content: readJSON(saved.content_json)};
      }
      const postId = query.get('id');
      if (postId) {
        const post = getPost(db, postId);
        if (!visible(user, post)) fail('No access to this article.', 403);
        return {post, autosaves: db.prepare('SELECT * FROM blog_autosaves WHERE post_id=? AND user_id=? ORDER BY saved_at DESC').all(postId, user.id).map(row => ({...row, content: readJSON(row.content_json)})),
          history: db.prepare('SELECT * FROM editorial_events WHERE post_id=? ORDER BY created_at DESC LIMIT 100').all(postId),
          analytics: db.prepare('SELECT day,views FROM article_analytics WHERE post_id=? ORDER BY day DESC LIMIT 366').all(postId)};
      }
      const posts = db.prepare('SELECT * FROM posts ORDER BY COALESCE(publish_at,updated_at) DESC LIMIT 3000').all().filter(post => visible(user, post));
      return {calendar: posts.map(post => ({id: post.id, title: post.title, slug: post.slug, workflow: post.workflow, published: !!post.published, publish_at: post.publish_at, updated_at: post.updated_at, version: post.version})),
        autosaves: db.prepare('SELECT id,post_id,draft_key,base_version,saved_at FROM blog_autosaves WHERE user_id=? ORDER BY saved_at DESC LIMIT 100').all(user.id),
        publishing_mode: 'time-gated public visibility; no outbound action'};
    }
    if (method !== 'POST') fail('Method not allowed.', 405);
    if (data.action === 'autosave') {
      const post = data.id ? getPost(db, data.id) : null;
      if (post && !owns(user, post) && !can(user, 'posts.publish')) fail('You cannot edit this article.', 403);
      if (!post) requirePermission(user, 'posts.create');
      if (post) assertVersion(post, data.version);
      const key = String(data.draft_key || post?.id || '');
      if (!/^[a-zA-Z0-9._-]{1,100}$/.test(key)) fail('Use a valid draft key.');
      const content = data.content;
      if (!content || typeof content !== 'object' || Array.isArray(content) || typeof content.body !== 'string' || content.body.length > 50000) fail('Check autosave content.');
      const clean = {title: text(content.title, 150), excerpt: text(content.excerpt), body: cleanHTML(content.body), slug: text(content.slug, 100), category: text(content.category, 80), seo_title: text(content.seo_title, 150), seo_description: text(content.seo_description)};
      const now = Date.now(), id = randomUUID();
      db.prepare(`INSERT INTO blog_autosaves(id,post_id,user_id,draft_key,base_version,content_json,saved_at) VALUES(?,?,?,?,?,?,?)
        ON CONFLICT(user_id,draft_key) DO UPDATE SET post_id=excluded.post_id,base_version=excluded.base_version,content_json=excluded.content_json,saved_at=excluded.saved_at`)
        .run(id, post?.id || null, user.id, key, post?.version || 0, JSON.stringify(clean), now);
      emitAudit(db, user, audit, 'article.autosaved', post?.id || id);
      return {ok: true, saved_at: now, base_version: post?.version || 0};
    }
    if (data.action === 'discard_autosave') {
      const result = db.prepare('DELETE FROM blog_autosaves WHERE user_id=? AND draft_key=?').run(user.id, String(data.draft_key || ''));
      emitAudit(db, user, audit, 'article.autosave_discarded'); return {ok: true, removed: result.changes};
    }
    const post = getPost(db, data.id);
    if (!visible(user, post)) fail('No access to this article.', 403);
    assertVersion(post, data.version);
    if (data.action === 'submit') {
      requirePostEditor(user, post);
      return savePost(context, {...postPayload(post), published: false, workflow: 'review'}, 'submitted');
    }
    if (data.action === 'approve' || data.action === 'unpublish') {
      requirePermission(user, 'posts.publish');
      if (data.action === 'approve' && !['review', 'published'].includes(post.workflow)) fail('Submit the article for editorial review before approval.', 409);
      return savePost(context, {...postPayload(post), published: data.action === 'approve', workflow: data.action === 'approve' ? 'published' : 'draft',
        publish_at: data.action === 'approve' ? (data.publish_at ?? null) : null}, data.action === 'approve' ? 'approved' : 'unpublished');
    }
    if (data.action === 'rollback') {
      requirePostEditor(user, post, true);
      const revision = db.prepare('SELECT snapshot FROM revisions WHERE id=? AND post_id=?').get(String(data.revision_id || ''), post.id);
      if (!revision) fail('Article revision not found.', 404);
      const snapshot = readJSON(revision.snapshot, null);
      if (!snapshot) fail('The stored revision is invalid.', 409);
      // Restoring content produces a new draft; it never silently publishes a historical version.
      return savePost(context, {...postPayload(snapshot), id: post.id, version: post.version, published: false, workflow: 'draft', publish_at: null}, 'rolled_back');
    }
    if (data.action === 'compare') {
      if (!visible(user, post)) fail('No access to this article.', 403);
      const revision = db.prepare('SELECT snapshot FROM revisions WHERE id=? AND post_id=?').get(String(data.revision_id || ''), post.id);
      if (!revision) fail('Article revision not found.', 404);
      const before = readJSON(revision.snapshot);
      return {id: post.id, changes: ['title', 'slug', 'body', 'excerpt', 'seo_title', 'seo_description', 'canonical_url', 'cover', 'cover_alt', 'workflow'].filter(key => before[key] !== post[key]).map(key => ({field: key, before: before[key] ?? '', after: post[key] ?? ''}))};
    }
    fail('Unknown editorial action.');
  }
  if (route === 'reviews') {
    requirePermission(user, 'reviews.manage');
    if (method === 'GET') return reviewRows(db);
    if (!['POST', 'PATCH'].includes(method)) fail('Method not allowed.', 405);
    return manageReview(context, data);
  }
  if (route === 'review-requests') {
    requirePermission(user, 'reviews.request');
    if (method === 'GET') return {requests: db.prepare(`SELECT r.id,r.work_order_id,r.customer_id,r.consent_recorded,r.created_by,r.created_at,r.expires_at,r.revoked_at,r.submitted_review_id,
      w.title work_order_title FROM review_requests r JOIN work_orders w ON w.id=r.work_order_id ORDER BY r.created_at DESC LIMIT 1000`).all(), delivery_mode: 'unsent links only'};
    if (method !== 'POST') fail('Method not allowed.', 405);
    if (data.action === 'revoke') {
      const result = db.prepare('UPDATE review_requests SET revoked_at=? WHERE id=? AND submitted_review_id IS NULL AND revoked_at IS NULL').run(Date.now(), String(data.id || ''));
      if (!result.changes) fail('Active review request not found.', 404);
      emitAudit(db, user, audit, 'review.request_revoked', data.id); return {ok: true};
    }
    if (data.action && data.action !== 'create') fail('Unknown review request action.');
    if (data.consent !== true) fail('Confirm permission to request a review.');
    const job = db.prepare('SELECT * FROM work_orders WHERE id=?').get(String(data.work_order_id || ''));
    if (!job || job.status !== 'completed' || !job.customer_id) fail('Choose a completed customer work order.');
    const customer = db.prepare('SELECT id FROM customers WHERE id=? AND deleted_at IS NULL AND archived_at IS NULL').get(job.customer_id);
    if (!customer) fail('The customer is unavailable.');
    if (db.prepare('SELECT review_id FROM review_metadata WHERE work_order_id=?').get(job.id)) fail('Feedback for this service has already been received.', 409);
    const days = data.expires_days ?? 30;
    if (!Number.isInteger(days) || days < 1 || days > 90) fail('Choose an expiry of 1 to 90 days.');
    return atomic(db, () => {
      const now = Date.now(), id = randomUUID(), token = randomBytes(32).toString('hex');
      db.prepare('UPDATE review_requests SET revoked_at=? WHERE work_order_id=? AND submitted_review_id IS NULL AND revoked_at IS NULL').run(now, job.id);
      db.prepare('INSERT INTO review_requests(id,work_order_id,customer_id,token_hash,consent_recorded,created_by,created_at,expires_at) VALUES(?,?,?,?,1,?,?,?)')
        .run(id, job.id, customer.id, hash(token), user.id, now, now + days * 86400000);
      emitAudit(db, user, audit, 'review.request_created', id);
      return {ok: true, id, token, path: '/review/' + token, url: (config?.url || '') + '/review/' + token, expires_at: now + days * 86400000, delivery: 'not_sent'};
    });
  }
  if (route === 'growth') {
    requirePermission(user, 'growth.view');
    if (method !== 'GET') fail('Method not allowed.', 405);
    return {articles: db.prepare(`SELECT p.id,p.title,p.slug,p.workflow,p.published,p.publish_at,COALESCE(SUM(a.views),0) views
      FROM posts p LEFT JOIN article_analytics a ON a.post_id=p.id GROUP BY p.id ORDER BY views DESC LIMIT 1000`).all(),
      reviews: db.prepare(`SELECT COUNT(*) total,SUM(CASE WHEN r.published=1 THEN 1 ELSE 0 END) published,
        SUM(CASE WHEN m.verified=1 THEN 1 ELSE 0 END) verified,AVG(r.rating) average_rating,
        SUM(CASE WHEN m.moderation='pending' THEN 1 ELSE 0 END) pending FROM reviews r LEFT JOIN review_metadata m ON m.review_id=r.id WHERE r.is_demo=0`).get(),
      requests: db.prepare(`SELECT COUNT(*) created,SUM(CASE WHEN submitted_review_id IS NOT NULL THEN 1 ELSE 0 END) submitted FROM review_requests`).get(),
      analytics_notice: 'Aggregate page views only; includes repeat visits and bots. No visitor identifiers stored.'};
  }
  if (route === 'media-management') {
    if (method === 'GET') {
      // Blog editors can browse existing uploads without being allowed to modify them.
      if (!['media.upload','posts.create','posts.editOwn','posts.editAll','posts.publish'].some(permission => can(user, permission))) fail('No access to image library.', 403);
      const media = db.prepare(`SELECT m.id,m.path,m.alt,m.filename,m.user_id,m.created_at,l.archived_at,l.deleted_at
        FROM media m LEFT JOIN media_lifecycle l ON l.media_id=m.id ORDER BY m.created_at DESC LIMIT 1000`).all();
      // Usage counts power the gallery's Used/Unused filter; references remain
      // protected server-side and are never removed without a second check.
      const countRefs = db.prepare(`SELECT
        (SELECT COUNT(*) FROM posts WHERE cover=?1 OR instr(body,?1)>0) +
        (SELECT COUNT(*) FROM revisions WHERE instr(snapshot,?1)>0) +
        (SELECT COUNT(*) FROM blog_autosaves WHERE instr(content_json,?1)>0) +
        (SELECT COUNT(*) FROM managed_pages WHERE instr(content_json,?1)>0) +
        (SELECT COUNT(*) FROM page_revisions WHERE instr(snapshot_json,?1)>0) AS n`);
      return media.map(item=>({...item,reference_count:countRefs.get(item.path)?.n||0}));
    }
    requirePermission(user, 'media.upload');
    if (method !== 'POST') fail('Method not allowed.', 405);
    const media = db.prepare('SELECT * FROM media WHERE id=?').get(String(data.id || ''));
    if (!media) fail('Image not found.', 404);
    if (media.user_id !== user.id && !can(user, 'posts.editAll')) fail('You cannot edit this image.', 403);
    if (data.action === 'update_alt') {
      if (typeof data.alt !== 'string' || !data.alt.trim() || data.alt.length > 300) fail('Describe the image for accessibility.');
      db.prepare('UPDATE media SET alt=? WHERE id=?').run(data.alt.trim(), media.id);
      emitAudit(db, user, audit, 'media.alt_updated', media.id); return {ok: true};
    }
    const references = () => {
      const checks = [
        ['posts', 'SELECT id FROM posts WHERE cover=? OR instr(body,?)>0', [media.path, media.path]],
        ['revisions', 'SELECT id FROM revisions WHERE instr(snapshot,?)>0', [media.path]],
        ['autosaves', 'SELECT id FROM blog_autosaves WHERE instr(content_json,?)>0', [media.path]],
        ['managed_pages', 'SELECT id FROM managed_pages WHERE instr(content_json,?)>0', [media.path]],
        ['page_revisions', 'SELECT id FROM page_revisions WHERE instr(snapshot_json,?)>0', [media.path]]
      ];
      return checks.flatMap(([kind, sql, values]) => db.prepare(sql).all(...values).map(row => ({kind, id: row.id})));
    };
    if (data.action === 'references') return {id: media.id, references: references()};
    if (data.action === 'archive' || data.action === 'restore') {
      db.prepare(`INSERT INTO media_lifecycle(media_id,archived_at,changed_by,updated_at) VALUES(?,?,?,?)
        ON CONFLICT(media_id) DO UPDATE SET archived_at=excluded.archived_at,changed_by=excluded.changed_by,updated_at=excluded.updated_at`)
        .run(media.id, data.action === 'archive' ? Date.now() : null, user.id, Date.now());
      emitAudit(db, user, audit, 'media.' + data.action, media.id); return {ok: true};
    }
    if (data.action === 'delete') {
      requirePermission(user, 'media.delete');
      if (data.confirm !== true) fail('Confirm removal of this unused image.');
      const lifecycle = db.prepare('SELECT * FROM media_lifecycle WHERE media_id=?').get(media.id);
      if (lifecycle?.deleted_at) return {ok: true, existing: true};
      if (!lifecycle?.archived_at) fail('Archive the image before removing it.', 409);
      const usedBy = references();
      if (usedBy.length) fail('This image is referenced by content, revisions or autosaves. Preserve it to keep those records restorable.', 409);
      if (!config?.dataDir || !safeImage(media.path)) fail('Image storage is unavailable.', 503);
      const uploads = path.resolve(config.dataDir, 'uploads'), file = path.resolve(config.dataDir, media.path.slice(1));
      if (path.dirname(file) !== uploads) fail('Invalid image storage path.', 409);
      let moved = false, destination = '';
      if (existsSync(file)) {
        if (!existsSync(uploads) || lstatSync(uploads).isSymbolicLink() || lstatSync(file).isSymbolicLink() || !lstatSync(file).isFile()) fail('Unsafe image storage path.', 409);
        const base = realpathSync(uploads);
        if (path.dirname(realpathSync(file)) !== base) fail('Unsafe image storage path.', 409);
        const quarantine = path.join(uploads, '.quarantine');
        if (existsSync(quarantine) && (lstatSync(quarantine).isSymbolicLink() || !lstatSync(quarantine).isDirectory())) fail('Unsafe image quarantine path.', 409);
        mkdirSync(quarantine, {recursive: true, mode: 0o700});
        destination = path.join(quarantine, media.id + '-' + Date.now());
        renameSync(file, destination); moved = true;
      }
      try {
        return atomic(db, () => {
          db.prepare('UPDATE media_lifecycle SET deleted_at=?,changed_by=?,updated_at=? WHERE media_id=?').run(Date.now(), user.id, Date.now(), media.id);
          emitAudit(db, user, audit, 'media.quarantined', media.id); return {ok: true, quarantined: true};
        });
      } catch (error) {
        if (moved) renameSync(destination, file);
        throw error;
      }
    }
    fail('Unknown media management action.');
  }
}
