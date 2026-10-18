import {createInterface} from 'node:readline/promises';import {stdin,stdout} from 'node:process';import {readFile,writeFile} from 'node:fs/promises';import {randomBytes,scryptSync} from 'node:crypto';
if(Number(process.versions.node.split('.')[0])!==24){console.error('Please install Node.js 24 LTS, then run setup again.');process.exit(1);}
const rl=createInterface({input:stdin,output:stdout});
try{let existing='';try{existing=await readFile('.env','utf8');}catch{}if(existing){const answer=await rl.question('A .env file already exists. Replace it and change the admin password? Type YES to continue: ');if(answer!=='YES'){console.log('Kept your existing settings.');process.exit(0);}}
console.log('\nFxMyRide setup. Your password is visible while typing in this terminal. Do not share it.\n');
let password='';while(password.length<12){password=await rl.question('Choose an admin password (at least 12 characters): ');if(password.length<12)console.log('Please use at least 12 characters.');}
if(await rl.question('Type it again: ')!==password)throw Error('Passwords did not match. Please run setup again.');
const salt=randomBytes(16).toString('hex');const hash=scryptSync(password,salt,64).toString('hex');const secret=randomBytes(48).toString('hex');
let template=existing||await readFile('.env.example','utf8');const set=(key,value)=>{const re=new RegExp('^'+key+'=.*$','m');template=re.test(template)?template.replace(re,key+'='+value):template+'\n'+key+'='+value;};set('ADMIN_PASSWORD_HASH',salt+':'+hash);set('SESSION_SECRET',secret);
await writeFile('.env',template,{mode:0o600});console.log('\nSetup complete. Run npm start, then open http://localhost:3000.\nAdmin: http://localhost:3000/admin\nUse the password you just chose.');
}catch(e){console.error(e.message);process.exitCode=1;}finally{rl.close();}
