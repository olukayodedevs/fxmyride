import {DatabaseSync,backup} from 'node:sqlite';
import {mkdirSync,existsSync,readdirSync,rmSync,writeFileSync,readFileSync,lstatSync,mkdtempSync,renameSync,chmodSync} from 'node:fs';
import {randomBytes,randomUUID,createHash,createCipheriv,createDecipheriv,timingSafeEqual} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {tmpdir} from 'node:os';
import path from 'node:path';

const MAGIC=Buffer.from('FXMRBK01');
const MAX_ARCHIVE_BYTES=128*1024*1024;
const MAX_FILES=5000;
const sha256=data=>createHash('sha256').update(data).digest('hex');
const fail=message=>{throw Object.assign(Error(message),{status:400});};

export function backupKey(value=process.env.BACKUP_ENCRYPTION_KEY){
 if(typeof value!=='string'||!/^[a-f0-9]{64}$/i.test(value))throw Object.assign(Error('Encrypted backups require a 64-character hexadecimal BACKUP_ENCRYPTION_KEY.'),{status:503});
 return Buffer.from(value,'hex');
}

function checkDirectory(directory){
 const full=path.resolve(directory);let current=path.parse(full).root;
 for(const part of full.slice(current.length).split(path.sep).filter(Boolean)){
  current=path.join(current,part);
  if(existsSync(current)&&lstatSync(current).isSymbolicLink())fail('Backup paths cannot contain symbolic links.');
 }
 if(existsSync(full)&&!lstatSync(full).isDirectory())fail('Backup root must be a directory.');
 return full;
}

function validEntry(name){
 return name==='fxmyride.sqlite'||(name.startsWith('uploads/')&&name.length<300&&!name.includes('\\')&&!name.includes('\0')&&name.split('/').every(piece=>piece&&piece!=='.'&&piece!=='..'&&/^[a-zA-Z0-9_.-]+$/.test(piece)));
}

function collectFiles(directory,prefix,entries,state){
 if(!existsSync(directory))return;
 const stat=lstatSync(directory);if(stat.isSymbolicLink()||!stat.isDirectory())fail('Upload backup source must be a real directory.');
 for(const name of readdirSync(directory).sort()){
  const file=path.join(directory,name),relative=prefix+'/'+name,info=lstatSync(file);
  if(info.isSymbolicLink())fail('Symbolic links cannot be included in a backup.');
  if(info.isDirectory()){collectFiles(file,relative,entries,state);continue;}
  if(!info.isFile()||!validEntry(relative))fail('An upload has an unsupported backup path.');
  if(entries.length>=MAX_FILES||state.bytes+info.size>MAX_ARCHIVE_BYTES)fail('Backup exceeds the supported size or file-count limit.');
  const data=readFileSync(file);state.bytes+=data.length;
  entries.push({path:relative,size:data.length,sha256:sha256(data),data:data.toString('base64')});
 }
}

export function verifyDatabaseFile(filename){
 let db;
 try{
  db=new DatabaseSync(filename,{readOnly:true});
  const integrity=db.prepare('PRAGMA integrity_check').all();
  if(integrity.length!==1||Object.values(integrity[0])[0]!=='ok')fail('Backup database failed its integrity check.');
  if(db.prepare('PRAGMA foreign_key_check').all().length)fail('Backup database contains broken references.');
  return {integrity:'ok',tables:db.prepare("SELECT count(*) AS count FROM sqlite_master WHERE type='table'").get().count};
 }finally{db?.close();}
}

function unpackArchive(buffer,key){
 if(!Buffer.isBuffer(buffer)||buffer.length<37||buffer.length>MAX_ARCHIVE_BYTES||!buffer.subarray(0,8).equals(MAGIC))fail('Unsupported or oversized encrypted backup.');
 let payload;
 try{
  const decrypt=createDecipheriv('aes-256-gcm',key,buffer.subarray(8,20));
  decrypt.setAAD(MAGIC);decrypt.setAuthTag(buffer.subarray(20,36));
  const compressed=Buffer.concat([decrypt.update(buffer.subarray(36)),decrypt.final()]);
  payload=JSON.parse(gunzipSync(compressed,{maxOutputLength:MAX_ARCHIVE_BYTES*2}).toString('utf8'));
 }catch{fail('Backup authentication failed, the key is incorrect, or the archive is damaged.');}
 if(payload?.format!=='fxmyride-backup-v1'||!Number.isSafeInteger(payload.created_at)||!Array.isArray(payload.files)||payload.files.length<1||payload.files.length>MAX_FILES)fail('Backup manifest is invalid.');
 let size=0;const seen=new Set();
 for(const item of payload.files){
  if(!item||typeof item.path!=='string'||!validEntry(item.path)||seen.has(item.path)||!Number.isSafeInteger(item.size)||item.size<0||typeof item.data!=='string'||!/^([A-Za-z0-9+/]{4})*([A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(item.data)||!/^[a-f0-9]{64}$/.test(item.sha256||''))fail('Backup file manifest is invalid.');
  seen.add(item.path);const data=Buffer.from(item.data,'base64');size+=data.length;
  if(data.length!==item.size||size>MAX_ARCHIVE_BYTES||!timingSafeEqual(Buffer.from(sha256(data),'hex'),Buffer.from(item.sha256,'hex')))fail('Backup file checksum verification failed.');
 }
 if(!seen.has('fxmyride.sqlite'))fail('Backup is missing its database.');
 return payload;
}

// Restoration is deliberately restricted to a newly-created temporary sandbox.
// No API accepts a restore destination or replaces a running database.
export function verifyEncryptedBackup(filename,keyValue=process.env.BACKUP_ENCRYPTION_KEY){
 const info=lstatSync(filename);if(info.isSymbolicLink()||!info.isFile()||info.size>MAX_ARCHIVE_BYTES)fail('Backup must be a regular encrypted archive.');
 const bytes=readFileSync(filename),payload=unpackArchive(bytes,backupKey(keyValue));
 const sandbox=mkdtempSync(path.join(tmpdir(),'fxmyride-restore-check-'));chmodSync(sandbox,0o700);
 try{
  for(const item of payload.files){
   const target=path.join(sandbox,item.path);mkdirSync(path.dirname(target),{recursive:true,mode:0o700});
   writeFileSync(target,Buffer.from(item.data,'base64'),{flag:'wx',mode:0o600});
  }
  const database=verifyDatabaseFile(path.join(sandbox,'fxmyride.sqlite'));
  return {ok:true,integrity:database.integrity,tables:database.tables,files:payload.files.length,sha256:sha256(bytes),created_at:payload.created_at,verified_at:Date.now(),restored_to_live:false};
 }finally{rmSync(sandbox,{recursive:true,force:true});}
}

export async function createEncryptedBackup(dataDir,root,keyValue=process.env.BACKUP_ENCRYPTION_KEY){
 const key=backupKey(keyValue),source=path.join(checkDirectory(dataDir),'fxmyride.sqlite'),destination=checkDirectory(root);
 if(!existsSync(source)||lstatSync(source).isSymbolicLink()||!lstatSync(source).isFile())fail('No regular database file is available for backup.');
 mkdirSync(destination,{recursive:true,mode:0o700});chmodSync(destination,0o700);
 const work=mkdtempSync(path.join(tmpdir(),'fxmyride-backup-'));chmodSync(work,0o700);
 const filename='fxmyride-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID()+'.fxbackup';
 const target=path.join(destination,filename),temporary=target+'.partial';let db;
 try{
  db=new DatabaseSync(source);await backup(db,path.join(work,'fxmyride.sqlite'));db.close();db=null;
  chmodSync(path.join(work,'fxmyride.sqlite'),0o600);verifyDatabaseFile(path.join(work,'fxmyride.sqlite'));
  const database=readFileSync(path.join(work,'fxmyride.sqlite'));
  if(database.length>MAX_ARCHIVE_BYTES)fail('Database exceeds the supported encrypted backup size.');
  const files=[{path:'fxmyride.sqlite',size:database.length,sha256:sha256(database),data:database.toString('base64')}];
  collectFiles(path.join(dataDir,'uploads'),'uploads',files,{bytes:database.length});
  const created_at=Date.now(),plain=Buffer.from(JSON.stringify({format:'fxmyride-backup-v1',created_at,files}));
  if(plain.length>MAX_ARCHIVE_BYTES*2)fail('Encoded backup exceeds the supported size.');
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(MAGIC);
  const encrypted=Buffer.concat([cipher.update(gzipSync(plain)),cipher.final()]);
  const archive=Buffer.concat([MAGIC,iv,cipher.getAuthTag(),encrypted]);
  if(archive.length>MAX_ARCHIVE_BYTES)fail('Encrypted backup exceeds the supported size.');
  writeFileSync(temporary,archive,{flag:'wx',mode:0o600});
  const verification=verifyEncryptedBackup(temporary,keyValue);
  renameSync(temporary,target);
  return {filename,bytes:archive.length,sha256:sha256(archive),files:files.length,key_id:sha256(key).slice(0,12),created_at,verified_at:verification.verified_at,integrity:'ok',restored_to_live:false};
 }catch(error){rmSync(temporary,{force:true});throw error;}
 finally{db?.close();rmSync(work,{recursive:true,force:true});}
}

// Legacy staging backup retained for the existing age-encrypted deployment
// pipeline and restore tooling. New Business Manager backups use encryption above.
export async function makeBackup(dataDir,root=path.resolve('backups'),retain=14){
 if(!Number.isSafeInteger(retain)||retain<1||retain>365)fail('Backup retention must be between 1 and 365 copies.');
 const source=path.join(checkDirectory(dataDir),'fxmyride.sqlite');
 if(!existsSync(source)||lstatSync(source).isSymbolicLink())throw Error('No regular database yet. Start the app first.');
 checkDirectory(root);mkdirSync(root,{recursive:true,mode:0o700});
 const folder=path.join(root,'fxmyride-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID());
 mkdirSync(folder,{mode:0o700});let db;
 try{
  db=new DatabaseSync(source);await backup(db,path.join(folder,'fxmyride.sqlite'));db.close();db=null;
  chmodSync(path.join(folder,'fxmyride.sqlite'),0o600);verifyDatabaseFile(path.join(folder,'fxmyride.sqlite'));
  const files=[];collectFiles(path.join(dataDir,'uploads'),'uploads',files,{bytes:0});
  if(existsSync(path.join(dataDir,'uploads')))mkdirSync(path.join(folder,'uploads'),{mode:0o700});
  for(const file of files){const target=path.join(folder,file.path);mkdirSync(path.dirname(target),{recursive:true,mode:0o700});writeFileSync(target,Buffer.from(file.data,'base64'),{flag:'wx',mode:0o600});}
  writeFileSync(path.join(folder,'BACKUP.txt'),'Legacy plaintext staging backup. Encrypt before off-server storage; keep .env separate. Database integrity verified.\n',{mode:0o600});
 }catch(error){rmSync(folder,{recursive:true,force:true});throw error;}
 finally{db?.close();}
 const directories=readdirSync(root,{withFileTypes:true}).filter(x=>x.isDirectory()&&!x.isSymbolicLink()&&/^fxmyride-\d{4}-/.test(x.name)&&existsSync(path.join(root,x.name,'BACKUP.txt'))).map(x=>x.name).sort().reverse();
 for(const name of directories.slice(retain))rmSync(path.join(root,name),{recursive:true,force:true});
 return folder;
}
