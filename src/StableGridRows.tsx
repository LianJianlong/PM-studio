import {Children, Fragment, cloneElement, isValidElement, type ReactNode} from 'react';

// Keep editors under one React parent when grouping or filtering moves their row.
export default function StableGridRows({children}:{children:ReactNode}){
 const rows:ReactNode[]=[];
 function visit(nodes:ReactNode){Children.forEach(nodes,child=>{
  if(!isValidElement<{children?:ReactNode}>(child))return;
  if(child.type===Fragment){visit(child.props.children);return;}
  rows.push(child.key===null?cloneElement(child,{key:`row-${rows.length}`}):child);
 });}
 visit(children);
 return <>{rows}</>;
}
