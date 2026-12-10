import {useState} from 'react';
import {Modal,useApp,useApi,Loading,ErrorBox} from './lib';
import {translateUiValue as ui} from './i18n';
import PermissionMatrix from './PermissionMatrix';
import ProjectRoles from './ProjectRoles';

export default function ObjectPermissions({focus,name,onClose}:{focus:{kind:'department'|'table';id:string};name:string;onClose:()=>void}){
  const {project,tick,canLeave}=useApp();
  const {data:tables,error}=useApi<any[]>(`/projects/${project.id}/tables`,tick);
  const [roles,setRoles]=useState(false);
  async function change(next:boolean){if(await canLeave())setRoles(next);}
  return <Modal title={ui('权限设置')+' · '+name} wide onClose={()=>void canLeave().then(allowed=>{if(allowed)onClose()})}>
    <div className="program-tabs">
      <button className={!roles?'active':''} onClick={()=>void change(false)}>{ui('用户授权')}</button>
      <button className={roles?'active':''} onClick={()=>void change(true)}>{ui('角色授权')}</button>
    </div>
    {error?<ErrorBox message={error}/>:!tables?<Loading/>:roles?<ProjectRoles focus={focus}/>:<PermissionMatrix project={project} tables={tables} focus={focus}/>}
  </Modal>;
}
