import {useEffect,useRef,useState,type SetStateAction} from 'react';
import {hasHydratedViewPreferences,hasRemoteViewPreference,saveSyncedPreference} from './view-preference-sync';

export default function useSyncedColumnOrder(user:string,workspace:string,project:string,table:string,legacyScope:string):[string[],(next:SetStateAction<string[]>)=>void]{
 const key=`project-studio:column-order:v1:${user}:${workspace}:${project}:${table}`;
 const legacyKey=`project-studio:v1:${legacyScope}`;
 function read(storageKey:string):string[]|null{try{const value=JSON.parse(localStorage.getItem(storageKey)||'null');return Array.isArray(value)&&value.every(v=>typeof v==='string')?value:null}catch{return null}}
 const current=useRef({key,value:read(key)||read(legacyKey)||[]});
 if(current.current.key!==key)current.current={key,value:read(key)||read(legacyKey)||[]};
 const [,render]=useState(0);
 useEffect(()=>{
  const hydrate=()=>{
   if(!hasHydratedViewPreferences(user))return;
   const remote=read(key);
   // Migrate an existing local layout only when this account has no remote layout.
   if(!remote&&!hasRemoteViewPreference(key)){
    const legacy=read(legacyKey);
    if(legacy?.length)saveSyncedPreference(key,legacy);
   }
   current.current={key,value:read(key)||[]};render(v=>v+1);
  };
  window.addEventListener('project-studio:preferences-synced',hydrate);
  hydrate();
  return()=>window.removeEventListener('project-studio:preferences-synced',hydrate);
 },[key,user,legacyKey]);
 return [current.current.value,next=>{
  const value=typeof next==='function'?next(current.current.value):next;
  current.current={key,value};saveSyncedPreference(key,value);render(v=>v+1);
 }];
}
