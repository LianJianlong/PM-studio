import {Children,Fragment,isValidElement,type ReactNode} from 'react';
function flatten(children:ReactNode):ReactNode[]{return Children.toArray(children).flatMap(child=>isValidElement<{children?:ReactNode}>(child)&&child.type===Fragment?flatten(child.props.children):[child]);}
// React owns the actual cells; never move mounted DOM nodes behind React's back.
export default function OrderedGridCells({order,children}:{order:string[];children:ReactNode}){
 const ranks=new Map(order.map((id,i)=>[id,i]));
 const cells=flatten(children).map((child,index)=>{const props=isValidElement(child)?child.props as any:{};const key=props['data-grid-column']||props['data-sheet-field']||props['data-style-column']||(String(props.className||'').includes('wbs-level-column')?'__level':String(props.className||'').includes('sheet-save-cell')?'__status':null);return {child,index,rank:key==='__row'?-1:key?ranks.get(key)??order.length:-1};});
 cells.sort((a,b)=>a.rank-b.rank||a.index-b.index);return <>{cells.map(c=>c.child)}</>;
}
