import {createReadStream} from 'node:fs';
import {constants} from 'node:fs';
import {copyFile,chmod,lstat,link,unlink} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import path from 'node:path';
export async function backupDigest(file:string){const hash=createHash('sha256');for await(const chunk of createReadStream(file))hash.update(chunk);return hash.digest('hex');}
export async function copyVerifiedBackup(source:string,directory:string){
 const name=path.basename(source);
 if(!/^project-studio-[0-9TZ.:-]+-\d+\.dump$/.test(name))throw Error('Invalid backup filename');
 const info=await lstat(source);if(!info.isFile()||info.isSymbolicLink()||!info.size)throw Error('Backup source must be a nonempty regular file');
 const target=path.join(directory,name);if(path.resolve(target)===path.resolve(source))throw Error('Backup copy requires a different directory');
 const temporary=target+'.partial-'+randomUUID();
 try{
  await copyFile(source,temporary,constants.COPYFILE_EXCL);await chmod(temporary,0o600);
  const [digest,actual]=await Promise.all([backupDigest(source),backupDigest(temporary)]);
  if(digest!==actual||(await lstat(temporary)).size!==info.size)throw Error('Backup copy checksum mismatch');
  // Atomic publication without replacing an existing file or following a symlink.
  try{await link(temporary,target)}catch(e:any){
   if(e.code!=='EEXIST')throw e;
   const existing=await lstat(target);
   if(!existing.isFile()||existing.isSymbolicLink()||existing.size!==info.size||await backupDigest(target)!==digest)throw Error('Existing backup differs; refusing to replace it');
   await chmod(target,0o600);
  }
  await unlink(temporary);
  return {filename:target,bytes:info.size,sha256:digest};
 }catch(e){await unlink(temporary).catch(()=>{});throw e;}
}
