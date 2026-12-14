import {documentImportLimit,importToolboxDocument} from './document-import.ts';
import {exportDocumentWord} from './document-export.ts';import {requestBudget} from './request-budget.ts';
import {readDocumentSource} from './document-source.ts';
import {Router,raw} from 'express';import {z} from 'zod';import type pg from 'pg';import {pool,tx,uid,audit} from './db.ts';import {access,operationAllowed,canManage,requireThat,type CrudAction} from './auth.ts';import {documentBody} from '../shared/toolbox-document.ts';import {cleanDocument,documentPrint} from './document-content.ts';
export const toolboxDocuments=Router();const base='/projects/:project/toolbox-documents',folder=base+'/folders';const uuid=z.uuid();
export async function documentAccess(user:string,project:string,action:CrudAction='read',c:pg.Pool|pg.PoolClient=pool){const a=await access(user,project,c);requireThat(operationAllowed(a,'$data','read')&&operationAllowed(a,'$data',action));if(action!=='read')requireThat(a.lifecycle==='active'&&a.workspace_lifecycle==='active',409,'项目不可编辑');return a}
const owner=(a:any)=>canManage(a);
async function targetFolder(c:any,a:any,id:string|null,user:string,owned=false){if(!id)return;const r=(await c.query('SELECT * FROM toolbox_document_folders WHERE id=$1 AND project_id=$2 FOR SHARE',[id,a.id])).rows[0];requireThat(r&&(!owned||owner(a)||r.created_by===user),404,'文件夹不存在或无权限');}
async function row(c:any,a:any,id:string,user:string){const r=(await c.query('SELECT * FROM toolbox_documents WHERE id=$1 AND project_id=$2',[id,a.id])).rows[0];requireThat(r&&(owner(a)||r.created_by===user),404,'文档不存在或无权限');return r}
toolboxDocuments.get(base+'/printers',async(req,res)=>{
 const a=await documentAccess(req.user.id,uuid.parse(req.params.project));
 requireThat(owner(a)||a.can_export,403,'当前账号没有打印权限');
 res.json(await printers());
});
toolboxDocuments.get(base,async(req,res)=>{const a=await documentAccess(req.user.id,uuid.parse(req.params.project));const args=[a.id,owner(a),req.user.id];const [folders,documents]=await Promise.all([pool.query('SELECT id,parent_id,name,version,created_by FROM toolbox_document_folders WHERE project_id=$1 ORDER BY name',[a.id]),pool.query('SELECT id,folder_id,name,version,updated_at FROM toolbox_documents WHERE project_id=$1 AND ($2 OR created_by=$3) ORDER BY updated_at DESC',args)]);res.json({folders:folders.rows.map(f=>({...f,can_edit:owner(a)||f.created_by===req.user.id})),documents:documents.rows,permissions:{create:operationAllowed(a,'$data','create')&&a.lifecycle==='active'&&a.workspace_lifecycle==='active',update:operationAllowed(a,'$data','update')&&a.lifecycle==='active'&&a.workspace_lifecycle==='active',delete:operationAllowed(a,'$data','delete')&&a.lifecycle==='active'&&a.workspace_lifecycle==='active',export:owner(a)||a.can_export}})});
toolboxDocuments.post(folder,async(req,res)=>{const b=z.object({name:z.string().trim().min(1).max(120),parent_id:uuid.nullable().default(null)}).strict().parse(req.body);res.json(await tx(async c=>{const a=await documentAccess(req.user.id,uuid.parse(req.params.project),'create',c);await c.query('SELECT id FROM projects WHERE id=$1 FOR UPDATE',[a.id]);await targetFolder(c,a,b.parent_id,req.user.id);if(b.parent_id){const depth=await c.query('WITH RECURSIVE chain AS (SELECT id,parent_id,1 AS n FROM toolbox_document_folders WHERE id=$1 UNION ALL SELECT f.id,f.parent_id,c.n+1 FROM toolbox_document_folders f JOIN chain c ON c.parent_id=f.id WHERE c.n<21) SELECT max(n) AS n FROM chain',[b.parent_id]);requireThat(depth.rows[0].n<20,400,'文件夹最多20层');}const id=uid();await c.query('INSERT INTO toolbox_document_folders(id,project_id,parent_id,name,created_by) VALUES($1,$2,$3,$4,$5)',[id,a.id,b.parent_id,b.name,req.user.id]);await audit(c,a.workspace_id,req.user.id,'document.folder.create',id,{name:b.name});return {id,version:1}}))});
toolboxDocuments.put(folder+'/:folder',async(req,res)=>{const b=z.object({name:z.string().trim().min(1).max(120),version:z.number().int().positive()}).strict().parse(req.body);res.json(await tx(async c=>{const a=await documentAccess(req.user.id,uuid.parse(req.params.project),'update',c);await targetFolder(c,a,uuid.parse(req.params.folder),req.user.id,true);const r=await c.query('UPDATE toolbox_document_folders SET name=$3,version=version+1,updated_at=now() WHERE id=$1 AND project_id=$2 AND version=$4 RETURNING id,version',[req.params.folder,a.id,b.name,b.version]);requireThat(r.rowCount,409,'文件夹已更新，请刷新');await audit(c,a.workspace_id,req.user.id,'document.folder.rename',String(req.params.folder),{name:b.name});return r.rows[0]}))});
toolboxDocuments.delete(folder+'/:folder',async(req,res)=>{const version=z.number().int().positive().parse(req.body.version);await tx(async c=>{const a=await documentAccess(req.user.id,uuid.parse(req.params.project),'delete',c);await c.query('SELECT id FROM projects WHERE id=$1 FOR UPDATE',[a.id]);await targetFolder(c,a,uuid.parse(req.params.folder),req.user.id,true);const children=await c.query('SELECT 1 FROM toolbox_documents WHERE folder_id=$1 UNION ALL SELECT 1 FROM toolbox_document_folders WHERE parent_id=$1',[req.params.folder]);requireThat(!children.rowCount,409,'请先移出或删除文件夹内的文档和子文件夹');const r=await c.query('DELETE FROM toolbox_document_folders WHERE id=$1 AND project_id=$2 AND version=$3',[req.params.folder,a.id,version]);requireThat(r.rowCount,409,'文件夹已更新，请刷新');await audit(c,a.workspace_id,req.user.id,'document.folder.delete',String(req.params.folder),{})});res.json({ok:true})});
toolboxDocuments.get(base+'/source/:table',async(req,res)=>{await documentAccess(req.user.id,uuid.parse(req.params.project));res.json(await readDocumentSource(req,uuid.parse(req.params.project),uuid.parse(req.params.table)))});
toolboxDocuments.get(base+'/:document',async(req,res)=>{const a=await documentAccess(req.user.id,uuid.parse(req.params.project));res.json(await row(pool,a,uuid.parse(req.params.document),req.user.id))});
for(const method of ['post','put'] as const)toolboxDocuments[method](base+(method==='put'?'/:document':''),async(req,res)=>{const b=documentBody.parse(req.body);res.json(await tx(async c=>{const a=await documentAccess(req.user.id,uuid.parse(req.params.project),method==='post'?'create':'update',c);await targetFolder(c,a,b.folder_id,req.user.id);const content=cleanDocument(b.content);let r;if(method==='put'){requireThat(b.version,400,'缺少文档版本');await row(c,a,uuid.parse(req.params.document),req.user.id);r=(await c.query('UPDATE toolbox_documents SET name=$3,folder_id=$4,content=$5,page=$6,univer=$8,version=version+1,updated_at=now() WHERE id=$1 AND project_id=$2 AND version=$7 RETURNING id,version',[req.params.document,a.id,b.name,b.folder_id,content,b.page,b.version,b.univer??null])).rows[0];requireThat(r,409,'文档已被更新，请重新打开后再保存')}else{r={id:uid(),version:1};await c.query('INSERT INTO toolbox_documents(id,project_id,folder_id,name,content,page,created_by,univer) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[r.id,a.id,b.folder_id,b.name,content,b.page,req.user.id,b.univer??null]);}await audit(c,a.workspace_id,req.user.id,'document.'+(method==='post'?'create':'update'),r.id,{name:b.name,version:r.version});return {...r,content}}))});
toolboxDocuments.delete(base+'/:document',async(req,res)=>{await tx(async c=>{const a=await documentAccess(req.user.id,uuid.parse(req.params.project),'delete',c);await row(c,a,uuid.parse(req.params.document),req.user.id);const r=await c.query('DELETE FROM toolbox_documents WHERE id=$1 AND project_id=$2 AND version=$3',[req.params.document,a.id,z.number().int().positive().parse(req.body.version)]);requireThat(r.rowCount,409,'文档已被更新，请重新打开');await audit(c,a.workspace_id,req.user.id,'document.delete',String(req.params.document),{})});res.json({ok:true})});
toolboxDocuments.post(base+'/import',requestBudget(4,1),async(req,res,next)=>{
  await documentAccess(req.user.id,uuid.parse(req.params.project),'create');
  next();
},raw({type:'application/octet-stream',limit:documentImportLimit,inflate:false}),async(req,res)=>{
  const input=Buffer.isBuffer(req.body)?{format:z.enum(['doc','docx','ofd']).parse(req.headers['x-document-format']),base64:''}:z.object({format:z.enum(['doc','docx','ofd']),base64:z.string().min(4).max(Math.ceil(documentImportLimit/3)*4).regex(/^[A-Za-z0-9+/]+={0,2}$/)}).strict().parse(req.body);
  let content:string;
  try{content=await importToolboxDocument(Buffer.isBuffer(req.body)?req.body:Buffer.from(input.base64,'base64'),input.format);}
  catch(error){
    if(error instanceof Error&&'status' in error)throw error;
    requireThat(false,400,'无法读取此文件，请确认文档格式正确且未加密');
    return;
  }
  res.json({content});
});
const exportBody=documentBody.extend({content:z.string().max(documentImportLimit)});
toolboxDocuments.post(base+'/print/preview',async(req,res)=>{const a=await documentAccess(req.user.id,uuid.parse(req.params.project));requireThat(owner(a)||a.can_export,403,'当前账号没有导出权限');const b=exportBody.parse(req.body);await audit(pool,a.workspace_id,req.user.id,'document.print',a.id,{name:b.name});res.json({html:documentPrint(b.content,b.page,b.name,new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Helsinki'}).format(new Date()))})});

toolboxDocuments.post(base+'/:document/move',async(req,res)=>{const b=z.object({folder_id:uuid.nullable(),version:z.number().int().positive()}).strict().parse(req.body);res.json(await tx(async c=>{const a=await documentAccess(req.user.id,uuid.parse(req.params.project),'update',c),current=await row(c,a,uuid.parse(req.params.document),req.user.id);await targetFolder(c,a,b.folder_id,req.user.id);const r=await c.query('UPDATE toolbox_documents SET folder_id=$3,version=version+1,updated_at=now() WHERE id=$1 AND project_id=$2 AND version=$4 RETURNING id,folder_id,version',[current.id,a.id,b.folder_id,b.version]);requireThat(r.rowCount,409,'文档已被更新，请重新打开后再移动');await audit(c,a.workspace_id,req.user.id,'document.move',current.id,{name:current.name,from:current.folder_id,to:b.folder_id});return r.rows[0]}))});
toolboxDocuments.post(base+'/export/word',requestBudget(4,1),async(req,res)=>{const a=await documentAccess(req.user.id,uuid.parse(req.params.project));requireThat(owner(a)||a.can_export,403,'当前账号没有导出权限');const b=exportBody.parse(req.body),bytes=await exportDocumentWord(b);requireThat(bytes.length<=documentImportLimit,400,'Word文件过大，请减少图片或分拆文档');await audit(pool,a.workspace_id,req.user.id,'document.export',a.id,{name:b.name,format:'docx'});if(req.headers.accept==='application/octet-stream'){res.type('application/octet-stream').send(bytes);return}res.json({base64:bytes.toString('base64'),mime:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'})});

import {fileName,folder as outputFolder,formats,printers,renderFile,saveFile,submitPrint} from './document-output.ts';
const outputRequest=z.discriminatedUnion('action',[
 exportBody.extend({action:z.literal('save'),name:fileName,format:formats,version:z.string().optional()}),
 exportBody.extend({action:z.literal('print'),printer:z.string().min(1),copies:z.number().int().min(1).max(100)})
]);
toolboxDocuments.post(base+'/output',requestBudget(3,1),async(req,res)=>{
 const project=uuid.parse(req.params.project);
 const check=async()=>{
  const a=await documentAccess(req.user.id,project);
  requireThat(owner(a)||a.can_export,403,'当前账号没有导出权限');
  return a;
 };
 await check();
 const b=outputRequest.parse(req.body);
 const bytes=await renderFile({name:b.name,page:b.page,content:b.content,folder_id:null},b.action==='print'?'pdf':b.format);
 requireThat(bytes.length<=documentImportLimit,400,'输出文件超过 500 MB');
 const a=await check();
 if(b.action==='print'){
  const job=await submitPrint(bytes,b.printer,b.copies);
  await audit(pool,a.workspace_id,req.user.id,'document.print.submit',project,{printer:b.printer,copies:b.copies,job});
  res.json({job});return;
 }
 const filename=b.name+'.'+b.format;
 const directory=outputFolder(req.user.id,project);
 const version=await saveFile(directory,filename,bytes,b.version);
 await audit(pool,a.workspace_id,req.user.id,'document.file.save',project,{filename,bytes:bytes.length});
 res.json({version,filename,location:[req.user.id,project,filename].join('/')});
});
