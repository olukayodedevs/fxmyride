import {config} from '../src/config.mjs';import {makeBackup} from '../src/backup.mjs';
try{console.log('Backup saved: '+await makeBackup(config.dataDir));console.log('Copy this entire folder off the server. Back up .env separately and securely.');}catch(e){console.error(e.message);process.exitCode=1;}
