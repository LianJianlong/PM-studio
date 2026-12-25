import {useEffect,useState,lazy,Suspense} from 'react';
import {Maximize2,Minimize2} from 'lucide-react';
import DrawingBoard from './DrawingBoard';const Documents=lazy(()=>import('./ToolboxDocuments'));const Notes=lazy(()=>import('./ToolboxNotes'));const RaciMatrix=lazy(()=>import('./RaciMatrix'));import Converter from './UnitConverter';import MathHandbook from './MathHandbook';
import {useApp,useRememberedState} from './lib';
import {translateUiValue as ui} from './i18n';import './toolbox.css';
const tabs=[['draw','draw.io'],['notes','MD笔记'],['documents','文档'],['raci','RACI矩阵'],['units','度量衡转换'],['math','数学手册']];
export default function Toolbox(){
 const {boot,project}=useApp(),[tab,setTab]=useRememberedState(`toolbox-tab:${boot.user.id}:${project.id}`,'draw'),[busy,setBusy]=useState(false),[maximized,setMaximized]=useState(false);
 useEffect(()=>{
  if(!maximized)return;
  document.body.classList.add('toolbox-maximized');
  const escape=(event:KeyboardEvent)=>{
   // Let an active dialog or the document's own full-screen view handle Escape first.
   if(event.key==='Escape'&&!document.querySelector('[role="dialog"],.word-is-maximized'))setMaximized(false);
  };
  document.addEventListener('keydown',escape);
  return()=>{document.body.classList.remove('toolbox-maximized');document.removeEventListener('keydown',escape)};
 },[maximized]);
 return <section className={'toolbox'+(maximized?' toolbox-is-maximized':'')} data-tool-maximized={maximized}>
  <div className="sheet-heading"><h2>{ui('工具箱')}</h2><button className="toolbox-maximize" aria-label={ui(maximized?'退出工具最大化':'最大化当前工具')} aria-pressed={maximized} title={ui(maximized?'退出最大化（Esc）':'最大化当前工具')} onClick={()=>setMaximized(value=>!value)}>{maximized?<Minimize2 size={16}/>:<Maximize2 size={16}/>}<span>{ui(maximized?'退出最大化':'最大化')}</span></button></div>
  <div className="plan-topline"><div className="local-tabs">{tabs.map(([id,label])=><button key={id} disabled={busy} className={tab===id?'active':''} onClick={()=>{if(tab===id)return;if(document.querySelector('[data-note-dirty="true"],[data-drawing-dirty="true"]')&&!confirm(ui('有未保存的内容，确定离开？')))return;setTab(id)}}>{ui(label)}</button>)}</div></div>
  <div className="toolbox-content">{tab==='draw'?<DrawingBoard onBusyChange={setBusy}/>:tab==='notes'?<Suspense fallback={<div className="help">{ui('正在打开MD笔记…')}</div>}><Notes key={project.id} onBusyChange={setBusy}/></Suspense>:tab==='documents'?<Suspense fallback={<div className="help">{ui('正在打开文档…')}</div>}><Documents key={project.id} onBusyChange={setBusy}/></Suspense>:tab==='raci'?<Suspense fallback={<div className="help">{ui('正在打开RACI矩阵…')}</div>}><RaciMatrix key={project.id}/></Suspense>:tab==='units'?<Converter/>:<MathHandbook/>}</div>
 </section>
}
