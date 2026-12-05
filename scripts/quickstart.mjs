// Docker-only application build: no host npm install required.
import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import path from 'node:path';
const args=process.argv.slice(2),read=name=>args.includes(name)?args[args.indexOf(name)+1]:undefined;
const port=read('--port')||'9090',project=read('--project')||'pm-studio';
if(!/^\d+$/.test(port)||+port<1024||+port>65535||!(/^[a-z0-9][a-z0-9_-]*$/).test(project))throw Error('Use --port 1024..65535 and a lowercase Compose project name.');
process.env.STUDIO_HTTP_PORT=port;
const docker=process.env.DOCKER_BIN||(process.platform==='darwin'&&existsSync('/Applications/Docker.app/Contents/Resources/bin/docker')?'/Applications/Docker.app/Contents/Resources/bin/docker':'docker');
if(docker.includes(path.sep))process.env.PATH=path.dirname(docker)+path.delimiter+(process.env.PATH||'');
function run(cmd,args){const result=spawnSync(cmd,args,{stdio:'inherit',env:process.env});if(result.error)throw result.error;if(result.status!==0)throw Error('Command failed: '+cmd+' (exit '+result.status+')');}
run(docker,['compose','version']);
run(docker,['info','--format','{{.ServerVersion}}']);
if(!existsSync('.env'))run(process.execPath,['scripts/setup-env.mjs']);
run(docker,['compose','-p',project,'up','-d','--build']);
for(let attempt=0;;attempt++){try{const health=await fetch(`http://127.0.0.1:${port}/api/health`);if(health.ok)break}catch{}if(attempt>=59)throw Error('Application not healthy yet; inspect docker compose logs.');await new Promise(r=>setTimeout(r,1000));}
console.log(`Open http://localhost:${port}. Initial passwords: secrets/initial-accounts.txt (private; change after first login).`);
console.log(`Check: docker compose -p ${project} ps. Stop without deleting data: docker compose -p ${project} stop.`);
