import {useState} from 'react';
import {api} from './lib';
export default function Trial({data}:{data:any}){
 const [index,select]=useState(0),[filter,search]=useState(''),[note,setNote]=useState(''),[used,setUsed]=useState(data.used),[message,status]=useState(''),[busy,setBusy]=useState(false);
 const table=data.tables[index];
 const rows=table.rows.filter((r:string[])=>r.join(' ').toLowerCase().includes(filter.trim().toLowerCase()));
 const bytes=new TextEncoder().encode(note+'\n').length;
 return <main className="page" style={{maxWidth:1150,margin:'auto',height:'100dvh',overflow:'auto',padding:18}}>
 <div className="data-toolbar"><strong>Project Studio · 公开试用 / Guest demo</strong><button onClick={async()=>{await api('/logout','POST',{});location.reload()}}>退出 / Sign out</button></div>
 <h2>{data.title}</h2>
 <section className="panel"><div className="local-tabs">{data.tables.map((t:any,i:number)=><button key={i} className={index===i?'active':''} onClick={()=>{select(i);search('')}}>{t.name}</button>)}</div>
 <div className="data-toolbar"><input style={{maxWidth:320}} placeholder="筛选示例记录 / Filter" value={filter} onChange={e=>search(e.target.value)}/><small>{rows.length} / {table.rows.length}</small></div>
 <div className="grid-scroll" style={{maxHeight:'42vh'}}><table className="data-grid"><thead><tr>{table.headers.map((h:string)=><th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((r:string[],i:number)=><tr key={i}>{r.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div></section>
 <section className="panel"><strong>试用记录 / Trial entry · {used} / 1024 B</strong>
 <p>所有访客共享限额，每次追加含一个换行符。无法删除，请勿填写个人信息。Shared quota, append only. No personal data.</p>
 <textarea value={note} maxLength={1023} onChange={e=>setNote(e.target.value)} disabled={busy||used>=1024}/>
 <button className="primary" disabled={busy||!note.trim()||bytes+used>1024} onClick={async()=>{setBusy(true);try{const result=await api('/trial-note','POST',{text:note});setUsed(result.used);setNote('');status('已保存 / Saved')}catch(e){status((e as Error).message);setUsed((await api('/bootstrap')).used)}finally{setBusy(false)}}}>追加 / Append</button> {note&&bytes+' B'} <span role="status">{message}</span></section></main>
}
