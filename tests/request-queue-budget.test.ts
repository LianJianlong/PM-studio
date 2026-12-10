import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {EventEmitter} from 'node:events';
import {requestBudget} from '../server/request-budget.ts';

test('100 business requests queue behind 50 slots, preserving arrival order',async()=>{
  const budget=requestBudget(50,8,true);
  const started:number[]=[];
  const responses=Array.from({length:100},(_,index)=>{
    const response=new EventEmitter();
    budget({user:{id:String(index)}} as any,response as any,()=>started.push(index));
    return response;
  });
  assert.deepEqual(started,Array.from({length:50},(_,index)=>index));
  responses[75].emit('close');
  for(const response of responses.slice(0,50))response.emit('finish');
  await new Promise<void>(resolve=>setImmediate(resolve));
  assert.deepEqual(started,Array.from({length:100},(_,index)=>index).filter(index=>index!==75));
  for(const response of responses.slice(50))response.emit('finish');
});
