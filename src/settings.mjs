import {readFileSync} from 'node:fs';
export const defaultServices=JSON.parse(readFileSync(new URL('../content/services.json',import.meta.url),'utf8'));
export const defaultPackages=JSON.parse(readFileSync(new URL('../content/packages.json',import.meta.url),'utf8'));
export function settings(db) {
const out = {
  email: 'info@fxmyride.ca',
  phone: '519-555-0147',
  phoneLive: false,

  theme: 'red',
  hours: 'Availability confirmed by phone.',
  areas: 'Kitchener, Waterloo, Cambridge',
  googleReviews: '',

  homeHeadline: 'Auto care at your doorstep.',
  homeDescription:
    'Mobile oil changes, tire services and battery help across Kitchener, Waterloo and Cambridge.',

  primaryCta: 'Get a Quote',
  phoneCta: 'Call Now',
  oilCta: 'Choose Your Package',
  tireCta: 'Request Tire Quote',
  batteryCta: 'Get Battery Help',

  mobileCallLabel: 'Call Us',
  mobileQuoteLabel: 'Get a Quote',

  services: defaultServices,
  packages: defaultPackages
};
for(const r of (db?db.prepare('SELECT * FROM settings').all():[])){try{if(Object.hasOwn(out,r.key))out[r.key]=JSON.parse(r.value);}catch{}}return out;}
export function saveSetting(db,key,value){db.prepare('INSERT INTO settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key,JSON.stringify(value));}
