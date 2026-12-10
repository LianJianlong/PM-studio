import {AsyncResource} from 'node:async_hooks';
import type {RequestHandler} from 'express';
import {workState,releaseFinished} from './work-tracking.ts';

export function requestBudget(globalLimit=64,perKeyLimit=8,queue=false):RequestHandler {
  let total=0;
  const active=new Map<string,number>();
  const waiting=new Set<{key:string;start:()=>void}>();
  const available=(key:string)=>total<globalLimit&&(active.get(key)||0)<perKeyLimit;
  function drain(){
    for(const entry of waiting){
      if(total>=globalLimit)return;
      if(available(entry.key)){
        waiting.delete(entry);
        entry.start();
      }
    }
  }
  return (req,res,next)=>{
    const key=req.user?.id||req.ip||'unknown';
    const start=()=>{
      if(res.destroyed||res.writableEnded)return;
      total++;
      active.set(key,(active.get(key)||0)+1);
      const state=workState(req);
      state.releases.push(()=>{
        total--;
        const remaining=(active.get(key)||1)-1;
        if(remaining)active.set(key,remaining);
        else active.delete(key);
        queueMicrotask(drain);
      });
      const ended=()=>{state.ended=true;releaseFinished(req)};
      res.once('finish',ended);
      res.once('close',ended);
      next();
    };
    if(available(key)&&!waiting.size){start();return;}
    if(!queue){res.status(429).json({error:'并发操作过多，请稍后重试'});return;}
    const close=()=>{waiting.delete(entry);};
    const entry={key,start:AsyncResource.bind(()=>{
      res.off('close',close);
      start();
    })};
    waiting.add(entry);
    res.once('close',close);
    drain();
  };
}
