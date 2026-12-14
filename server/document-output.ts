import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdir,mkdtemp,writeFile,readFile,readdir,rm,rename,stat,link,access} from 'node:fs/promises';
import {homedir,tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import JSZip from 'jszip';
import {z} from 'zod';
import {HttpError,requireThat} from './auth.ts';
import {documentPrint} from './document-content.ts';
import {exportDocumentWord} from './document-export.ts';
import type {StudioDocument} from '../shared/toolbox-document.ts';

const execute=promisify(execFile);
const tools=join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/bin/override');
const root=process.env.STUDIO_DOCUMENT_DIR||join(homedir(),'Documents','Project Studio Documents');
export const formats=z.enum(['docx','doc','pdf','ofd','html']);
type Format=z.infer<typeof formats>;
export const fileName=z.string().trim().min(1).max(120).regex(/^[^.\\/:*?"<>|\x00-\x1f][^\\/:*?"<>|\x00-\x1f]*$/u,'文件名包含无效字符');
export function folder(user:string,project:string){
 return join(root,z.uuid().parse(user),z.uuid().parse(project));
}
export async function printers(){
 try{
  const {stdout}=await execute('/usr/bin/lpstat',['-e'],{timeout:8000});
  return stdout.split(/\r?\n/).filter(name=>/^[\w.-]+$/.test(name));
 }catch{throw new HttpError(503,'服务器打印服务不可用')}
}
async function convert(directory:string,format:'pdf'|'doc'){
 const binary=process.env.STUDIO_SOFFICE||join(tools,'soffice');
 try{
  const executable=await access(binary).then(()=>binary,()=>'/Applications/LibreOffice.app/Contents/MacOS/soffice');
  await execute(executable,['-env:UserInstallation='+pathToFileURL(join(directory,'profile')).href,'--headless','--convert-to',format,'--outdir',directory,join(directory,'document.docx')],{timeout:120000});
  const data=await readFile(join(directory,'document.'+format));
  requireThat(data.subarray(0,4).equals(Buffer.from(format==='pdf'?'25504446':'d0cf11e0','hex')),500,'文档转换结果异常');
  return data;
 }catch{throw new HttpError(503,'服务器文档转换失败，请检查 LibreOffice 服务')}
}
async function ofd(directory:string,landscape:boolean){
 const zip=new JSZip();
 try{
  await execute(process.env.STUDIO_PDFTOPPM||join(tools,'pdftoppm'),['-r','150','-png',join(directory,'document.pdf'),join(directory,'page')],{timeout:120000});
 }catch{throw new HttpError(503,'服务器 OFD 转换失败，请检查 Poppler 服务')}
 const files=(await readdir(directory)).filter(name=>/^page-\d+\.png$/.test(name)).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
 requireThat(files.length>0,500,'OFD 缺少页面');
 const [w,h]=landscape?[297,210]:[210,297];
 const xml=(path:string,tag:string,content:string,attrs='')=>zip.file(path,`<?xml version="1.0" encoding="UTF-8"?><ofd:${tag} xmlns:ofd="http://www.ofdspec.org/2016" ${attrs}>${content}</ofd:${tag}>`);
 xml('OFD.xml','OFD',`<ofd:DocBody><ofd:DocInfo><ofd:DocID>${randomUUID().replaceAll('-','')}</ofd:DocID></ofd:DocInfo><ofd:DocRoot>Doc_0/Document.xml</ofd:DocRoot></ofd:DocBody>`,'Version="1.0" DocType="OFD"');
 const pages=[],resources=[];
 for(const [index,name] of files.entries()){
  const id=index*4+1;
  pages.push(`<ofd:Page ID="${id}" BaseLoc="Pages/Page_${index}/Content.xml"/>`);
  resources.push(`<ofd:MultiMedia ID="${id+1}" Type="Image" Format="PNG"><ofd:MediaFile>${name}</ofd:MediaFile></ofd:MultiMedia>`);
  zip.file('Doc_0/Res/'+name,await readFile(join(directory,name)));
  xml(`Doc_0/Pages/Page_${index}/Content.xml`,'Page',`<ofd:Content><ofd:Layer ID="${id+2}"><ofd:ImageObject ID="${id+3}" ResourceID="${id+1}" Boundary="0 0 ${w} ${h}" CTM="${w} 0 0 ${h} 0 0"/></ofd:Layer></ofd:Content>`);
 }
 xml('Doc_0/DocumentRes.xml','Res','<ofd:MultiMedias>'+resources.join('')+'</ofd:MultiMedias>','BaseLoc="Res"');
 xml('Doc_0/Document.xml','Document',`<ofd:CommonData><ofd:MaxUnitID>${files.length*4}</ofd:MaxUnitID><ofd:PageArea><ofd:PhysicalBox>0 0 ${w} ${h}</ofd:PhysicalBox></ofd:PageArea><ofd:DocumentRes>DocumentRes.xml</ofd:DocumentRes></ofd:CommonData><ofd:Pages>${pages.join('')}</ofd:Pages>`);
 return zip.generateAsync({type:'nodebuffer'});
}
export async function renderFile(doc:StudioDocument,format:Format){
 if(format==='html')return Buffer.from(documentPrint(doc.content,doc.page,doc.name,new Date().toISOString()));
 const bytes=await exportDocumentWord(doc);
 if(format==='docx')return bytes;
 const dir=await mkdtemp(join(tmpdir(),'studio-render-'));
 try{
  await writeFile(join(dir,'document.docx'),bytes,{mode:0o600});
  const converted=await convert(dir,format==='doc'?'doc':'pdf');
  return format==='ofd'?await ofd(dir,doc.page.orientation==='landscape'):converted;
 }finally{await rm(dir,{recursive:true,force:true})}
}
export async function submitPrint(data:Buffer,printer:string,copies:number){
 requireThat((await printers()).includes(printer),400,'打印机不可用，请重新选择');
 const dir=await mkdtemp(join(tmpdir(),'studio-print-'));
 try{
  const path=join(dir,'document.pdf');
  await writeFile(path,data,{mode:0o600});
  const result=await execute('/usr/bin/lp',['-d',printer,'-n',String(copies),path],{timeout:30000});
  return result.stdout.trim();
 }catch{throw new HttpError(503,'无法确认打印任务，请先检查服务器打印队列')}
 finally{await rm(dir,{recursive:true,force:true})}
}
async function writeVersion(directory:string,name:string,data:Buffer,version?:string){
 await mkdir(directory,{recursive:true,mode:0o700});
 const path=join(directory,name),temp=join(directory,'.'+randomUUID());
 const current=async()=>{const info=await stat(path);return info.ino+'-'+info.mtimeMs};
 try{
  await writeFile(temp,data,{mode:0o600,flag:'wx'});
  if(version){
   requireThat(await current()===version,409,'服务器文件已变更，请另存为新文件');
   await rename(temp,path);
  }else await link(temp,path);
  return await current();
 }catch(error:any){
  if(error.code==='EEXIST')throw new HttpError(409,'同名文件已存在，请另存为其他名称');
  if(error.code==='ENOENT')throw new HttpError(409,'原文件已移走，请另存为新文件');
  throw error;
 }finally{await rm(temp,{force:true})}
}

const saving=new Set<string>();
export async function saveFile(directory:string,name:string,data:Buffer,version?:string){
 const key=join(directory,name).normalize('NFC').toLowerCase();
 requireThat(!saving.has(key),409,'文件正在保存，请稍后重试');
 saving.add(key);
 try{return await writeVersion(directory,name,data,version)}
 finally{saving.delete(key)}
}
