import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';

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
  ['ops/server-deploy.sh','backup']
 ];
 for(const [path,variable] of scripts){
  const line=read(path).split('\n').find(s=>s.includes('"$'+variable+'" =~ ^fxmyride-'));
  assert.ok(line, path+' must validate backup names');
  const condition=line.match(/\[\[.*?\]\]/)?.[0];
  assert.ok(condition,path+' must have a Bash whitelist');
  const check=value=>spawnSync('bash',['-c',variable+'="$1"; '+condition,'bash',value],{encoding:'utf8'});
  for(const value of [actualName,legacyName]){
   const r=check(value);assert.equal(r.status,0,path+' rejected valid backup '+value+': '+r.stderr+' [bash: '+r.error?.message+'] [condition: '+condition+']');
  }
  for(const value of invalidNames){
   const r=check(value);assert.notEqual(r.status,0,path+' accepted unsafe backup name '+value);
  }
 }
});
