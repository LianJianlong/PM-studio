import {useEffect,useRef,useState} from 'react';
import {translateUiValue as ui,formatUiTemplate} from './i18n';
import './page-jump.css';

export default function PageJump({page,pages,onChange,disabled=false}:{page:number;pages:number;onChange:(page:number)=>void;disabled?:boolean}){
 const [editing,setEditing]=useState(false),[value,setValue]=useState(''),[error,setError]=useState('');
 const input=useRef<HTMLInputElement>(null);
 const total=Math.max(1,pages);
 useEffect(()=>{setEditing(false);setError('')},[page,total,disabled]);
 useEffect(()=>{if(editing){input.current?.focus();input.current?.select()}},[editing]);
 function begin(){if(disabled)return;setValue(String(page));setError('');setEditing(true)}
 function submit(){
  if(disabled)return;
  const next=Number(value.trim());
  if(!/^\d+$/.test(value.trim())||!Number.isSafeInteger(next)||next<1||next>total){setError(formatUiTemplate('请输入1至{0}之间的整数页码',[total]));return;}
  setEditing(false);setError('');if(next!==page)onChange(next);
 }
 return <span className="page-jump-wrap">
  <span className="page-number" role={editing?undefined:'button'} tabIndex={disabled||editing?-1:0} aria-disabled={disabled} aria-label={ui('当前页 / 总页数')} title={ui('双击页码，输入后按Enter跳转')} onDoubleClick={begin} onPointerUp={e=>{if(!editing&&e.pointerType!=='mouse')begin()}} onKeyDown={e=>{if(e.target===e.currentTarget&&(e.key==='Enter'||e.key===' ')){e.preventDefault();begin()}}}>
   {editing?<><input ref={input} aria-label={ui('跳转页码')} inputMode="numeric" onDoubleClick={e=>e.stopPropagation()} value={value} aria-invalid={!!error} onChange={e=>{setValue(e.target.value);setError('')}} onBlur={()=>{setEditing(false);setError('')}} onKeyDown={e=>{if(e.nativeEvent.isComposing)return;if(e.key==='Enter'){e.preventDefault();e.stopPropagation();submit()}if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setEditing(false);setError('')}}}/><span> / {total}</span></>:<>{page} / {total}</>}
  </span>{error&&<small className="page-jump-error" role="alert">{error}</small>}
 </span>;
}
