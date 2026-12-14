import {test} from 'node:test';import assert from 'node:assert/strict';
import {activityAttention,todoAttention} from '../shared/project-attention';import type {ProjectCalendar} from '../shared/project-calendar';
const calendar:ProjectCalendar={name:'Weekdays',week:[[],[['09:00','17:00']],[['09:00','17:00']],[['09:00','17:00']],[['09:00','17:00']],[['09:00','17:00']],[]],exceptions:{},hours_per_day:8,hours_per_week:40,hours_per_month:160,hours_per_year:1920};
const task={id:'a',code:'A1',name:'Fictional task',progress:50},reference={es:9/24,ef:4+17/24};
test('calendar progress flags a gap before finish, but not a task ahead of plan',()=>{
 const row=activityAttention(task,reference,calendar,'2026-11-02','2026-11-06','current')!;
 assert.equal(row.severity,'behind');assert.equal(row.expected_percent,80);assert.equal(row.gap_percent,30);assert.equal(row.days_overdue,0);
 assert.equal(activityAttention({...task,progress:80},reference,calendar,'2026-11-02','2026-11-06','current'),null);
});
test('overdue supersedes lag; completed work clears both alerts',()=>{
 const row=activityAttention(task,reference,calendar,'2026-11-02','2026-11-07','baseline')!;
 assert.equal(row.severity,'overdue');assert.equal(row.days_overdue,1);assert.equal(row.expected_percent,100);assert.equal(row.basis,'baseline');
 assert.equal(activityAttention({...task,progress:100},reference,calendar,'2026-11-02','2026-11-07','baseline'),null);
});
test('holiday and weekend time does not create fictitious expected work',()=>{
 const c={...calendar,exceptions:{'2026-11-04':[]}};
 assert.equal(activityAttention(task,reference,c,'2026-11-02','2026-11-05','current'),null);
 const spanning={es:4+9/24,ef:7+17/24};
 assert.equal(activityAttention(task,spanning,calendar,'2026-11-02','2026-11-08','current'),null);
});
test('missing reference dates and future milestones do not alarm',()=>{
 assert.equal(activityAttention(task,{es:null,ef:null},calendar,'2026-11-02','2026-11-09','current'),null);
 assert.equal(activityAttention(task,{es:7+9/24,ef:7+9/24},calendar,'2026-11-02','2026-11-08','current'),null);
});
test('todo is overdue only after deadline, never if completed or archived',()=>{
 const todo={id:'t',title:'Fictional item',due_date:'2026-11-06',done:false,archived:false};
 assert.equal(todoAttention(todo,'2026-11-06'),null);assert.equal(todoAttention(todo,'2026-11-07')?.days_overdue,1);
 assert.equal(todoAttention({...todo,done:true},'2026-11-07'),null);assert.equal(todoAttention({...todo,archived:true},'2026-11-07'),null);
});
