import {Router} from 'express';import {z} from 'zod';
import {pool} from './db.ts';import {access,canManage} from './auth.ts';import {canReadFullPlan} from './planning-read-access.ts';
import {effectiveActivities} from './effective-activities.ts';import {schedule} from './schedule.ts';import {defaultProjectCalendar} from '../shared/project-calendar.ts';
import {activityAttention,todoAttention,type ProjectAttention} from '../shared/project-attention.ts';
export const projectAttention=Router();
projectAttention.get('/projects/:project/attention',async(req,res)=>{
 const permission=await access(req.user.id,z.uuid().parse(req.params.project));
 const zone=z.string().max(100).default('UTC').refine(v=>{try{new Intl.DateTimeFormat('en',{timeZone:v});return true}catch{return false}},'无效时区').parse(req.query.time_zone);
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const items:ProjectAttention[]=[];let planError=false;
 if(permission.lifecycle!=='active'||permission.workspace_lifecycle!=='active')return res.json({items,overdue:0,behind:0,today,time_zone:zone});
 const todos=(await pool.query('SELECT id,title,due_date::text,done,archived FROM todos WHERE project_id=$1 AND NOT done AND NOT archived AND due_date<$3::date AND (owner_id=$2 OR $4)',[permission.id,req.user.id,today,canManage(permission)])).rows;
 for(const todo of todos){const item=todoAttention(todo,today);if(item)items.push(item)}
 // Aggregate plan dates must not infer rows or columns hidden from the caller.
 if(await canReadFullPlan(permission))try{
  const rows=await effectiveActivities(permission.id),calendar=permission.calendar_config||defaultProjectCalendar;
  const options=(await pool.query('SELECT options FROM project_schedule_options WHERE project_id=$1',[permission.id])).rows[0]?.options||{};
  const current=schedule(rows,calendar,permission.start_date,permission.progress_method,options);
  const base=(await pool.query("SELECT name,snapshot FROM baselines WHERE project_id=$1 ORDER BY (id::text=$2) DESC,created_at DESC,id DESC LIMIT 1",[permission.id,options.baseline_id||''])).rows[0];
  const frozen=base?.snapshot?.calendar_config&&base.snapshot.start_date&&Array.isArray(base.snapshot.activities)?new Map<string,any>(base.snapshot.activities.map((a:any)=>[a.id,a])):new Map<string,any>();
  const binding=(await pool.query('SELECT table_id FROM plan_data_tables WHERE project_id=$1',[permission.id])).rows[0];
  for(const activity of current.activities){const saved=frozen.get(activity.id),useBase=saved&&saved.es!=null&&saved.ef!=null&&Number.isFinite(Number(saved.es))&&Number.isFinite(Number(saved.ef));
   const item=activityAttention(activity,useBase?saved:activity,useBase?base.snapshot.calendar_config:calendar,useBase?base.snapshot.start_date:permission.start_date,today,useBase?'基线：'+base.name:'当前计划');
   if(item)items.push({...item,table_id:binding?.table_id});
  }
 }catch{planError=true}
 items.sort((a,b)=>Number(b.severity==='overdue')-Number(a.severity==='overdue')||b.days_overdue-a.days_overdue||(b.gap_percent||0)-(a.gap_percent||0)||a.title.localeCompare(b.title));
 res.set('Cache-Control','no-store').json({today,time_zone:zone,overdue:items.filter(i=>i.severity==='overdue').length,behind:items.filter(i=>i.severity==='behind').length,items:items.slice(0,200),truncated:items.length>200,plan_error:planError});
});
