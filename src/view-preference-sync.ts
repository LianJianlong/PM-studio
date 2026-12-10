const versions=new Map<string,number>(),pending=new Map<string,{value:any;timer:ReturnType<typeof setTimeout>}>();let activeUser='',hydratedUser='',generation=0,dirty=new Set<string>();
export const hasHydratedViewPreferences=(user:string)=>hydratedUser===user;
export const hasRemoteViewPreference=(key:string)=>versions.has(key);
const writes=new Map<string,Promise<void>>();
const dirtyKey=()=>`project-studio:preference-unsynced:v1:${activeUser}`;
const persistDirty=()=>{try{localStorage.setItem(dirtyKey(),JSON.stringify([...dirty]))}catch{}};
const event=(error='')=>window.dispatchEvent(new CustomEvent('project-studio:preference-sync-status',{detail:{error}}));
async function request(method='GET',body?:any){const r=await fetch('/api/me/view-preferences',{method,credentials:'same-origin',headers:body?{'content-type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});const data=await r.json();if(!r.ok)throw Error(data.error||'偏好同步失败，本机设置仍然有效');return data}
export async function hydrateViewPreferences(user:string){activeUser=user;hydratedUser='';try{dirty=new Set(JSON.parse(localStorage.getItem(dirtyKey())||'[]'))}catch{dirty=new Set()}const epoch=++generation;try{const rows=await request();if(epoch!==generation)return;for(const r of rows){versions.set(r.key,r.version);if(!pending.has(r.key)&&!dirty.has(r.key))localStorage.setItem(r.key,JSON.stringify(r.value))}hydratedUser=user;window.dispatchEvent(new CustomEvent('project-studio:preferences-synced'));event(dirty.size?'仍有未同步的本机偏好，请调整后重试同步':'')}catch(e:any){if(epoch===generation)event(e instanceof TypeError?'网络不可用，偏好已保留在本机':e.message)}}
export function stopPreferenceSync(){generation++;activeUser='';hydratedUser='';for(const p of pending.values())clearTimeout(p.timer);pending.clear();versions.clear()}
export function saveSyncedPreference(key:string,value:any){
 localStorage.setItem(key,JSON.stringify(value));
 if(key.split(':')[3]!==activeUser)return;
 dirty.add(key);persistDirty();
 const previous=pending.get(key);if(previous)clearTimeout(previous.timer);
 const epoch=generation;
 const item={value,timer:setTimeout(()=>{
  const write=(writes.get(key)||Promise.resolve()).catch(()=>{}).then(async()=>{
   if(epoch!==generation||pending.get(key)!==item)return;
   try{
    if(!versions.has(key)){const rows=await request();if(epoch!==generation)return;for(const r of rows)versions.set(r.key,r.version)}
    const result=await request('PUT',{key,value:item.value,version:versions.get(key)||0});
    if(epoch!==generation)return;
    versions.set(key,result.version);
    if(pending.get(key)===item){dirty.delete(key);persistDirty()}
    event();
   }catch(e:any){if(epoch===generation)event(e.message)}
   finally{if(pending.get(key)===item)pending.delete(key)}
  });
  writes.set(key,write);void write.finally(()=>{if(writes.get(key)===write)writes.delete(key)});
 },600)};
 pending.set(key,item);
}
