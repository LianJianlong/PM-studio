import {useState,useEffect,type RefObject} from 'react';
import {translateUiValue as ui} from './i18n';
import type {DocumentEditorHandle} from './UniverDocumentEditor';
import {collectDocumentIndex} from './DocumentIndexes';

export default function DocumentNavigation({editor,revision}:{editor:RefObject<DocumentEditorHandle|null>;revision:number}){
  const [mode,setMode]=useState<'outline'|'pages'|'search'>('outline');
  const [query,setQuery]=useState('');
  const [items,setItems]=useState<{text:string;offset:number;level?:number;occurrence?:number}[]>([]);
  const [collapsed,setCollapsed]=useState(new Set<string>());
  useEffect(()=>{
    const timer=setTimeout(()=>{
      const doc=editor.current;
      if(!doc)return;
      const body=doc.getText();
      if(mode==='pages'){
        setItems(doc.getPages().map((offset,index)=>({text:ui('第')+' '+(index+1)+' '+ui('页'),offset})));
      }else if(mode==='outline'){
        const snapshot=doc.getNative() as {body?:{paragraphs?:{startIndex:number;paragraphStyle?:{namedStyleType?:number}}[]}}|undefined;
        const textByHeading=new Map<string,number[]>();
        let start=0;
        for(const paragraph of snapshot?.body?.paragraphs||[]){
          if(paragraph.paragraphStyle?.namedStyleType){
            const text=body.slice(start,paragraph.startIndex).trim();
            const offsets=textByHeading.get(text)||[];
            offsets.push(start);
            textByHeading.set(text,offsets);
          }
          start=paragraph.startIndex+1;
        }
        setItems(collectDocumentIndex(doc.getHTML(),'contents',6).flatMap(entry=>{
          const offset=textByHeading.get(entry.text)?.[entry.occurrence];
          return offset===undefined?[]:[{...entry,offset}];
        }));
      }else{
        const term=query.trim();
        const matches=[];
        if(term)for(let offset=0;offset<=body.length-term.length;){
          const index=body.toLowerCase().indexOf(term.toLowerCase(),offset);
          if(index<0)break;
          matches.push({offset:index,text:body.slice(Math.max(0,index-18),index+term.length+18).replace(/[\x00-\x1f]+/g,' ')});
          offset=index+term.length;
        }
        setItems(matches);
      }
    },180);
    return()=>clearTimeout(timer);
  },[mode,query,editor,revision]);
  function toggle(key:string){
    setCollapsed(previous=>{
      const next=new Set(previous);
      if(next.has(key))next.delete(key);
      else next.add(key);
      return next;
    });
  }
  let hiddenBelow=Infinity;
  const rows=items.map((item,index)=>{
    const jump=()=>editor.current?.reveal(item.offset);
    if(mode!=='outline'||!item.level){
      return <button key={index} type="button" title={item.text} onClick={jump}>{item.text}</button>;
    }
    if(item.level>hiddenBelow)return null;
    const branch=(items[index+1]?.level??0)>item.level;
    const key=JSON.stringify([item.level,item.text,item.occurrence]);
    const folded=branch&&collapsed.has(key);
    hiddenBelow=folded?item.level:Infinity;
    return <div key={key} className="word-outline-row" style={{paddingInlineStart:(item.level-1)*11}}>
      {branch?<button type="button" className="word-outline-toggle" aria-expanded={!folded}
        aria-label={ui(folded?'展开':'折叠')+' '+item.text} onClick={()=>toggle(key)}>{folded?'+':'−'}</button>:<span/>}
      <button type="button" title={item.text} onClick={jump}>{item.text}</button>
    </div>;
  });
  return <aside className="word-directory word-navigation" aria-label={ui('导航')}>
    <strong>{ui('导航')}</strong>
    <div className="word-navigation-tabs">{([['outline','大纲'],['pages','页面'],['search','搜索']] as const).map(([key,label])=><button type="button" aria-pressed={mode===key} className={mode===key?'active':''} key={key} onClick={()=>setMode(key)}>{ui(label)}</button>)}</div>
    {mode==='search'&&<input type="search" aria-label={ui('搜索正文')} placeholder={ui('搜索正文')} value={query} onChange={event=>setQuery(event.target.value)}/>}
    <div className={'word-navigation-results'+(mode==='outline'?' word-outline':'')}>{items.length?rows:<small className="help">{ui(mode==='outline'?'使用标题样式生成大纲':mode==='search'?'输入关键词查找正文':'暂无可定位页面')}</small>}</div>
  </aside>;
}
