export const statusColumnId='__status';
export function gridColumnOrder(saved:string[],available:string[]){
 const allowed=new Set(available),existing=[...new Set(saved)].filter(id=>allowed.has(id));
 // Introduce status at the left once; afterwards respect its explicitly saved position.
 const prefix=[...(existing.includes(statusColumnId)?[]:allowed.has(statusColumnId)?[statusColumnId]:[]),...(!existing.includes('__level')&&allowed.has('__level')?['__level']:[])];
 return [...prefix,...existing,...available.filter(id=>!prefix.includes(id)&&!existing.includes(id))];
}
export function moveGridColumn(order:string[],source:string,target:string){
 const next=[...order],from=next.indexOf(source),to=next.indexOf(target);
 if(from<0||to<0||from===to)return order;
 next.splice(from,1);next.splice(to,0,source);return next;
}
