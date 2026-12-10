import {calendarDate,workingDateMinutes,type ProjectCalendar} from './project-calendar';
export type ProjectAttention={id:string;kind:'todo'|'activity';severity:'overdue'|'behind';title:string;code?:string;due_date:string;days_overdue:number;actual_percent?:number;expected_percent?:number;gap_percent?:number;basis?:string;table_id?:string};
const offset=(start:string,date:string)=>(Date.parse(date+'T00:00:00Z')-Date.parse(start+'T00:00:00Z'))/86400000;
/** Compare confirmed progress against working time completed before the assessment day. */
export function activityAttention(actual:any,reference:any,calendar:ProjectCalendar,start:string,today:string,basis:string):ProjectAttention|null{
 const progress=Number(actual.progress),es=Number(reference.es),ef=Number(reference.ef);
 if(reference.es==null||reference.ef==null||!Number.isFinite(progress)||progress>=100||!Number.isFinite(es)||!Number.isFinite(ef)||ef<es)return null;
 const finish=calendarDate(start,Math.floor(ef+1e-8)),days=Math.max(0,Math.round(offset(finish,today)));
 const slices=workingDateMinutes(calendar,start,es,ef),total=slices.reduce((sum,s)=>sum+s.minutes,0);
 const done=slices.filter(s=>s.date<today).reduce((sum,s)=>sum+s.minutes,0);
 const expected=total?Math.round(done/total*10000)/100:offset(start,today)>ef?100:0;
 const gap=Math.round((expected-progress)*100)/100;
 const row:ProjectAttention={id:actual.id,kind:'activity',severity:days?'overdue':'behind',title:actual.name,code:actual.code,due_date:finish,days_overdue:days,actual_percent:progress,expected_percent:expected,gap_percent:Math.max(0,gap),basis};
 return days||gap>=0.01?row:null;
}
export function todoAttention(todo:any,today:string):ProjectAttention|null{
 if(todo.done||todo.archived||!todo.due_date||todo.due_date>=today)return null;
 return {id:todo.id,kind:'todo',severity:'overdue',title:todo.title,due_date:todo.due_date,days_overdue:Math.round(offset(todo.due_date,today))};
}
