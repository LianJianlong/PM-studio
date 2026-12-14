import type {Request} from 'express';
import {tableAccess,visibleColumns,requireThat} from './auth.ts';
import {readAIEndpoint} from './ai-data-tools.ts';
import {displayValue,isReference} from '../shared/fields.ts';

type SourceRow={values:unknown[]};
type Summarize=(batch:object)=>Promise<string>;

export async function readDocumentSource(req:Request,project:string,table:string,summarize?:Summarize){
 const t=await tableAccess(req.user.id,table);
 requireThat(t.table.project_id===project,403,'来源表不属于当前项目');
 const fields=visibleColumns(t.permission,t.table);
 const columns=fields.map((f:any)=>({id:f.id,name:f.name,type:f.type}));
 let rows:SourceRow[]=[],summary='',length=0,count=0,total:number|undefined;
 const ids=new Set<string>();
 async function flush(){
  if(!summarize||!rows.length)return;
  summary=await summarize({table:t.table.name,columns,previous:summary,rows});
  requireThat(summary.trim(),502,'模型未完成表格分批归纳，请重试');
  rows=[];length=0;
 }
 for(let page=1; ;page++){
  const data=await readAIEndpoint(req,`/tables/${table}/records?page=${page}&pageSize=50&status=approved`);
  total??=Number(data.total);
  requireThat(Number.isSafeInteger(total)&&Number(data.total)===total&&Array.isArray(data.rows),409,'引用表记录数发生变化，请重试');
  for(const record of data.rows){
   requireThat(!ids.has(record.id),409,'引用记录发生变化，请重新生成');
   ids.add(record.id);
   const row={values:fields.map((f:any)=>isReference(f)?(record.references?.[f.id]?.items||[]).map((x:any)=>x.label).join('、'):displayValue(record.data?.[f.id]))};
   const bytes=Buffer.byteLength(JSON.stringify(row));
   if(length+bytes>36000)await flush();
   rows.push(row);length+=bytes;count++;
  }
  if(count===total)break;
  requireThat(count<total&&data.rows.length>0,409,'引用表未读取完整，请重试');
 }
 if(summary)await flush();
 return {table:t.table.name,columns,total,rows,summary,read_count:count,retrieved_at:new Date().toISOString(),scope:summary?'全部授权有效记录分批归纳，精确统计使用聚合查询':'全部授权有效记录'};
}
