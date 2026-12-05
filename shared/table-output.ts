import {z} from 'zod';
// Always use current authorized metadata; stored view order may predate new fields.
export function orderedOutputColumns<T extends {id:string}>(fields:T[],order:string[]=[]):T[]{
 const byId=new Map(fields.map(f=>[f.id,f]));
 return [...new Set([...order,...fields.map(f=>f.id)])].flatMap(id=>byId.has(id)?[byId.get(id)!]:[]);
}
export function parseOutputOrder(value:unknown):string[]{
 const text=z.string().max(40000).optional().parse(value);
 return text?z.array(z.string().min(1).max(100)).max(1000).parse(text.split(',')):[];
}
