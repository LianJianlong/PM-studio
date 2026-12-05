// Creates fictional data through normal APIs, only in a fresh installation.
// Never run against a business database. Refuses any installation with existing projects.
import fs from 'node:fs/promises';
if(!process.argv.includes('--confirm-demo'))throw Error('Use --confirm-demo only for a fresh, disposable installation.');
const env=Object.fromEntries((await fs.readFile('.env','utf8')).split('\n').filter(l=>l.includes('=')).map(l=>[l.slice(0,l.indexOf('=')),l.slice(l.indexOf('=')+1)]));
const port=process.env.STUDIO_HTTP_PORT||'9090',origin=`http://127.0.0.1:${port}`;let cookie='';
async function call(path,method='GET',body){const r=await fetch(origin+'/api'+path,{method,headers:{'Content-Type':'application/json',cookie},...(body===undefined?{}:{body:JSON.stringify(body)})});if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];const data=await r.json();if(!r.ok)throw Error(method+' '+path+' '+r.status+' '+JSON.stringify(data));return data}
for(let attempt=0;;attempt++){try{if((await fetch(origin+'/api/health')).ok)break}catch{}if(attempt>=59)throw Error('Demo server not healthy');await new Promise(r=>setTimeout(r,1000));}
await call('/login','POST',{username:'superadmin',password:env.SYSTEM_ADMIN_PASSWORD});const boot=await call('/bootstrap');
if(boot.projects.length)throw Error('Existing projects found. Demo seeding refused; use a fresh isolated deployment.');
const workspace=boot.workspaces.find(w=>w.name==='PM studio · 演示工作空间')?.id||(await call('/workspaces','POST',{name:'PM studio · 演示工作空间'})).id;
const project=(await call(`/workspaces/${workspace}/projects`,'POST',{name:'海湾社区医院 · 虚构演示',start_date:'2026-11-02',description:'120床社区医院机电工程；仅用于开源展示，所有人员、计划、金额均为虚构示例。',template_profile:'hospital',use_standard_template:true})).id;
const wbsTable=(await call(`/projects/${project}/planning-tables/wbs`)).table.id;
const activityTable=(await call(`/projects/${project}/plan-table`)).table.id;
async function confirm(table,ids){const rows=(await call(`/tables/${table}/records`)).rows.filter(r=>ids.includes(r.id));await call(`/tables/${table}/confirm-status`,'POST',{status:'approved',records:rows.map(r=>({id:r.id,version:r.version}))})}
const groups=[['01','医院机电工程',null],['01.1','前期与深化设计','01'],['01.2','机电安装','01'],['01.2.1','电气与智能化','01.2'],['01.2.2','暖通与医用气体','01.2'],['01.3','调试与移交','01']],wbs={};
for(const [code,name,parent]of groups){const r=await call(`/tables/${wbsTable}/records`,'POST',{data:{code,name,parent:parent?[wbs[parent]]:[],description:'虚构医院工程示例工作包',owner:'示例项目团队'}});wbs[code]=r.id;await confirm(wbsTable,[r.id])}
const specs=[
 ['ACT-100','施工准备与图纸会审',3,100,'01.1',[]],['ACT-110','机电综合深化设计',5,100,'01.1',['ACT-100']],
 ['ACT-200','桥架与支吊架安装',6,100,'01.2.1',['ACT-110']],['ACT-210','配电柜到货与验收',4,100,'01.2.1',['ACT-110']],
 ['ACT-220','电缆敷设与配电接线',7,65,'01.2.1',['ACT-200','ACT-210']],['ACT-230','弱电网络与安防安装',6,35,'01.2.1',['ACT-200']],
 ['ACT-300','空调风管与水管安装',8,80,'01.2.2',['ACT-110']],['ACT-310','医用气体管道安装',6,50,'01.2.2',['ACT-110']],
 ['ACT-320','空调机组安装与接管',4,20,'01.2.2',['ACT-300']],['ACT-400','机电单系统调试',5,0,'01.3',['ACT-220','ACT-230','ACT-310','ACT-320']],
 ['ACT-410','联合调试与专项验收',3,0,'01.3',['ACT-400']],['ACT-420','竣工资料与移交',2,0,'01.3',['ACT-410']]
],activities={},activityRecords={};
for(const [code,name,duration,progress,group,pred]of specs){const r=await call(`/projects/${project}/activities`,'POST',{code,name,duration,progress,predecessors:pred.map(code=>({id:activities[code],type:'FS',lag:0}))});activities[code]=r.id;const row=(await call(`/tables/${activityTable}/records`)).rows.find(row=>row.data.code===code);activityRecords[code]=row.id;await call(`/records/${row.id}`,'PUT',{version:row.version,data:{wbs:[wbs[group]]}})}
await confirm(activityTable,(await call(`/tables/${activityTable}/records`)).rows.map(r=>r.id));
const resources={};for(const r of [{code:'RES-001',name:'机电安装班组',kind:'human',unit:'人日',rate:'480',capacity:'12'},{code:'RES-002',name:'电气调试工程师',kind:'human',unit:'人日',rate:'800',capacity:'4'},{code:'RES-003',name:'移动升降平台',kind:'equipment',unit:'台日',rate:'350',capacity:'2'},{code:'RES-004',name:'电缆 YJV-5×16',kind:'material',unit:'米/日',rate:'42',capacity:'200'}])resources[r.code]=(await call(`/projects/${project}/resources`,'POST',r)).id;
for(const [code,,,,]of specs){const qty=code.startsWith('ACT-4')?'3':'8';await call(`/activities/${activities[code]}/resources`,'POST',{resource_id:resources[code.startsWith('ACT-4')?'RES-002':'RES-001'],quantity:qty,reason:'虚构示例：每日分配数量×工期×单价'})}
for(const code of ['ACT-200','ACT-300','ACT-320'])await call(`/activities/${activities[code]}/resources`,'POST',{resource_id:resources['RES-003'],quantity:'1',reason:'虚构机械分配'});
await call(`/activities/${activities['ACT-220']}/resources`,'POST',{resource_id:resources['RES-004'],quantity:'100',reason:'虚构材料消耗'});
const tables=await call(`/projects/${project}/tables`);
async function rows(name,values){const table=tables.find(t=>t.name===name);if(!table)throw Error('Missing template table '+name);const columns=(await call(`/tables/${table.id}/records`)).table.columns;const ids=[];for(let i=0;i<values.length;i++){const proposed={name:values[i].name,date:'2026-11-'+String(16+i).padStart(2,'0'),...values[i]},data={};for(const f of columns){if(f.formula||f.computed||f.auto_increment||f.auto_code)continue;if(proposed[f.id]!==undefined)data[f.id]=proposed[f.id];else if(f.id==='code'){data.code='DEMO-'+String(i+1).padStart(3,'0')}else if(f.required){data[f.id]=f.type==='date'?'2026-11-16':f.type==='integer'?i+1:['decimal','number'].includes(f.type)?'0':f.type==='single_select'?f.options?.[0]||'示例':'示例'}}ids.push((await call(`/tables/${table.id}/records`,'POST',{data})).id)}await confirm(table.id,ids);return table.id}
const daily=await rows('施工日报',Array.from({length:6},(_,i)=>({name:`${['电缆桥架安装','配电接线','暖通管道安装','医用气体施工','空调机组安装','弱电系统布线'][i]}日报`,activity:['桥架安装','配电接线','暖通管道','医用气体','空调机组','弱电布线'][i],wbs_ref:[wbs[i<2?'01.2.1':'01.2.2']],activity_ref:[activityRecords[['ACT-200','ACT-220','ACT-300','ACT-310','ACT-320','ACT-230'][i]]],location:['门诊楼1层','住院楼2层','设备机房','手术部','屋顶设备区','弱电机房'][i],weather:'晴',planned:String(80+i*10),actual:String(72+i*9),unit:'米',workers:String(8+i),issues:i===3?'末端接口需与设备供应商确认':'无重大问题',next_plan:'按专业计划推进并完成质量检查'})));
await rows('隐患台账',[{name:'移动平台防护检查',location:'门诊楼1层',finding:'临边作业防护待补齐',risk_level:'中',responsible:'安全员（示例）',due_date:'2026-11-23',closure_state:'整改中'},{name:'临时配电箱复查',location:'设备机房',finding:'完成接地标识与巡检',risk_level:'低',responsible:'电工（示例）',closure_state:'已关闭',closed_date:'2026-11-20'}]);
await rows('质量台账',[{name:'风管保温接缝复验',location:'住院楼2层',finding:'局部接缝需补贴',issue_type:'施工',severity:'一般',responsible:'暖通主管（示例）',closure_state:'待复验',due_date:'2026-11-24'},{name:'桥架跨接接地验收',location:'设备机房',finding:'跨接线检查通过',issue_type:'施工',severity:'一般',closure_state:'已关闭',closed_date:'2026-11-20'}]);
await rows('采购动态',[{name:'配电柜采购',material_name:'低压配电柜',supplier_name:'示例电气设备厂',order_no:'DEMO-PO-001',progress_state:'验收',progress_percent:'100',planned_arrival:'2026-11-12',forecast_arrival:'2026-11-12',risk:'已按计划到场'},{name:'空调机组采购',material_name:'组合式空调机组',supplier_name:'示例暖通设备厂',order_no:'DEMO-PO-002',progress_state:'生产',progress_percent:'75',planned_arrival:'2026-11-25',forecast_arrival:'2026-11-27',risk:'待确认安装就绪日期后再计算进度影响'}]);
await call(`/projects/${project}/plan-summary`,'PUT',{version:0,markdown:'# 海湾社区医院机电工程\n\n> 虚构演示项目，所有数字仅用于体验功能。\n\n## 项目目标\n120床社区医院，完成电气、暖通、医用气体与智能化系统安装及联合调试。\n\n## 管理逻辑\nWBS → 作业与逻辑关系 → 资源分配 → 日报与状态确认 → 费用、进度及报告。\n\n计划费用 = 单价 × 每日分配数量 × 作业工作日。\n\n## 下一步\n完成配电接线，确认空调机组到货与安装条件，组织单系统调试。'});
await call(`/projects/${project}/toolbox-notes`,'POST',{name:'项目例会 · 演示笔记',content:'# 本周项目协调\n\n| 专业 | 当前重点 | 下一步 |\n| --- | --- | --- |\n| 电气 | 配电接线 | 绝缘测试 |\n| 暖通 | 设备就位 | 管道连接 |\n| 医用气体 | 管线安装 | 压力试验 |\n\n所有内容均为虚构示例。'});
await fs.mkdir('secrets',{recursive:true});await fs.writeFile('secrets/demo-manifest.json',JSON.stringify({workspace,project,daily,activityTable,wbsTable,origin},null,2),{mode:0o600});
console.log('Fictional hospital demo created. Local-only manifest: secrets/demo-manifest.json. No personal data imported.');

