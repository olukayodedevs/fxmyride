import {readFileSync} from 'node:fs';
import {config} from './config.mjs';
import {settings,defaultServices} from './settings.mjs';
import {esc,postHTML,publicPost} from './content.mjs';
import {contentPage} from './content-pages.mjs';

export {esc};
export const services=defaultServices;

const template=readFileSync(
  new URL('../content/home.html',import.meta.url),
  'utf8'
).replace(/ style="[^"]*"/g,'');

const formTemplate=readFileSync(
  new URL('../content/form.html',import.meta.url),
  'utf8'
);

export const publicPaths=[
  '/',
  '/booknow',
  '/booknow/tires',
  '/booknow/oil-change',
  '/booknow/battery',
  '/services',
  ...services.map(s=>'/services/'+s.slug),
  '/service-areas',
  ...['kitchener','waterloo','cambridge'].map(s=>'/service-areas/'+s),
  '/about',
  '/contact',
  '/faq',
  '/reviews',
  '/blog',
  '/privacy',
  '/terms',
  '/booking-cancellation',
  '/accessibility',
  '/sitemap'
];

const link=(url,label,cls='')=>
  `<a class="${cls}" href="${esc(url)}">${esc(label)}</a>`;

const dialNumber=s=>String(s.phone||'').replace(/[^+\d]/g,'');
const canCall=s=>Boolean(s.phoneLive && dialNumber(s).replace(/\D/g,'').length>=10);

const phone=s=>canCall(s)
  ? `<a data-call href="tel:${esc(s.phone.replace(/[^+\d]/g,''))}">${esc(s.phone)}</a>`
  : `<span>${esc(s.phone)} <small>Demo number</small></span>`;

const callButton=(s,label=s.phoneCta)=>canCall(s)
  ? link(
      'tel:'+s.phone.replace(/[^+\d]/g,''),
      label,
      'btn'
    ).replace('<a ', '<a data-call ')
  : link('mailto:'+s.email,label,'btn');

export function form(service=''){
  const html=formTemplate
    .replace(
      `<option value="${service}">${service==='Tire'?'Tire Service':service==='Battery'?'Battery Assistance':service}</option>`,
      `<option value="${service}" selected>${service==='Tire'?'Tire Service':service==='Battery'?'Battery Assistance':service}</option>`
    );

  return `
    <section class="request-panel" id="request" data-preset="${esc(service)}">
      <p class="eyebrow">Let’s get you moving</p>
      <h2>Request your callback.</h2>
      <p class="form-intro">A few details now. The right service next.</p>
      ${html}
    </section>
  `;
}

function shell(
  title,
  description,
  body,
  path,
  s={},
  admin=false,
  schema=null
){
  s={...settings(),...s};

  const structuredData=JSON.stringify(
    schema||{
      '@context':'https://schema.org',
      '@type':'AutomotiveBusiness',
      name:'FxMyRide',
      url:config.url,
      email:s.email,
      areaServed:['Kitchener','Waterloo','Cambridge']
    }
  ).replaceAll('<','\\u003c');

  return `<!doctype html>
<html lang="en-CA" data-theme="red">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${esc(title)} | FxMyRide</title>
  <meta name="description" content="${esc(description)}">
  <meta name="robots" content="${admin?'noindex,nofollow':'index,follow'}">
  <link rel="canonical" href="${esc(s.articleCanonical||config.url+path)}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${esc(config.url+path)}">
  <meta property="og:type" content="website">
  <link rel="icon" href="/favicon.svg">
  ${admin?'<link rel="manifest" href="/admin.webmanifest"><meta name="theme-color" content="#b72532"><meta name="apple-mobile-web-app-capable" content="yes">':''}
  <link rel="stylesheet" href="/style.css?v=20261105-tire-categories">
  <link rel="stylesheet" href="/premium.css${admin?'?v=records-lifecycle-20261030':''}">
  <link rel="stylesheet" href="/vehicle-search.css?v=20261105-shared">
  ${admin?'<link rel="stylesheet" href="/admin-login.css?v=20261106-feature1"><link rel="stylesheet" href="/customer-create-flow.css?v=20261107-feature1">':''}
  ${admin?'<link id="ops-styles" rel="stylesheet" href="/operations.css?v=20261106-batch1-complete"><link rel="stylesheet" href="/admin-batch2.css?v=20261106-batch2"><link rel="stylesheet" href="/admin-batch3.css?v=20261106-batch3-collapse"><link rel="stylesheet" href="/admin-notifications.css?v=20261107-bell-mobile-and-preferences"><link rel="stylesheet" href="/booking-workflow.css?v=20261107-unified-1">':''}
  <script src="/vehicle-picker.js?v=nhtsa-20261030" defer></script><script src="/vehicle-search.js?v=20261105-shared" defer></script><script src="/site.js?v=20261106-no-checkbox" defer></script>
  ${admin?'<link rel="stylesheet" href="/business-manager.css?v=20261106-mobile-workspace"><link rel="stylesheet" href="/business-controls-experience.css?v=20261105-event-pages"><script src="/business-manager.js?v=20261106-mobile-workspace" defer></script><script src="/business-controls-experience.js?v=20261106-batch3" defer></script><script src="/business-controls-widgets.js?v=20261106-batch2" defer></script><script src="/admin.js?v=20261107-customer-dialog" defer></script><script src="/customer-create-flow.js?v=20261107-feature1" defer></script><script src="/admin-batch1.js?v=20261106-batch1-complete" defer></script><script src="/admin-batch2.js?v=20261106-batch2" defer></script><script src="/admin-batch3.js?v=20261106-batch3" defer></script><script src="/admin-notifications.js?v=20261107-bell-mobile-and-preferences" defer></script><script src="/booking-workflow.js?v=20261107-unified-1" defer></script>':''}
  <script type="application/ld+json">${structuredData}</script>
</head>
<body>
  <a class="skip" href="#main">Skip to content</a>

  ${admin?'':`
    <div class="intro" id="intro" aria-hidden="true">
      <svg viewBox="0 0 100 100" fill="none">
        <circle cx="50" cy="50" r="38" stroke="currentColor" stroke-width="14"/>
        <circle cx="50" cy="50" r="23" stroke="white" stroke-width="3"/>
        <path
          d="M50 27v46M27 50h46M34 34l32 32M34 66l32-32"
          stroke="white"
          stroke-width="3"
        />
      </svg>
      <strong>fxmyride.</strong>
      <small>Auto care at your doorstep.</small>
    </div>
  `}
  ${admin?'':`<div class="topbar">
    <div class="wrap">
      <span>Roadside assistance</span>
      <div>
        ${phone(s)}
        ${link('/contact','Request help')}
      </div>
    </div>
  </div>

  <header class="wrap nav">
    <a class="brand" href="/" aria-label="FxMyRide home">
  <img src="/logo-black.svg" alt="FxMyRide" width="160" height="40">
</a>

  <button
    class="menu-btn"
    id="menu-toggle"
    type="button"
    aria-controls="main-navigation"
    aria-expanded="false"
    hidden
  >
    <svg viewBox="0 0 24 24" width="20" height="20"
         aria-hidden="true" focusable="false">
      <path d="M4 6h16M4 12h16M4 18h16"/>
    </svg>
    <span>Menu</span>
  </button>

  <nav class="links" id="main-navigation" aria-label="Main navigation">
    ${link('/services','Our services')}
    ${link('/service-areas','Service areas')}
    ${link('/blog','Blog')}
    ${link('/contact','Request a callback','btn dark')}
  </nav>
  </header>

  `}
  <main id="main">${body}</main>

  ${admin?'':`<footer class="site-footer">
    <div class="wrap">
      <div class="footer-intro">
        <div>
          <a class="brand" href="/" aria-label="FxMyRide home">
  <img src="/logo-white.svg" alt="FxMyRide" width="160" height="40">
</a>
          <p>Auto care at your doorstep.</p>
        </div>
        <p class="footer-description">
          Mobile oil changes, tire service, and battery help.
          Serving ${esc(s.areas)}.
        </p>
      </div>

      <div class="footer-columns">
        <div>
          <h3>Services</h3>
          ${s.services.map(x=>link('/services/'+x.slug,x.name)).join('')}
          ${link('/contact','Request a callback')}
        </div>

        <div>
          <h3>Explore</h3>
          ${[
            ['/about','About FxMyRide'],
            ['/blog','Blog'],
            ['/reviews','Customer reviews'],
            ['/faq','Frequently asked questions']
          ].map(x=>link(...x)).join('')}
        </div>

        <div>
          <h3>Service areas</h3>
          ${['Kitchener','Waterloo','Cambridge'].map(
            x=>link('/service-areas/'+x.toLowerCase(),x)
          ).join('')}
          ${link('/contact','Ask about a nearby area')}
        </div>

        <div class="footer-contact">
          <h3>Contact us</h3>
          ${link('mailto:'+s.email,s.email,'contact-main')}
          ${phone(s)}
          <p>${esc(s.hours)}</p>
        </div>
      </div>

      <div class="footer-legal">
        <span>© ${new Date().getFullYear()} FxMyRide</span>
        <nav>
          ${[
            ['/privacy','Privacy'],
            ['/terms','Service terms'],
            ['/booking-cancellation','Booking & cancellations'],
            ['/accessibility','Accessibility'],
            ['/sitemap','Sitemap'],
            ['/admin','Staff sign in']
          ].map(x=>link(...x)).join('')}
        </nav>
      </div>
    </div>
  </footer>
  `}
${admin?'':`
    <nav class="mobile-bar mobile-bottom-nav" aria-label="Mobile quick navigation">
      <a href="/" ${path==='/'?'aria-current="page"':''}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/></svg>
        <span>Home</span>
      </a>
      <a href="/services" ${path.startsWith('/services')?'aria-current="page"':''}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.7 6.3a5 5 0 0 0-6.4 6.4L3 18a2.1 2.1 0 0 0 3 3l5.3-5.3a5 5 0 0 0 6.4-6.4l-3.1 3.1-3-3z"/></svg>
        <span>Services</span>
      </a>
      <a href="/booknow" ${path==='/booknow'?'aria-current="page"':''}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-12 6 2 2 4-4"/></svg>
        <span>Book Now</span>
      </a>
      <a href="${canCall(s)?'tel:'+esc(dialNumber(s)):'mailto:'+esc(s.email)}" ${canCall(s)?'data-call':''}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.5 3a2 2 0 0 1-.6 1.8L7.1 10a16 16 0 0 0 6.9 6.9l1.5-1.9a2 2 0 0 1 1.8-.6l3 .5a2 2 0 0 1 1.7 2z"/></svg>
        <span>${canCall(s)?'Call Us':'Email Us'}</span>
      </a>
    </nav>
  `}
</body>
</html>`;
}

function expandedPackageItems(packages,index){
  const current=packages[index]?.items||[];
  const prior=index>0?expandedPackageItems(packages,index-1):[];
  const inherited=current.some(item=>/^everything in (essential|complete)/i.test(item));
  return inherited
    ? [...prior,...current.filter(item=>!/^everything in (essential|complete)/i.test(item))]
    : current;
}

function oilPackageComparison(s){
  const packages=s.packages.slice(0,3);
  const allItems=[...new Set(packages.flatMap((p,i)=>expandedPackageItems(packages,i)))];
  const head=packages.map((p,i)=>`
    <th scope="col">
      <strong>${esc(p.name)}</strong>
      ${i===1?'<span class="oil-popular-badge">Most Popular</span>':''}
      <span class="oil-compare-price">From ${Number(p.price).toFixed(2)} CAD</span>
    </th>`).join('');
  const rows=allItems.map(item=>`
    <tr><th scope="row">${esc(item)}</th>
    ${packages.map((p,i)=>{
      const included=expandedPackageItems(packages,i).includes(item);
      return `<td class="${included?'included':'excluded'}">
        <span class="oil-compare-mark" aria-label="${included?'Included':'Not included'}">${included?'✓':'×'}</span>
        <span class="oil-compare-mobile">${included?'Included':'Not included'}</span>
      </td>`;
    }).join('')}</tr>`).join('');
  const actions=packages.map(p=>`
    <td><a class="oil-compare-book" href="/booknow/oil-change?package=${encodeURIComponent(p.name)}">Choose ${esc(p.name.split(' ')[0])}</a></td>
  `).join('');
  return `
    <div class="oil-compare-scroll" tabindex="0" role="region" aria-label="Oil change package comparison table">
      <table class="oil-compare-table">
        <caption class="visually-hidden">Included services and starting prices for all three oil change packages</caption>
        <thead><tr><th scope="col">Included services</th>${head}</tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr><th scope="row">Request a package</th>${actions}</tr></tfoot>
      </table>
    </div>
    <div class="oil-compare-cards" aria-label="Oil change packages on mobile">
      ${packages.map((p,i)=>`
        <article class="oil-compare-card">
          <h3>${esc(p.name)}</h3>
          ${i===1?'<span class="oil-popular-badge">Most Popular</span>':''}
          <p class="oil-card-price">From ${Number(p.price).toFixed(2)} CAD</p>
          <ul>${allItems.map(item=>`<li><span class="${expandedPackageItems(packages,i).includes(item)?'included':'excluded'}" aria-hidden="true">${expandedPackageItems(packages,i).includes(item)?'✓':'×'}</span> ${esc(item)}</li>`).join('')}</ul>
          <a class="btn" href="/booknow/oil-change?package=${encodeURIComponent(p.name)}">Choose ${esc(p.name)}</a>
        </article>`).join('')}
    </div>
    <p class="small">A check means included in the listed package; a cross means not included. Prices are starting prices, not guaranteed quotes. Parts, compatibility, service scope and total cost are confirmed before booking.</p>
  `;
}

export function packageCards(s){
  return `
    <section class="section package-section" id="packages">
      <div class="wrap">
        <div class="heading">
          <div>
            <p class="eyebrow">Oil changes & maintenance</p>
            <h2>A little care goes a long way.</h2>
          </div>
          <p>
            Choose your starting point.
            We’ll confirm the right package for your vehicle.
          </p>
        </div>

        <div class="grid packages">
          ${s.packages.map((p,i)=>`
            <article class="card package ${i===1?'featured':''}">
              ${i===1?'<span class="badge">Most Popular</span>':''}
              <h3>${esc(p.name)}</h3>
              <p>${esc(p.intro)}</p>
              <div class="price" aria-label="Starting at ${Number(p.price).toFixed(2)} Canadian dollars">
                <small class="price-from">Starting at</small>
                <strong class="price-amount">${Number(p.price).toFixed(2)}</strong>
                <small class="price-currency">CAD</small>
              </div>
              <ul>
                ${expandedPackageItems(s.packages,i).map(t=>`<li>${esc(t)}</li>`).join('')}
              </ul>
              ${link(
                '/booknow/oil-change?package='+encodeURIComponent(p.name),
                s.oilCta,
                'btn'
              )}
            </article>
          `).join('')}
        </div>

        <p class="small">
          Starting prices for common 4-cylinder vehicles.
          Oil capacity, engine, parts and vehicle requirements may
          change your quote. We confirm the complete total,
          including applicable taxes, before you approve the work.
        </p>
      </div>
    </section>
  `;
}

const serviceCards=s=>`
  <section class="section wrap premium-services" id="services">
    <div class="heading">
      <div>
        <p class="eyebrow">Mobile service, made simple</p>
        <h2>Expert care. Your driveway.</h2>
      </div>
      <p>Choose what your vehicle needs. We’ll confirm the details and your quote before arranging service.</p>
    </div>
    <div class="grid services premium-service-grid">
      ${s.services.map((x,i)=>`
        <article class="card premium-service-card premium-service-card--${i%3}">
          <div class="premium-service-top">
            <span class="premium-service-index">0${i+1} / ${esc(x.tag)}</span>
            <span class="premium-service-symbol" aria-hidden="true">${i===0?'◉':i===1?'◎':'✳'}</span>
          </div>
          <div class="premium-service-content">
            <h3>${esc(x.name)}</h3>
            <p>${esc(x.intro)}</p>
          </div>
          ${link('/services/'+x.slug,'Explore '+x.name,'btn premium-service-link')}
        </article>
      `).join('')}
    </div>
  </section>
`;

const blogCards=posts=>`
  <section class="section wrap" id="journal">
    <div class="heading">
      <div>
        <p class="eyebrow">The car care journal</p>
        <h2>A little knowledge. A better ride.</h2>
      </div>
      ${link('/blog','Explore all articles')}
    </div>

    <div class="grid articles">
      ${posts.map(p=>`
        <article class="card">
          ${p.cover?`
            <img
              class="cover"
              src="${esc(p.cover)}"
              alt="${esc(p.cover_alt)}"
              loading="lazy"
            >
          `:''}
          <p class="eyebrow">${esc(p.category)}</p>
          <h3>${link('/blog/'+p.slug,p.title)}</h3>
          <p>${esc(p.excerpt)}</p>
          ${link('/blog/'+p.slug,'Read article')}
        </article>
      `).join('')}
    </div>
  </section>
`;

function reviews(db,s){
  const rows=db.prepare(
    `SELECT r.*,CASE WHEN m.consent=1 AND m.response_published=1 AND m.moderation='approved' THEN m.response ELSE '' END business_response
     FROM reviews r LEFT JOIN review_metadata m ON m.review_id=r.id
     WHERE r.published=1 AND (r.is_demo=0 OR ?=1) AND (r.is_demo=1 OR m.review_id IS NULL OR (m.consent=1 AND m.moderation='approved'))
     ORDER BY r.created_at DESC`
  ).all(config.demo?1:0);

  return `
    <section class="section wrap" id="reviews">
      <p class="eyebrow">Customer feedback</p>
      <h2>Good service starts with trust.</h2>

      ${rows.length?`
        <div class="grid reviews">
          ${rows.map(r=>`
            <article class="card">
              ${r.is_demo?`
                <strong>Sample review — demonstration only</strong>
              `:''}
              <p>${r.rating}/5</p>
              <blockquote>${esc(r.quote)}</blockquote>
              <h3>${esc(r.name)}</h3>
              <p class="small">${esc(r.source)}</p>
              ${r.business_response?`<div class="review-business-response"><strong>Response from FxMyRide</strong><p>${esc(r.business_response)}</p></div>`:''}
            </article>
          `).join('')}
        </div>
      `:`
        <p>
          Our customer review collection is just getting started.
          After your service, we’d welcome your feedback.
        </p>
      `}

      ${s.googleReviews
        ? link(s.googleReviews,'Read or leave a Google review','btn outline')
        : ''}
    </section>
  `;
}

// Expanded public-page content.
// Forms and admin APIs retain their existing contracts.

const detailCards=items=>`
  <div class="detail-grid">
    ${items.map(([tag,title,text])=>`
      <article class="detail-card">
        <p class="eyebrow">${esc(tag)}</p>
        <h3>${esc(title)}</h3>
        <p>${esc(text)}</p>
      </article>
    `).join('')}
  </div>
`;

const detailFAQ=items=>`
  <div class="detail-faq">
    ${items.map(([q,a])=>`
      <details>
        <summary>${esc(q)}</summary>
        <p>${esc(a)}</p>
      </details>
    `).join('')}
  </div>
`;

const detailSection=(tag,title,content)=>`
  <section class="section wrap detail-section">
    <p class="eyebrow">${esc(tag)}</p>
    <h2>${esc(title)}</h2>
    ${content}
  </section>
`;

const detailList=items=>`
  <ul class="detail-list">
    ${items.map(x=>`<li>${esc(x)}</li>`).join('')}
  </ul>
`;

const nextStep=(
  title='Let’s plan your next service.',
  url='#request'
)=>`
  <section class="section wrap">
    <div class="detail-banner">
      <div>
        <p class="eyebrow">Auto care at your doorstep</p>
        <h2>${esc(title)}</h2>
        <p>
          Tell us about your vehicle and location.
          We’ll confirm the work, complete quote and
          a suitable time with you.
        </p>
      </div>
      ${link(url,'Request a callback','btn')}
    </div>
  </section>
`;

const visitSteps=()=>detailSection(
  'From request to service',
  'A straightforward way to arrange your visit.',
  detailCards([
    [
      '01 / Tell us',
      'Start with your vehicle',
      'Choose your service and leave your name, phone number and city. Share the details you know; technical fields are optional.'
    ],
    [
      '02 / Confirm',
      'Agree the details by phone',
      'We discuss the vehicle, parking access, parts or equipment requirements, price and availability before agreeing a booking.'
    ],
    [
      '03 / Get ready',
      'Make space for your service',
      'Have your vehicle accessible at the agreed location and any customer-supplied items ready. We confirm the job before work begins.'
    ]
  ])
);

function serviceDetail(x,s){
  if(x.name==='Tire'){
    return detailSection(
      'Mobile tire service',
      'On rims, off rims, or ready for balancing.',
      `
        <p class="detail-intro">
          Seasonal changes do not always involve the same work.
          FxMyRide offers on-rim swaps, tire mounting and wheel
          balancing at suitable locations across Kitchener,
          Waterloo and Cambridge.
        </p>
      <nav class="service-quick-choices" aria-label="Choose a tire service"><a href="/booknow/tires?request=Seasonal%20on-rim%20swap"><strong>Already on rims</strong><span>Seasonal wheel swap →</span></a><a href="/booknow/tires?request=Tire%20mounting%20and%20balancing"><strong>Loose tires</strong><span>Mounting and balancing →</span></a><a href="/booknow/tires?request=Wheel%20balancing"><strong>Wheel balancing</strong><span>Request balancing →</span></a></nav>`+detailCards([
        [
          'Already on rims',
          'Seasonal wheel swaps',
          'Have a second set of tires already fitted to wheels? We swap the wheel sets for the season. Tell us which set is going on and whether you have a locking wheel nut key.'
        ],
        [
          'Not on rims',
          'Tire mounting',
          'When your tires need to be fitted to rims, request mounting. Share the tire size, wheel details and vehicle so we can confirm compatibility and equipment requirements.'
        ],
        [
          'Finishing the setup',
          'Wheel balancing',
          'Request balancing on its own or with mounting. If you are enquiring because of a vibration, describe when it happens so we can discuss the next step; balancing is not a diagnosis of every vibration.'
        ]
      ])
    )+detailSection(
      'Choose the right request',
      'Which tire service do you need?',
      `
        <div class="detail-table">
          <table>
            <thead>
              <tr>
                <th>Your setup</th>
                <th>Ask about</th>
                <th>Useful details</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Two complete wheel-and-tire sets</td>
                <td>Seasonal on-rim swap</td>
                <td>Vehicle, season and locking wheel nut key</td>
              </tr>
              <tr>
                <td>Loose tires to fit onto rims</td>
                <td>Mounting and balancing</td>
                <td>Tire size, wheel size and tires already purchased</td>
              </tr>
              <tr>
                <td>Wheels that need balancing</td>
                <td>Wheel balancing</td>
                <td>Vehicle and the reason for your request</td>
              </tr>
              <tr>
                <td>Unsure about your setup</td>
                <td>Help choosing the service</td>
                <td>Describe what you have in the notes field</td>
              </tr>
            </tbody>
          </table>
        </div>
      `
    )+detailSection(
      'Prepare for your visit',
      'A few details make the job easier.',
      `
        <div class="detail-split">
          <article class="detail-card">
            <h3>Have ready</h3>
            ${detailList([
              'Your vehicle year, make and model.',
              'Tire size if you know it; otherwise leave it for the callback.',
              'Your tire set and any locking wheel nut key.',
              'Whether the tires are mounted on rims, plus any access restrictions.'
            ])}
          </article>

          <article class="detail-card">
            <h3>Tell us about the location</h3>
            <p>
              A level, accessible parking area with room around the
              vehicle helps us assess the job. Tell us about slopes,
              shared parking, garage clearance and property rules
              when requesting service.
            </p>
            <p>
              We confirm the working area before agreeing the visit.
              Weather and access may affect arrangements.
            </p>
          </article>
        </div>
      `
    )+detailSection(
      'Your tire quote',
      'The price follows the work you need.',
      `
        <p class="detail-intro">
          An on-rim swap, mounting job and balancing request have
          different requirements. Tire and wheel size, vehicle setup,
          the number of wheels and the location help determine your
          quote. There is no fixed tire price on this website.
        </p>
        <p>
          Let us know if you need help sourcing tires rather than
          already having them. Parts supply and any additional work
          must be confirmed separately. We agree the full total,
          including applicable taxes, before you approve the service.
        </p>
      `
    )+visitSteps()+detailSection(
      'Tire questions',
      'Before you request tire service.',
      detailFAQ([
        [
          'Do you mount and balance tires?',
          'Yes. FxMyRide offers seasonal on-rim swaps, tire mounting and wheel balancing. We confirm the vehicle, tire and wheel setup and suitable working conditions before booking.'
        ],
        [
          'What if I do not know my tire size?',
          'Leave that field blank or choose not sure. Tell us the vehicle details you know and we will discuss the remaining information by phone.'
        ],
        [
          'Do I need to buy tires first?',
          'Tell us whether you already have the tires or need help arranging them. Tire supply, fitment and parts costs are confirmed during the callback; they are not automatically included in a request.'
        ],
        [
          'Can you work in my condo or workplace parking lot?',
          'Tell us about access, property permission, parking rules and space. We confirm whether the location is suitable before arranging service.'
        ],
        [
          'Can I request help with a flat tire?',
          'Yes, describe the concern and location. We will discuss what assistance is possible. A form submission does not dispatch a technician or guarantee a repair.'
        ],
        [
          'Can I book a date through the form?',
          'Include your preferred day in the notes. The appointment becomes confirmed only after we agree the details with you.'
        ]
      ])
    )+nextStep('Ready for your next tire change?');
  }

  if(x.name==='Oil Change'){
    return detailSection(
      'Compare oil change packages',
      'Find the right level of care for your vehicle.',
      `<p class="detail-intro">Compare starting prices and included services, then request the package that fits your maintenance needs. We confirm compatibility and the full quote before booking.</p>`+
      oilPackageComparison(s)
    )+detailSection(
      'What goes into an oil change',
      'More than just draining old oil.',
      `
        <p class="detail-intro">Your engine needs the correct oil grade, the right quantity and a compatible filter. We use your vehicle details to confirm the appropriate service before the appointment.</p>
      `+detailCards([
        [
          'Engine oil',
          'The right specification',
          'Oil viscosity and manufacturer requirements vary by engine. We confirm the correct specification and quantity rather than assuming one oil suits every vehicle.'
        ],
        [
          'Oil filter',
          'A compatible replacement',
          'The oil filter is replaced as part of the Essential package. Filter design and access vary by vehicle, so we check the correct part in advance.'
        ],
        [
          'Routine checks',
          'Useful observations',
          'Essential includes a fluid-level inspection and basic visual inspection. A tire-pressure check is included only with Major Maintenance. We can flag observations for discussion, but these checks are not a full mechanical inspection.'
        ]
      ])
    )+detailSection(
      'When to plan your next service',
      'Follow your vehicle, not a one-size-fits-all schedule.',
      `
        <div class="detail-split">
          <article class="detail-card">
            <h3>Check your maintenance schedule</h3>
            <p>Your owner's manual or vehicle maintenance reminder is the best starting point for oil-change timing. The interval depends on the engine, approved oil and driving conditions.</p>
            <p>Frequent short trips, stop-and-go driving and other severe-use conditions can change the recommended schedule. Share your mileage and any dashboard reminder when requesting service.</p>
          </article>
          <article class="detail-card">
            <h3>Signs worth mentioning</h3>
            ${detailList([
              'An oil-change or maintenance reminder on the dashboard.',
              'You are unsure when the oil or filter was last changed.',
              'You recently purchased a used vehicle with limited service records.',
              'You have noticed a leak, unusual noise or warning light; these may need diagnosis rather than a routine oil change.'
            ])}
          </article>
        </div>
      `
    )+detailSection(
      'Compare your options',
      'Choose the work your vehicle actually needs.',
      `
        <p class="detail-intro">Not every filter or spark plug needs replacement at every oil change. Use these packages as a starting point and tell us about recent maintenance so we can avoid quoting unnecessary work.</p>
        `+detailCards([
          [
            'Essential',
            'For routine oil maintenance',
            'Choose this when your main goal is fresh engine oil and an oil filter, along with the included basic checks.'
          ],
          [
            'Complete',
            'When filters are due',
            'Ask about this option if your engine air filter and cabin air filter are due according to the maintenance schedule or their condition.'
          ],
          [
            'Major',
            'When spark plugs are due',
            'This option adds spark plug service. We confirm the manufacturer interval, engine type and parts before recommending it.'
          ]
        ])+`
        <p class="detail-intro"><a class="btn" href="/booknow/oil-change">Request my oil change</a></p>
      `
    )+detailSection(
      'How mobile service works',
      'Three steps, no shop waiting room.',
      `
        `+detailCards([
          ['1. Tell us about your car','Send a service request','Choose your preferred package and share your vehicle and location details.'],
          ['2. Confirm the details','Agree on a quote and time','We confirm vehicle compatibility, service scope, price and a suitable appointment window.'],
          ['3. We come to you','Service at an approved location','Have the vehicle accessible at the agreed location. The technician performs the confirmed work.']
        ])+`
      `
    )+detailSection(
      'Understand your quote',
      'Why the starting price can vary.',
      `
        <div class="detail-split">
          <article class="detail-card">
            <h3>Your vehicle matters</h3>
            <p>
              Starting prices are based on common four-cylinder
              vehicles. Engine size, oil capacity, required oil
              specification, filter type and parts access may
              affect the total.
            </p>
            <p>
              The packages above use your current business prices.
              We confirm the complete total, including applicable
              taxes, before work is approved.
            </p>
          </article>

          <article class="detail-card">
            <h3>What to tell us</h3>
            ${detailList([
              'Year, make and model of your vehicle.',
              'Engine size and mileage, if known.',
              'Your chosen package or a request for help choosing.',
              'Any maintenance history, preferred day and parking access details.'
            ])}
          </article>
        </div>
      `
    )+visitSteps()+detailSection(
      'Oil change questions',
      'Know what your visit includes.',
      detailFAQ([
        [
          'Do the packages include oil and filters?',
          'Essential includes full synthetic engine oil and oil filter replacement. Complete adds engine air and cabin air filters, and Major adds spark plugs. The compatible parts and final quote are confirmed for your vehicle.'
        ],
        [
          'Which package should I choose?',
          'Essential covers the listed oil-change services. Complete and Major add the listed maintenance items. Choose based on what your vehicle needs, or select help me choose and discuss its service history with us.'
        ],
        [
          'Does every vehicle cost the starting price?',
          'No. Starting prices are for common four-cylinder vehicles. Oil quantity, specifications, parts and vehicle requirements can change the quote.'
        ],
        [
          'Can you service my hybrid?',
          'Include the year, make and model. We confirm compatibility and the appropriate oil and parts before agreeing the job.'
        ],
        [
          'Do I need to know the engine size?',
          'No. Enter it if you know it; otherwise leave it for the callback.'
        ],
        [
          'Are extra repairs included?',
          'Only the agreed package and explicitly confirmed additional work are included. A basic visual inspection is not a comprehensive vehicle diagnosis.'
        ]
      ])
    )+nextStep('Choose your package. We’ll confirm the rest.');
  }

  return detailSection(
    'Battery assistance',
    'Tell us what happens when you try to start.',
    `
      <p class="detail-intro">
        A vehicle that will not start can interrupt the whole day.
        Tell us what you are noticing and where the vehicle is
        parked so we can discuss the appropriate assistance
        and availability.
      </p>
    `+detailCards([
      [
        'Start assistance',
        'Battery boost requests',
        'Request a boost and share the vehicle and location. We confirm whether the vehicle and situation are suitable before arranging assistance.'
      ],
      [
        'Parts enquiry',
        'Battery replacement',
        'If you are enquiring about replacement, tell us your vehicle details and any battery information you have. Compatibility, supply, the work involved and the complete price are discussed first.'
      ],
      [
        'Not sure',
        'Describe the symptoms',
        'Mention clicking, a slow start, warning messages or no response. These details help the conversation, but do not by themselves establish the cause.'
      ]
    ])
  )+detailSection(
    'Useful details',
    'Help us understand your request.',
    `
      <div class="detail-split">
        <article class="detail-card">
          <h3>Your vehicle and symptoms</h3>
          ${detailList([
            'Year, make and model, if known.',
            'What happens when you try to start.',
            'Whether you want a boost or a replacement quote.',
            'Any recent issues or attempts to start the vehicle.'
          ])}
        </article>

        <article class="detail-card">
          <h3>Your location and access</h3>
          <p>
            Choose home, work, parking lot or roadside in the form.
            Include a street, landmark or nearest intersection
            and any parking restrictions.
          </p>
          <p>
            Submitting the form requests a callback.
            Assistance and arrival arrangements are confirmed
            directly; the website does not promise immediate dispatch.
          </p>
        </article>
      </div>
    `
  )+detailSection(
    'Before any work',
    'Confirm the service and the total.',
    `
      <p class="detail-intro">
        Battery help is quoted after discussing the vehicle,
        requested work, required parts and location.
        We confirm the full total, including applicable taxes,
        before you approve the job.
      </p>
      <p>
        If the request needs a different service or location,
        we discuss that with you rather than treating the form
        as a confirmed appointment.
      </p>
    `
  )+visitSteps()+detailSection(
    'Battery questions',
    'What happens next?',
    detailFAQ([
      [
        'Does this form send someone immediately?',
        'No. It requests a callback. We confirm availability, location, vehicle suitability and service arrangements directly with you.'
      ],
      [
        'Does a no-start always mean I need a new battery?',
        'No. Describe the symptoms when requesting help. We discuss the appropriate next step; a form submission cannot establish the cause.'
      ],
      [
        'Can I enquire about battery replacement?',
        'Yes. Select battery replacement enquiry and enter your vehicle details. Compatible parts, supply, installation scope and pricing must be confirmed before booking.'
      ],
      [
        'What if I do not know the battery type?',
        'Leave the technical information for the callback. The vehicle year, make and model are a useful starting point.'
      ],
      [
        'Can you help at work or in a parking garage?',
        'Tell us about the location, access, clearance and any restrictions. We confirm suitability before arranging the visit.'
      ]
    ])
  )+nextStep('Let’s discuss your battery request.');
}

function aboutDetail(){
  return `
    <div class="wrap page-heading">
      <p class="eyebrow">About FxMyRide</p>
      <h1>Auto care that fits<br>around your day.</h1>
      <p class="lead">
        Mobile tire service, oil changes and battery help for
        drivers in Kitchener, Waterloo and Cambridge.
      </p>
    </div>
  `+detailSection(
    'Our approach',
    'Bring the service closer to the driver.',
    `
      <div class="detail-split">
        <article class="detail-card">
          <h3>A practical alternative</h3>
          <p>
            Arranging vehicle care can mean fitting a shop visit
            into an already busy day. FxMyRide gives you a way
            to enquire about service at home, work or another
            suitable location.
          </p>
          <p>
            We start with your vehicle and your needs, then
            confirm whether the work can be carried out
            where it is parked.
          </p>
        </article>

        <article class="detail-card">
          <h3>Talk first. Plan clearly.</h3>
          <p>
            A short request starts the conversation.
            We discuss the work, parts, access, price and
            availability before confirming a visit.
          </p>
          <p>
            You can ask questions and agree the scope before
            approving the service. No customer account is needed.
          </p>
        </article>
      </div>
    `
  )+detailSection(
    'What we focus on',
    'Three services. Useful everyday care.',
    detailCards([
      [
        'Tire',
        'Seasonal changes, mounting and balancing',
        'From complete wheel-set swaps to mounting and balancing, tell us your setup and we will confirm the service you need.'
      ],
      [
        'Oil Change',
        'Oil and maintenance packages',
        'Choose Essential, Complete or Major, with vehicle-specific parts and pricing confirmed before the visit.'
      ],
      [
        'Battery',
        'Help with your next step',
        'Request a boost or enquire about replacement. Describe the symptoms and location so we can discuss suitable assistance.'
      ]
    ])
  )+detailSection(
    'What you can expect',
    'Clear details from the start.',
    detailCards([
      [
        'The work',
        'An agreed scope',
        'Only the service and additional work you approve are included. We discuss changes before proceeding.'
      ],
      [
        'The price',
        'A complete quotation',
        'Online oil prices are starting points. Tire and battery services are quoted individually, with applicable taxes confirmed.'
      ],
      [
        'The visit',
        'A suitable place and time',
        'Coverage, access, weather and vehicle requirements are part of planning a mobile service. Timing is agreed directly.'
      ]
    ])
  )+visitSteps()+nextStep(
    'Tell us what your vehicle needs.',
    '/contact'
  );
}

function areaDetail(path){
  const city=path.split('/')[2];

  const name=city
    ? city[0].toUpperCase()+city.slice(1)
    : 'Kitchener, Waterloo & Cambridge';

  const contexts={
    Kitchener:
      'At home, at work, or in an accessible parking area in Kitchener: tell us where the vehicle is parked and what service you need.',
    Waterloo:
      'Planning around work, classes or your day at home in Waterloo? Share the vehicle location, parking rules and a preferred time for us to discuss.',
    Cambridge:
      'Request mobile auto care in Cambridge, including enquiries from Galt, Preston and Hespeler. Your exact address and access are confirmed during the callback.'
  };

  return `
    <div class="wrap page-heading">
      <p class="eyebrow">Local service coverage</p>
      <h1>Mobile auto care in ${esc(name)}.</h1>
      <p class="lead">
        ${esc(
          contexts[name]||
          'Oil changes, seasonal wheel swaps, mounting, balancing and battery enquiries across KWC. Confirm your exact location with us before booking.'
        )}
      </p>
    </div>
  `+detailSection(
    'Choose your area',
    'Local care. Confirmed for your location.',
    `
      <div class="city-grid">
        ${['Kitchener','Waterloo','Cambridge'].map(c=>`
          <a
            class="city-card"
            href="/service-areas/${c.toLowerCase()}"
          >
            <span>Service area</span>
            <strong>${c}</strong>
            <p>${esc(contexts[c])}</p>
            <b>Explore coverage →</b>
          </a>
        `).join('')}
      </div>
    `
  )+detailSection(
    'At your location',
    'What can you request here?',
    detailCards([
      [
        'Tire',
        'Swaps, mounting and balancing',
        'Let us know the tire size if known, whether the tires are already on rims and where you want the work carried out.'
      ],
      [
        'Oil Change',
        'Three maintenance packages',
        'Choose an oil package and provide vehicle details. We confirm the required oil, parts, total and working area.'
      ],
      [
        'Battery',
        'Boost and replacement enquiries',
        'Describe the no-start concern or replacement request and share a useful location or nearest intersection.'
      ]
    ])+`
      <div class="detail-actions">${safeserviceLinks()}</div>
    `
  )+detailSection(
    'Access and preparation',
    'Check the parking arrangement.',
    `
      <div class="detail-split">
        <article class="detail-card">
          <h3>Home and driveway</h3>
          <p>
            Tell us about slopes, available space and vehicle access.
            A driveway address alone does not confirm that every
            requested job is suitable.
          </p>

          <h3>Workplace and shared parking</h3>
          <p>
            Check property permission and parking rules.
            Mention clearance limits, security access and
            any time restrictions.
          </p>
        </article>

        <article class="detail-card">
          <h3>Nearby areas and roadside requests</h3>
          <p>
            If you are outside Kitchener, Waterloo or Cambridge,
            choose the nearby-area option and give the location
            in your notes. We confirm whether the trip can be arranged.
          </p>
          <p>
            Roadside availability is discussed directly.
            Sending a request is not an immediate dispatch.
          </p>
        </article>
      </div>
    `
  )+visitSteps()+detailSection(
    'Coverage questions',
    'Before arranging your visit.',
    detailFAQ([
      [
        'Is service guaranteed anywhere in this city?',
        'We serve Kitchener, Waterloo and Cambridge, but confirm each exact location, working conditions and appointment availability before booking.'
      ],
      [
        'Can you work in underground parking?',
        'Tell us about clearance, ventilation, access and property restrictions. We discuss whether the requested service can be arranged there.'
      ],
      [
        'Will travelling to my location affect the quote?',
        'The location and requested work are part of the quotation. Any location-related charge is confirmed with the full total before you agree the booking.'
      ],
      [
        'Can I request a particular day?',
        'Yes. Put your preferred day in the notes. We confirm a suitable appointment time directly.'
      ]
    ])
  )+nextStep(
    'Let’s confirm service at your location.',
    '/contact'
  );
}

function safeserviceLinks(){
  return services.map(
    x=>link('/services/'+x.slug,x.name,'btn outline')
  ).join('');
}

function contactDetail(s){
  return detailSection(
    'Contact FxMyRide',
    'Choose how you want to get in touch.',
    `
      <div class="detail-split">
        <article class="detail-card">
          <p class="eyebrow">Call or email</p>
          <h3>Speak about your service</h3>
          <div class="detail-contact">
            ${phone(s)}
            ${link('mailto:'+s.email,s.email)}
          </div>
          <p>${esc(s.hours)}</p>
          <p>
            For an existing request, include your reference
            number so we can find the details.
          </p>
        </article>

        <article class="detail-card">
          <p class="eyebrow">Your callback request</p>
          <h3>Have a few details ready</h3>
          ${detailList([
            'The service you need and your city.',
            'Your name and a phone number we can reach.',
            'Vehicle details, if known.',
            'Your preferred day, location and any access restrictions.'
          ])}
          <p>No account or payment is required to send a request.</p>
        </article>
      </div>
    `
  )+visitSteps()+detailSection(
    'Before you send',
    'Common contact questions.',
    detailFAQ([
      [
        'Is my form submission a confirmed booking?',
        'No. We save your request and provide a reference. We then discuss the quote, access and availability before confirming an appointment.'
      ],
      [
        'Can I change an existing appointment?',
        'Contact us using the details above and include your request reference. Tell us what has changed so we can discuss the next arrangement.'
      ],
      [
        'What happens if I do not know the technical details?',
        'Fill in the basic contact fields and leave optional vehicle or tire details for the callback.'
      ],
      [
        'How soon will someone arrive?',
        'Arrival and availability are confirmed directly. The callback form does not provide an immediate roadside dispatch.'
      ]
    ])
  );
}

const bookingCampaigns={
  '/booknow':{
    title:'Book Mobile Auto Service',
    description:'Request convenient mobile auto care in Kitchener, Waterloo and Cambridge.',
    kicker:'MOBILE AUTO CARE, AT YOUR LOCATION',
    headline:'Your car.',
    highlight:'Your schedule.',
    lead:'Oil changes, tire service and battery help at your location. Tell us what you need and we’ll help arrange the right service.',
    benefits:['Service at your home or workplace','Oil changes, tire services and battery assistance','Serving Kitchener, Waterloo & Cambridge'],
    service:''
  },
  '/booknow/tires':{
    title:'Book Mobile Tire Service',
    description:'Request convenient mobile tire service in Kitchener, Waterloo and Cambridge.',
    kicker:'TIRE SERVICE, AT YOUR LOCATION',
    headline:'Your tires.',
    highlight:'Your driveway.',
    lead:'Skip the trip to the shop. Tell us what your vehicle needs and we’ll help arrange convenient mobile tire service.',
    benefits:['Service at your home or workplace','Seasonal tire changes, mounting & balancing enquiries','Serving Kitchener, Waterloo & Cambridge'],
    service:'Tire'
  },
  '/booknow/oil-change':{
    title:'Book a Mobile Oil Change',
    description:'Request a mobile oil change at your home or workplace in Kitchener, Waterloo and Cambridge.',
    kicker:'MOBILE OIL CHANGES',
    headline:'Fresh oil.',
    highlight:'No shop visit.',
    lead:'Make your next oil change more convenient. Tell us about your vehicle and we’ll help arrange service at your location.',
    benefits:['Oil changes at your home or workplace','Choose a package or ask us to help','Serving Kitchener, Waterloo & Cambridge'],
    service:'Oil Change'
  },
  '/booknow/battery':{
    title:'Get Mobile Battery Help',
    description:'Request mobile battery assistance in Kitchener, Waterloo and Cambridge.',
    kicker:'MOBILE BATTERY ASSISTANCE',
    headline:'Battery trouble?',
    highlight:'We can help.',
    lead:'Tell us what’s happening with your vehicle. We’ll contact you to discuss battery assistance and available service options.',
    benefits:['Battery boost and replacement enquiries','Help at home, work or another accessible location','Serving Kitchener, Waterloo & Cambridge'],
    service:'Battery'
  }
};

function flyerBookingPage(s,path){
  const campaign=bookingCampaigns[path];
  if(!campaign)return null;
  const selected=campaign.service;
  const bookingForm=form()
    .replace(
      selected?'<option value="'+selected+'">':'<option value="">',
      selected?'<option value="'+selected+'" selected>':'<option value="" selected>'
    )
    .replace('<h2>Request your callback.</h2>','<h2>Tell us about your vehicle.</h2>')
    .replace('<p class="form-intro">A few details now. The right service next.</p>','<p class="form-intro">A few quick details and we’ll help arrange your service.</p>');
  return `<!doctype html>
<html lang="en-CA" data-theme="red">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${esc(campaign.title)} | FxMyRide</title>
  <meta name="description" content="${esc(campaign.description)}">
  <meta name="robots" content="noindex,follow">
  <link rel="canonical" href="${esc(config.url+path)}">
  <link rel="icon" href="/favicon.svg">
  <link rel="stylesheet" href="/style.css?v=20261105-tire-categories">
  <link rel="stylesheet" href="/premium.css">
  <link rel="stylesheet" href="/vehicle-search.css?v=20261105-shared">
  <script src="/vehicle-picker.js?v=nhtsa-20261030" defer></script>
  <script src="/vehicle-search.js?v=20261105-shared" defer></script>
  <script src="/site.js?v=20261106-no-checkbox" defer></script>
</head>
<body class="flyer-page">
  <a class="skip" href="#main">Skip to content</a>
  <header class="flyer-header">
    <div class="flyer-container">
      <a href="/" class="flyer-home-link" aria-label="FxMyRide — return to homepage"><img src="/logo-black.svg" alt="FxMyRide" width="170" height="44"></a>
      <span>Mobile auto care · KWC</span>
    </div>
  </header>
  <main id="main" class="flyer-main">
    <div class="flyer-container flyer-layout">
      <section class="flyer-copy" aria-labelledby="flyer-heading">
        <p class="flyer-kicker">${esc(campaign.kicker)}</p>
        <h1 id="flyer-heading">${esc(campaign.headline)}<br><span>${esc(campaign.highlight)}</span></h1>
        <p class="flyer-lead">${esc(campaign.lead)}</p>
        <ul class="flyer-benefits">
          ${campaign.benefits.map(item=>`<li>${esc(item)}</li>`).join('')}
        </ul>
        <p class="flyer-disclaimer">Appointment times and service availability are confirmed with you before booking.${selected==='Battery'?' Battery enquiries are not emergency dispatch.':''}</p>
      </section>
      <div class="flyer-form-card">
        <div class="flyer-form-top"><span>START HERE</span><strong>Step 1 of 2</strong></div>
        ${bookingForm}
        <p class="flyer-assurance">No payment required to request service.</p>
      </div>
    </div>
  </main>
  <footer class="flyer-footer"><span>© ${new Date().getFullYear()} FxMyRide</span><span><a href="/privacy">Privacy</a> · <a href="/booking-cancellation">Booking terms</a></span></footer>
</body>
</html>`;
}

export function publicPage(path,db){
  const s=settings(db);
  if(Object.hasOwn(bookingCampaigns,path))return flyerBookingPage(s,path);

  const posts=db.prepare(
    'SELECT * FROM posts ORDER BY COALESCE(publish_at,created_at) DESC'
  ).all().filter(p=>publicPost(p));

  let body,title,desc;

  if(path==='/'){
    title='Mobile Oil Changes, Tire & Battery Service in KWC';

    desc=
      'Mobile auto care at your doorstep in Kitchener, Waterloo and Cambridge. Oil change packages from $'+
      Number(s.packages[0].price).toFixed(2)+
      ' CAD. Request your callback.';

    body=template
      .replace('{{HOME_HEADLINE}}',esc(s.homeHeadline))
      .replace('{{HOME_DESCRIPTION}}',esc(s.homeDescription))
      .replace('{{SERVICE_AREAS}}',esc(s.areas))
      .replaceAll('{{PRIMARY_CTA}}',esc(s.primaryCta))
      .replace('{{OIL_CTA}}',esc(s.oilCta))
      .replace('{{CALL_BUTTON}}',callButton(s))
      .replace('{{FORM}}',form())
      .replace('{{SERVICES}}',serviceCards(s))
      .replace('{{PACKAGES}}',`
        <section class="section package-section" id="packages">
          <div class="wrap">
            <div class="heading">
              <div>
                <p class="eyebrow">Oil changes & maintenance</p>
                <h2>Compare oil change packages.</h2>
              </div>
              <p>See starting prices and what's included. We'll confirm the right package and full quote for your vehicle.</p>
            </div>
            ${oilPackageComparison(s)}
          </div>
        </section>
      `)
      .replace('{{REVIEWS}}',reviews(db,s));
  }

  else if(path==='/services'){
    title='Mobile Auto Services';

    body=`
      <div class="wrap page-heading">
        <p class="eyebrow">Mobile service across KWC</p>
        <h1>Care that comes to you.</h1>
        <p class="lead">
          Oil changes, tire service and battery help.
          Choose your service below.
        </p>
      </div>
    `+detailSection(
      'Not sure where to start?',
      'Find the right service request.',
      `
        <div class="service-guide">
          <label for="service-guide-issue">What do you need help with?</label>
          <select id="service-guide-issue">
            <option value="">Choose what best describes your situation</option>
            <option value="oil">Routine oil or filter maintenance</option>
            <option value="tires">Seasonal tires, mounting or balancing</option>
            <option value="battery">Car will not start or battery concern</option>
            <option value="unsure">Not sure — I would like advice</option>
          </select>
          <p id="service-guide-result" role="status" aria-live="polite">Choose an option to see where to start. This guide does not diagnose vehicle problems.</p>
          <a id="service-guide-link" class="btn" href="/booknow">Request service</a>
        </div>
      `
    )+serviceCards(s)+packageCards(s)+visitSteps()+nextStep(
      'Not sure which service to choose?',
      '/contact'
    );
  }

  else if(s.services.some(x=>path==='/services/'+x.slug)){
    const x=s.services.find(x=>path==='/services/'+x.slug);

    title=x.title;
    desc=x.description;

    body=`
      <section class="hero-band">
        <div class="wrap hero inner-hero">
          <div>
            <p class="eyebrow">${esc(x.tag)}</p>
            <h1>
              ${esc(x.name)}.<br>
              <span class="headline-accent">At your place.</span>
            </h1>
            <p class="lead">${esc(x.intro)}</p>
            <p>Serving Kitchener, Waterloo and Cambridge.</p>
          </div>
          ${form(x.form||x.name)}
        </div>
      </section>
      
      ${serviceDetail(x,s)}
    `;
  }

  else if(path==='/contact'){
    title='Request a Callback';

    body=`
      <section class="hero-band">
        <div class="wrap hero inner-hero">
          <div>
            <p class="eyebrow">Let’s talk about your car</p>
            <h1>Your next service.<br>One callback away.</h1>
            <p class="lead">
              Tell us what you need.
              We’ll confirm the quote and availability.
            </p>
            ${link('mailto:'+s.email,s.email)}
          </div>
          ${form()}
        </div>
      </section>
      ${contactDetail(s)}
    `;
  }

  else if(path==='/about'){
    title='About FxMyRide';
    body=aboutDetail();
  }

  else if(
    path==='/service-areas'||
    /^\/service-areas\/(kitchener|waterloo|cambridge)$/.test(path)
  ){
    const city=path.split('/')[2];

    title='Mobile Auto Service in '+(
      city
        ? city[0].toUpperCase()+city.slice(1)
        : 'Kitchener, Waterloo & Cambridge'
    );

    body=areaDetail(path);
  }

  else if(path==='/blog'){
    title='Car Care Blog';

    body=`
      <div class="wrap page-heading">
        <p class="eyebrow">The FxMyRide journal</p>
        <h1>Know your car.<br>Plan your next service.</h1>
        <p class="lead">
          Practical guides for drivers in
          Kitchener, Waterloo and Cambridge.
        </p>
      </div>
    `+blogCards(posts);
  }

  else if(path.startsWith('/blog/')){
    const p=posts.find(x=>'/blog/'+x.slug===path);
    if(!p)return null;
    return articlePage(p,s);
  }

  else if(path==='/reviews'){
    title='Customer Reviews';

    body=`
      <div class="wrap page-heading">
        <p class="eyebrow">Customer experiences</p>
        <h1>Trust, built one service at a time.</h1>
      </div>
    `+reviews(db,s);
  }

  else if(path==='/sitemap'){
    title='Website Sitemap';

    body=`
      <section class="section wrap">
        <h1>Find your way.</h1>
        <ul>
          ${publicPaths.map(x=>`
            <li>
              ${link(
                x,
                x==='/'?'Home':x.slice(1).replaceAll('-',' ')
              )}
            </li>
          `).join('')}
          ${posts.map(x=>`
            <li>${link('/blog/'+x.slug,x.title)}</li>
          `).join('')}
        </ul>
      </section>
    `;
  }

  else if(['/booking-cancellation','/accessibility'].includes(path)){
    title=path==='/accessibility'
      ? 'Accessibility'
      : 'Booking & Cancellations';

    body=`
      <article class="section wrap prose">
        <h1>${title}</h1>

        ${path==='/accessibility'?`
          <p>
            We aim to make requesting service straightforward
            for everyone. The website supports keyboard navigation,
            visible focus, readable colour contrast, reduced
            motion, and labelled forms.
          </p>

          <h2>Need another way to contact us?</h2>
          <p>
            Email us if a form or page is difficult to use.
            Tell us what you were trying to do, the page, and your
            device or browser, and we will help arrange another
            way to make your request.
          </p>
        `:`
          <h2>Request first. Confirm together.</h2>
          <p>
            A callback request is not a confirmed appointment,
            payment, or roadside dispatch. We confirm vehicle
            compatibility, access, scope, the full quote and a
            suitable time directly with you.
          </p>

          <h2>Changes, delays and cancellation</h2>
          <p>
            Contact us as soon as possible if your plans change.
            Any applicable cancellation terms will be communicated
            before you accept a booking. No cancellation charge
            is introduced by submitting this form.
          </p>

          <h2>Suitable working conditions</h2>
          <p>
            Unsafe access, weather or vehicle conditions may
            require rescheduling or a different service arrangement.
            We will discuss the options with you.
          </p>
        `}

        ${link('mailto:'+s.email,s.email)}
      </article>
    `;
  }

  else{
    const old=contentPage(path);
    if(!old)return null;

    title=old.title;
    desc=old.description;
    body=old.body;
  }

  body=body.replaceAll('info@fxmyride.ca',esc(s.email));

  return shell(
    title,
    desc||`${title} from FxMyRide. Mobile auto care in Kitchener, Waterloo and Cambridge.`,
    body,
    path,
    s
  );
}

export function articlePage(p,s,preview=false){
  return shell(
    p.seo_title||p.title,
    p.seo_description||p.excerpt,
    `
      <article class="section wrap prose">
        ${preview?`
          <p class="notice">
            Private article preview — not necessarily published.
          </p>
        `:''}

        <p class="eyebrow">${esc(p.category||'Car Care')}</p>
        <h1>${esc(p.title)}</h1>
        <p>
          ${esc(p.author_name||'FxMyRide')} ·
          Updated ${new Date(p.updated_at).toLocaleDateString('en-CA')}
        </p>

        ${p.cover?`
          <figure>
            <img
              class="cover"
              src="${esc(p.cover)}"
              alt="${esc(p.cover_alt)}"
            >
          </figure>
        `:''}

        ${postHTML(p)}

        <aside class="panel">
          <h2>Ready to arrange service?</h2>
          <p>We’ll help confirm what your vehicle needs.</p>
          ${link('/services','Explore our services','btn')}
        </aside>
      </article>
    `,
    '/blog/'+p.slug,
    {...s,articleCanonical:!preview?p.canonical_url:undefined},
    preview,
    {
      '@context':'https://schema.org',
      '@type':'BlogPosting',
      headline:p.title,
      description:p.excerpt,
      datePublished:new Date(p.publish_at||p.created_at).toISOString(),
      dateModified:new Date(p.updated_at).toISOString(),
      author:{
        '@type':'Organization',
        name:p.author_name||'FxMyRide'
      }
    }
  );
}

export function loginPage(message='',s={}){
  return shell(
    'Staff Sign In',
    'Private business dashboard.',
    `
      <section class="section wrap fx-login-scene">
        <div class="fx-login-layout">
          <div class="fx-login-story">
            <div class="fx-login-brand">
              <img src="/logo-white.svg" alt="FxMyRide" width="168" height="55">
              <span>MANAGEMENT PORTAL</span>
            </div>
            <div class="fx-login-story-copy">
              <p class="fx-login-overline">YOUR BUSINESS, CONNECTED</p>
              <h1>Everything in motion.<br><em>One place.</em></h1>
              <p>Requests, schedules, customers and operations — organized for the people who keep FxMyRide moving.</p>
            </div>
            <div class="fx-login-story-foot"><span class="fx-login-dot" aria-hidden="true"></span> Protected staff access <span aria-hidden="true">·</span> FxMyRide</div>
          </div>
          <form id="login-form" class="fx-login-form" autocomplete="on">
            <div class="fx-login-greeting">
              <span class="fx-login-kicker">WELCOME BACK</span>
              <h2>Sign in to your workspace</h2>
              <p>Enter your account details to continue.</p>
            </div>
            <p class="fx-login-server-message">${esc(message)}</p>
            <label class="fx-login-field" for="fx-login-identity">
              <span>Username or email</span>
              <input id="fx-login-identity" name="username" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="Username or email address" maxlength="254" required autofocus>
            </label>
            <label class="fx-login-field" for="fx-login-password">
              <span>Password</span>
              <span class="fx-login-password-wrap">
                <input id="fx-login-password" name="password" type="password" autocomplete="current-password" placeholder="Enter your password" required>
                <button id="fx-login-show-password" class="fx-login-show-password" type="button" aria-label="Show password" aria-pressed="false">Show</button>
              </span>
            </label>
            <label class="fx-login-field" for="fx-login-code">
              <span>Authenticator or recovery code <small>(if enabled)</small></span>
              <input id="fx-login-code" name="code" inputmode="text" autocomplete="one-time-code" placeholder="6-digit code or recovery code">
            </label>
            <label class="fx-login-remember" for="fx-login-remember">
              <input id="fx-login-remember" name="remember" type="checkbox">
              <span>Offer to save my password on this device</span>
            </label>
            <p class="fx-login-remember-help">Uses your browser password manager when supported. Only select on a private device; it does not extend your session.</p>
            <button class="btn fx-login-submit" type="submit">Sign in securely <span aria-hidden="true">→</span></button>
            <p id="login-message" class="fx-login-error" role="alert" aria-live="assertive"></p>
            <div class="fx-login-support"><span>Private operations workspace</span><a href="/">Back to website</a></div>
          </form>
        </div>
      </section>
    `,
    '/admin',
    s,
    true
  );
}

export function adminPage(s={}){
  return shell(
    'Business Dashboard',
    'Private FxMyRide management.',
    `
      <section class="admin-app admin">
        <div class="admin-menu-backdrop" id="admin-menu-backdrop" hidden></div>
        <aside class="admin-sidebar" id="admin-sidebar">
          
          <div class="admin-brand"><span class="admin-brand-icon">F</span><div><strong>FxMyRide</strong><small>BUSINESS</small></div></div>
          <div id="admin-search-slot" class="admin-search-slot"></div>
          <nav class="admin-tabs" id="admin-tabs" aria-label="Dashboard sections"></nav>
          <div class="admin-sidebar-bottom"><span class="admin-online-dot"></span> Private management portal</div>
        </aside>
        <div class="admin-workspace">
          <header class="admin-topbar">
            <button class="admin-menu-toggle" type="button" id="admin-menu-toggle" aria-controls="admin-sidebar" aria-expanded="false">☰ <span>Menu</span></button>
            <div class="admin-topbar-label"><span>FxMyRide</span><strong>Operations dashboard</strong></div>
            <div class="admin-topbar-actions"><span id="admin-name">Management</span><button class="btn outline admin-logout-icon" id="logout" type="button" aria-label="Sign out" title="Sign out"><svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/></svg></button></div>
          </header>
          <main class="admin-main">
            <div class="admin-content-heading"><div><p class="admin-section-kicker">FXMYRIDE / MANAGEMENT</p><h1 id="admin-section-title">Overview</h1><p id="admin-section-description">Manage your business in one place.</p></div><span class="admin-workspace-tag">Business workspace</span></div>
            <p id="admin-message" role="status" aria-live="polite"></p>
            <div id="admin-panel"></div>
          </main>
        </div>
      </section>
    `,
    '/admin',
    s,
    true
  );
}

export function notFound(){
  return shell(
    'Page Not Found',
    'This page could not be found.',
    `
      <section class="section wrap">
        <h1>That page took a wrong turn.</h1>
        <a class="btn" href="/">Back home</a>
      </section>
    `,
    '/404',
    {},
    true
  );
}
