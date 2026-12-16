import {randomBytes} from 'node:crypto';
import {readFileSync,openSync,closeSync,writeFileSync,fsyncSync,renameSync} from 'node:fs';
import type {Request,Response,NextFunction} from 'express';
import {verifyPasswordAsync} from './security.ts';

const dir=process.env.STUDIO_TRIAL_DIR;
const config=dir?JSON.parse(readFileSync(dir+'/config.json','utf8')):null;
const sessions=new Map<string,number>();
export const publicTrial=(req:Request)=>!!config&&req.headers.host===config.host;
export function trialGuard(req:Request,res:Response,next:NextFunction){
 if(!config)return next();
 const token=req.cookies?.studio_session;
 const demo=typeof token==="string"&&token.startsWith("trial.");
 if(!demo)return next();
 res.set('Cache-Control','no-store');
 if(req.method==='GET'&&['/health','/login-appearance'].includes(req.path))return next();
 if(req.method==='POST'&&req.path==='/login')return next();
 if(!publicTrial(req)||!sessions.has(token)||sessions.get(token)!<=Date.now())return res.status(401).json({error:'请先登录'});
 if(req.method==='GET'&&req.path==='/bootstrap')return res.json({trial:true,user:{id:'guest',name:'Guest'},workspaces:[],projects:[],title:config.title,tables:config.tables,used:Buffer.byteLength(readFileSync(dir+'/notes.txt'))});
 // Only the two exact POST routes below continue through the shared origin checks.
 if(req.method==='POST'&&['/logout','/trial-note'].includes(req.path))return next();
 return res.status(403).json({error:'访客仅可查看示例与追加试用内容'});
}
export async function trialLogin(req:Request,res:Response){
 const {username,password}=req.body;
 if(username!=='guest'||!await verifyPasswordAsync(password,config.hash))return res.status(401).json({error:'公开试用仅接受访客账号'});
 for(const [key,expiry] of sessions)if(expiry<=Date.now())sessions.delete(key);
 if(sessions.size>=500)return res.status(429).json({error:'试用人数已满'});
 const token='trial.'+randomBytes(32).toString('hex');
 sessions.set(token,Date.now()+3600000);
 return res.cookie('studio_session',token,{httpOnly:true,secure:true,sameSite:'strict',maxAge:3600000,path:'/'}).json({id:'guest',name:'Guest'});
}
export function trialWrite(req:Request,res:Response,next:NextFunction){
 if(!publicTrial(req)||!sessions.has(req.cookies?.studio_session))return next();
 if(req.method!=='POST'||req.headers.origin!=='https://'+config.host)return res.sendStatus(403);
 if(req.path==='/logout'){sessions.delete(req.cookies.studio_session);return res.clearCookie('studio_session',{path:'/'}).json({ok:true})}
 if(req.path!=='/trial-note')return res.sendStatus(403);
 const value=req.body?.text;
 if(typeof value!=='string'||!value.trim())return res.status(400).json({error:'请填写试用内容'});
 const file=dir+'/notes.txt';
 const previous=readFileSync(file);
 const addition=Buffer.from(value+'\n');
 const used=previous.length+addition.length;
 if(used>1024)return res.status(413).json({error:'累计写入不能超过 1024 字节',used:previous.length});
 const temp=file+'.'+randomBytes(12).toString('hex');
 const fd=openSync(temp,'wx',0o600);
 try{writeFileSync(fd,Buffer.concat([previous,addition]));fsyncSync(fd)}finally{closeSync(fd)}
 renameSync(temp,file);
 return res.json({used});
}
