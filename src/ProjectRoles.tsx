import PermissionMatrix from './PermissionMatrix';
import {Users,KeyRound} from 'lucide-react';
import PermissionHierarchy from './PermissionHierarchy';
import { translateUiValue as __ui } from "./i18n";
import { useState } from 'react';
import { api, useApi, useApp, PageTitle, Modal, Form, Field, ErrorBox, Loading, Confirm, roles } from './lib';
import { ShieldCheck, Plus } from 'lucide-react';
const defaults = () => ({ role: 'viewer', department_id: null, table_ids: [], hidden_columns: [], row_scope: 'all', can_export: false, crud_permissions: {} });
export default function ProjectRoles({focus}:{focus?:{kind:"department"|"table";id:string}}={}) {
    const { project, tick, reload, notify,canLeave } = useApp();
    const { data, error } = useApi<any[]>(project ? `/projects/${project.id}/roles` : null, tick);
    const [editing, setEditing] = useState<any>(null), [remove, setRemove] = useState<any>(null);
    const [query,setQuery]=useState(""),[target,setTarget]=useState("");
    const members=useApi<any[]>(project?`/projects/${project.id}/members`:null,tick);
    const tables=useApi<any[]>(target&&project?`/projects/${project.id}/tables`:null,tick);
    if (!project)
        return <p>{__ui("请先选择项目")}</p>;
    if (error)
        return <ErrorBox message={__ui(error)}/>;
    if (!data)
        return <Loading />;
    const list=[
      ...["viewer","editor","reviewer","manager"].map((id,i)=>({id,name:__ui(roles[id]),description:["查看授权数据","录入和维护业务数据","审核并确认数据","管理整个项目"][i],builtin:true})),
      ...data
    ];
    const people=(id:string)=>members.data?.filter(m=>(m.project_role_id||m.role)===id)||[];
    const filtered=list.filter(r=>[r.name,r.description,...people(r.id).map(m=>m.name+" "+m.username)].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
    const selected=list.find(r=>r.id===target);
    return <>
    <div className="access-tools">
      <input aria-label="搜索角色或用户" placeholder="搜索角色、说明或用户" value={query} onChange={e=>setQuery(e.target.value)}/>
      <button className="primary" onClick={()=>setEditing({name:"",description:"",grant_config:defaults()})}><Plus size={16}/>创建项目角色</button>
      <small>内置角色可直接分配。编辑自定义角色会同步影响该角色下的所有用户。</small>
    </div>
    {members.error&&<ErrorBox message={members.error}/>}
    <div className="grid-scroll"><table className="data-grid role-list"><thead><tr>
    <th>角色</th><th>已分配用户</th><th>角色说明</th><th>操作</th>
    </tr></thead><tbody>
    {filtered.map(r=>{
      const assigned=people(r.id);
      return <tr key={r.id}>
        <td><div className="role-label"><KeyRound size={17}/><span><strong>{r.name}</strong><small>{r.builtin?"内置":"自定义 · "+__ui(roles[r.grant_config.role])}</small></span></div></td>
        <td>{!members.data?(members.error?"读取失败":"加载中"):!assigned.length?"尚未分配":<div className="role-people">
        {assigned.slice(0,3).map(m=><span key={m.user_id} title={m.username}>{m.name}{m.expires_at&&Date.parse(m.expires_at)<=Date.now()?" · 已到期":""}</span>)}
        <button className="text-button" onClick={()=>setTarget(r.id)}>共 {assigned.length} 人 ›</button></div>}</td>
        <td>{r.description||"—"}</td>
        <td><button onClick={()=>setTarget(r.id)}><Users size={14}/>分配用户</button>
        {!r.builtin&&<> <button onClick={()=>setEditing(r)}>编辑角色</button> <button disabled={r.assigned_count>0} title={r.assigned_count?"先解除用户分配":"删除角色"} onClick={()=>setRemove(r)}>删除</button></>}</td>
      </tr>
    })}
    </tbody></table></div>
    {!filtered.length&&<p>没有匹配的角色或用户</p>}
    {selected&&<Modal wide title={"分配用户 · "+selected.name} onClose={async()=>{if(await canLeave())setTarget("")}}>
      {tables.error?<ErrorBox message={tables.error}/>:!tables.data?<Loading/>:<PermissionMatrix key={project.id+target} project={project} tables={tables.data} targetRole={selected} focus={focus}/>}
    </Modal>}
 {__ui(editing && <RoleEditor focus={focus} key={editing.id || 'new'} value={editing} onClose={() => setEditing(null)} onSave={async (body) => { await api(`/projects/${project.id}/roles${editing.id ? '/' + editing.id : ''}`, editing.id ? 'PUT' : 'POST', { ...body, expected_revision: editing.revision }); setEditing(null); reload(); notify('项目角色已保存'); }}/>)}
 {__ui(remove && <Confirm title={__ui("删除项目角色")} detail={remove.name} onClose={() => setRemove(null)} onConfirm={async () => { await api(`/projects/${project.id}/roles/${remove.id}`, 'DELETE', { expected_revision: remove.revision }); setRemove(null); reload(); notify('项目角色已删除'); }}/>)}
 </>;
}
function RoleEditor({ value, onClose, onSave, focus }: {
    focus?: {kind:"department"|"table";id:string};
    value: any;
    onClose: () => void;
    onSave: (body: any) => Promise<void>;
}) {
    const { context,project,tick } = useApp();
    const {data:tables}=useApi<any[]>(`/projects/${project.id}/tables`,tick);
    const [g, setG] = useState<any>(value.grant_config), [roleName, setRoleName] = useState(value.name), [description, setDescription] = useState(value.description);
    const [departmentSearch,setDepartmentSearch]=useState('');
    const selectedDepartments:string[]=g.department_ids??(g.department_id?[g.department_id]:[]);
    const shownDepartments=context.departments.filter((department:any)=>department.name.toLowerCase().includes(departmentSearch.trim().toLowerCase()));
    function chooseDepartments(next:string[]){
      setG((previous:any)=>({...previous,department_ids:next,department_id:next.length===1?next[0]:null}));
    }
    return <Modal wide title={__ui(value.id ? '编辑项目角色' : '创建项目角色')} onClose={onClose}><Form onClose={onClose} onSubmit={async () => onSave({ name: roleName, description, grant: g })}>
 {value.assigned_count>0 && <p className="note">保存后，{value.assigned_count} 位已分配用户的权限将同步更新。</p>}
 <Field label={__ui("角色名称")}><input name="role_name" required maxLength={120} value={roleName} onChange={e => setRoleName(e.target.value)}/></Field>
 <Field label={__ui("说明")}><textarea name="description" maxLength={1000} value={description} onChange={e => setDescription(e.target.value)}/></Field>
 <Field label={__ui("基础能力")}><select name="base_role" value={g.role} onChange={e => setG({ ...g, role: e.target.value })}>{__ui(['viewer', 'editor', 'reviewer', 'manager'].map(v => <option key={v} value={v}>{__ui(roles[v])}</option>))}</select></Field>
 {__ui(g.role === 'manager' ? <p className="help">{__ui("经理角色管理整个项目，不受数据范围限制。")}</p> : <>
 <fieldset className="role-department-picker"><legend>{__ui("部门范围（可多选）")}</legend>
 <div className="permission-picker-toolbar">
   <input type="search" aria-label={__ui("搜索部门")} placeholder={__ui("搜索部门")} value={departmentSearch} onChange={event=>setDepartmentSearch(event.target.value)}/>
   <span>{selectedDepartments.length?__ui("已选部门")+" "+selectedDepartments.length:__ui("全部部门")}</span>
   <button type="button" disabled={!shownDepartments.length} onClick={()=>chooseDepartments([...new Set([...selectedDepartments,...shownDepartments.map((department:any)=>department.id)])])}>{__ui("勾选当前结果")}</button>
   <button type="button" disabled={!selectedDepartments.length} onClick={()=>chooseDepartments([])}>{__ui("恢复全部部门")}</button>
 </div>
 <div className="department-options">{shownDepartments.map((department:any)=><label className="checkbox-label" key={department.id}>
   <input type="checkbox" checked={selectedDepartments.includes(department.id)} onChange={event=>chooseDepartments(event.target.checked?[...selectedDepartments,department.id]:selectedDepartments.filter(id=>id!==department.id))}/>{department.name}
 </label>)}</div>
 {!shownDepartments.length&&<p className="help">{__ui("没有匹配部门")}</p>}
 </fieldset>
 <Field label={__ui("记录范围")}><select name="row_scope" value={g.row_scope} onChange={e => setG({ ...g, row_scope: e.target.value })}><option value="all">{__ui("全部授权记录")}</option><option value="own">{__ui("仅本人录入")}</option></select></Field>
 {__ui(['$data', '$files'].map(scope => <fieldset className="role-quick-grants" key={scope}><legend>{__ui(scope === '$data' ? '业务数据权限' : '文件操作权限')}</legend>{__ui((['read', 'create', 'update', 'delete'] as const).map(action => { const writable = g.role === 'editor'; return <label className="checkbox-label" key={action}><input name={`${scope}_${action}`} type="checkbox" disabled={!writable && action !== 'read'} checked={g.crud_permissions[scope]?.[action] ?? (action === 'read' || writable)} onChange={e => setG({ ...g, crud_permissions: { ...g.crud_permissions, [scope]: { read: true, create: writable, update: writable, delete: writable, ...g.crud_permissions[scope], [action]: e.target.checked } } })}/>{__ui({ read: '查看', create: '新增', update: '修改', delete: '删除' }[action])}</label>; }))}</fieldset>))}
 <PermissionHierarchy project={project} tables={tables||[]} focus={focus} user={{name:roleName,username:roleName}} grant={g} disabled={false} onChange={patch=>setG((previous:any)=>({...previous,...patch}))}/>
 <label className="checkbox-label"><input name="can_export" type="checkbox" checked={g.can_export} onChange={e => setG({ ...g, can_export: e.target.checked })}/>{__ui("允许导出和报表")}</label>
 </>)}
 <p className="help">{__ui("保存后，已分配该角色的用户会立即使用更新后的权限。")}</p>
 </Form></Modal>;
}
