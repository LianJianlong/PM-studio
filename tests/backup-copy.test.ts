import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,readdir,stat,symlink,rm} from 'node:fs/promises';import os from 'node:os';import path from 'node:path';
import {copyVerifiedBackup,backupDigest} from '../server/backup-copy.ts';
test('secondary archive is byte-verified, private, atomic and never replaces an existing file',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'studio-copy-'));try{
 const directory=path.join(root,'secondary');await mkdir(directory);const source=path.join(root,'project-studio-2026-11-27T00-00-00-1.dump');await writeFile(source,Buffer.from('QA archive\0payload'));
 const result=await copyVerifiedBackup(source,directory);assert.equal(result.sha256,await backupDigest(source));assert.deepEqual(await readFile(result.filename),await readFile(source));assert.equal((await copyVerifiedBackup(source,directory)).sha256,result.sha256);if(process.platform!=='win32')assert.equal((await stat(result.filename)).mode&0o777,0o600);
 await writeFile(source,'changed');await assert.rejects(copyVerifiedBackup(source,directory));assert.equal((await readFile(result.filename)).toString(),'QA archive\0payload');assert.deepEqual(await readdir(directory),[path.basename(source)]);
 await assert.rejects(copyVerifiedBackup(source,root));const alias=path.join(root,'project-studio-2026-11-27T00-00-00-2.dump');await symlink(source,alias);await assert.rejects(copyVerifiedBackup(alias,directory));
 }finally{await rm(root,{recursive:true,force:true});}
});
