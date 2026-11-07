import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const actualName='fxmyride-2026-11-07T02-26-51-481Z-684295cb-57c3-448c-966c-50df5eb68b1e';
const legacyName='fxmyride-2026-11-07T02-26-51-481Z';
const invalidNames=[
 'fxmyride-2026-11-07T02-26-51-481Z-WRONG',
 'fxmyride-2026-11-07T02-26-51-481Z-684295cb-57c3-448c-966c',
 '../fxmyride-2026-11-07T02-26-51-481Z',
 'fxmyride-2026-11-07T02-26-51-481Z-684295cb-57c3-448c-966c-50df5eb68b1e/evil'
];

test('backup generator, backup gateway and CI deploy accept the same safe UUID folder names',()=>{
 const backup=read('src/backup.mjs');
 assert.match(backup,/new Date\(\)\.toISOString\(\)\.replace\(\/\[:\.\]\/g,'-'\)\+'-'\+randomUUID\(\)/);
 const scripts=[
  ['ops/server-backup.sh','name'],
  ['ops/ci-backup.sh','backup_name'],
  ['ops/server-deploy.sh','backup'],
  ['ops/ci-gateway.sh','name'],
  ['ops/ci-gateway.sh','backup']
 ];
 for(const [path,variable] of scripts){
  const line=read(path).split('\n').find(s=>s.includes('"$'+variable+'" =~ ^fxmyride-'));
  assert.ok(line, path+' must validate backup names');
  const source=line.match(/=~ (\^fxmyride-.+?) \]\]/)?.[1];
  assert.ok(source,path+' must have a timestamped-name whitelist');
  // The Bash ERE in these scripts is also valid JavaScript RegExp syntax.
  const regex=new RegExp(source);
  for(const value of [actualName,legacyName])assert.ok(regex.test(value),path+' rejected valid backup '+value+' [regexp: '+source+'] [name: '+JSON.stringify(value)+']');
  for(const value of invalidNames)assert.equal(regex.test(value),false,path+' accepted unsafe backup name '+value);
 }
});
