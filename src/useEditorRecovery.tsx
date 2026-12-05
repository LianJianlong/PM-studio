import {useEffect,useRef,useState} from 'react';

type Draft={key:string;scope:string;updated:number;data:any};
let database:Promise<IDBDatabase>|undefined;
function db(){return database??=new Promise<IDBDatabase>((resolve,reject)=>{
 const request=indexedDB.open('project-studio-editor-recovery',1);
 request.onupgradeneeded=()=>request.result.createObjectStore('drafts',{keyPath:'key'});
 request.onsuccess=()=>resolve(request.result);request.onerror=()=>{database=undefined;reject(request.error)};
})}
async function transaction<T>(mode:IDBTransactionMode,run:(store:IDBObjectStore)=>IDBRequest<T>):Promise<T>{
 const connection=await db();return new Promise((resolve,reject)=>{
  const tx=connection.transaction('drafts',mode),request=run(tx.objectStore('drafts'));
  tx.oncomplete=()=>resolve(request.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
 });
}
// IndexedDB stores full snapshots, including native document data; no 1MB truncation.
export default function useEditorRecovery(scope:string,dirty:boolean,snapshot:()=>any){
 const latest=useRef({dirty,snapshot});latest.current={dirty,snapshot};
 const key=useRef(scope+':'+crypto.randomUUID()),last=useRef(''),queue=useRef(Promise.resolve());
 const [drafts,setDrafts]=useState<Draft[]>([]),[error,setError]=useState(''),[cached,setCached]=useState(false);
 const alive=useRef(true);
 const fail=()=>{if(alive.current)setError('本机恢复缓存失败，请立即手动保存或导出。')};
 function capture(){
  if(!latest.current.dirty)return;
  let serialized:string;try{serialized=JSON.stringify(latest.current.snapshot())}catch{fail();return}if(serialized===last.current)return;
  last.current=serialized;const row:Draft={key:key.current,scope,updated:Date.now(),data:JSON.parse(serialized)};
  queue.current=queue.current.then(async()=>{await transaction('readwrite',s=>s.put(row));if(alive.current){setCached(true);setError('')}}).catch(()=>{last.current='';fail()});
 }
 function detach(){capture();key.current=scope+':'+crypto.randomUUID();last.current='';setCached(false);latest.current.dirty=false}
 function clear(){
  latest.current.dirty=false;
  const old=key.current;key.current=scope+':'+crypto.randomUUID();last.current='';setCached(false);
  queue.current=queue.current.then(async()=>{await transaction('readwrite',s=>s.delete(old))}).catch(fail);
 }
 function discard(row:Draft){queue.current=queue.current.then(async()=>{await transaction('readwrite',s=>s.delete(row.key));if(alive.current)setDrafts(rows=>rows.filter(r=>r.key!==row.key))}).catch(fail)}
 useEffect(()=>{
  alive.current=true;
  void transaction<Draft[]>('readonly',s=>s.getAll()).then(rows=>{if(alive.current)setDrafts(rows.filter(r=>r.scope===scope).sort((a,b)=>b.updated-a.updated))}).catch(fail);
  const timer=setInterval(capture,500),flush=()=>capture();
  window.addEventListener('pagehide',flush);document.addEventListener('visibilitychange',flush);
  return()=>{capture();alive.current=false;clearInterval(timer);window.removeEventListener('pagehide',flush);document.removeEventListener('visibilitychange',flush)};
 },[scope]);
 return {capture,clear,detach,cached,error,panel:(restore:(data:any)=>Promise<void>|void)=><>{error&&<div role="alert">{error}</div>}{drafts.length>0&&<details className="help"><summary>发现 {drafts.length} 份本机恢复副本</summary>{drafts.map(row=><div key={row.key}>{row.data.name||'未命名'} · {new Date(row.updated).toLocaleString()} <button onClick={()=>void restore(row.data)}>恢复为新副本</button><button onClick={()=>{if(confirm('永久删除这份本机恢复副本？'))discard(row)}}>丢弃缓存</button></div>)}</details>}</>};
}
