import {createReadStream,createWriteStream} from 'node:fs';
import {mkdtemp,rm,unlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createInterface} from 'node:readline';
import {once} from 'node:events';
import {finished} from 'node:stream/promises';

async function* readRows(path:string) {
  const stream=createReadStream(path);
  const lines=createInterface({input:stream,crlfDelay:Infinity});
  try { for await(const line of lines) yield JSON.parse(line); }
  finally { lines.close();stream.destroy(); }
}

async function writeRows(path:string,rows:Iterable<any>|AsyncIterable<any>) {
  const stream=createWriteStream(path);
  const done=finished(stream);
  void done.catch(()=>{});
  try {
    for await(const row of rows)
      if(!stream.write(JSON.stringify(row)+'\n')) await once(stream,'drain');
    stream.end();
    await done;
  } finally {stream.destroy();await done.catch(()=>{});}
}

async function* merge(paths:string[],compare:(left:any,right:any)=>number) {
  const readers=paths.map(path=>readRows(path));
  try {
    const heads=await Promise.all(readers.map(reader=>reader.next()));
    while(true){
      let next=-1;
      for(let index=0;index<heads.length;index++){
        if(heads[index].done)continue;
        if(next<0||compare(heads[index].value,heads[next].value)<0)next=index;
      }
      if(next<0)return;
      yield heads[next].value;
      heads[next]=await readers[next].next();
    }
  } finally {await Promise.all(readers.map(reader=>reader.return(undefined)));}
}

/** Stable external merge sort. Bound run size and the number of open files. */
export async function* externalRowSort(source:AsyncIterable<any>,compare:(left:any,right:any)=>number){
  const directory=await mkdtemp(join(tmpdir(),'studio-sort-'));
  let sequence=0;
  const allocate=()=>join(directory,String(sequence++));
  const fanIn=16;
  try {
    let paths:string[]=[];
    let batch:any[]=[];
    async function flush(){
      const path=allocate();
      await writeRows(path,batch.sort(compare));
      paths.push(path);
      batch=[];
    }
    for await(const row of source){
      batch.push(row);
      if(batch.length===500)await flush();
    }
    if(!paths.length){yield* batch.sort(compare);return;}
    if(batch.length)await flush();
    while(paths.length>fanIn){
      const combined:string[]=[];
      for(let offset=0;offset<paths.length;offset+=fanIn){
        const inputs=paths.slice(offset,offset+fanIn);
        const path=allocate();
        await writeRows(path,merge(inputs,compare));
        await Promise.all(inputs.map(input=>unlink(input)));
        combined.push(path);
      }
      paths=combined;
    }
    yield* merge(paths,compare);
  } finally {await rm(directory,{recursive:true,force:true});}
}
