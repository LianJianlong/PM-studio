import {useState,useRef} from 'react';
import {Modal} from './lib';
import {collectDocumentIndex,documentCaptionLink} from './DocumentIndexes';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import {toPng} from 'html-to-image';

export type ObjectDraft={kind:'table'|'figure'|'formula';offset:number;file?:File;cells?:string[][]};
export function pastedObject(data:DataTransfer,offset:number):ObjectDraft|undefined{
 const html=data.getData('text/html');
 const table=html&&new DOMParser().parseFromString(html,'text/html').querySelector('table');
 if(table&&table.rows.length)return {kind:'table',offset,cells:Array.from(table.rows,row=>Array.from(row.cells,cell=>cell.textContent||''))};
 const file=Array.from(data.files).find(file=>file.type.startsWith('image/'))||Array.from(data.items).find(item=>item.type.startsWith('image/'))?.getAsFile();
 if(file)return {kind:'figure',file,offset};
 const embedded=html&&new DOMParser().parseFromString(html,'text/html').querySelector('img')?.getAttribute('src');
 if(embedded&&/^data:image\/(png|jpeg|webp);base64,/i.test(embedded)){
  const [header,encoded]=embedded.split(',');
  const bytes=Uint8Array.from(atob(encoded),ch=>ch.charCodeAt(0));
  return {kind:'figure',offset,file:new File([bytes],'剪贴板图片',{type:header.slice(5,-7)})};
 }
 const text=data.getData('text/plain');
 if(text.includes('\t'))return {kind:'table',offset,cells:text.trimEnd().split(/\r?\n/).map(row=>row.split('\t'))};
}
export default function DocumentInsert({draft,html,close,submit}:{draft:ObjectDraft;html:string;close:()=>void;submit:(html:string,image?:string)=>Promise<void>}){
 const table=draft.kind==='table',formula=draft.kind==='formula',kind=table?'tables':'figures';
 const entries=collectDocumentIndex(html,kind,6);
 const numbers=entries.map(e=>e.text.match(/^(?:图|表|figure|table)\s*(\S+)/iu)?.[1]);
 const [number,setNumber]=useState(String(1+numbers.reduce<number>((n,v)=>Math.max(n,parseInt(v||'0')||0),0)));
 const [name,setName]=useState(''),[file,setFile]=useState(draft.file),[rows,setRows]=useState(3),[cols,setCols]=useState(3);
 const [tex,setTex]=useState('E=mc^2'),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [align,setAlign]=useState('center'),[font,setFont]=useState(''),[size,setSize]=useState(12),[color,setColor]=useState('#182b3b');
 const preview=useRef<HTMLDivElement>(null);
 let math='';
 if(formula)try{math=katex.renderToString(tex,{throwOnError:true,trust:false,maxSize:20,output:'html'})}catch{}
 async function commit(){
  setBusy(true);
  try{
   if(formula&&preview.current){
    await document.fonts.ready;
    await submit('',await toPng(preview.current,{pixelRatio:2,backgroundColor:'white'}));
   }else{
    const caption=document.createElement('a');
    caption.href=documentCaptionLink+kind+':'+crypto.randomUUID();
    caption.textContent=(table?'表 ':'图 ')+number.trim()+' '+name.trim();
    const paragraph=document.createElement('p');
    paragraph.style.textAlign=align;
    caption.style.fontFamily=font;
    caption.style.fontSize=size+'pt';
    caption.style.color=color;
    paragraph.append(caption);
    const label=paragraph.outerHTML;
    if(table){
     const grid=document.createElement('table');
     for(const values of draft.cells||Array.from({length:rows},()=>Array(cols).fill(''))){
      const row=grid.insertRow();
      for(const value of values)row.insertCell().textContent=value||'\u00a0';
     }
     await submit(grid.outerHTML+label+'<p></p>');
    }else if(file){
     if(!/^image\/(png|jpeg|webp)$/.test(file.type))throw Error('请选择 PNG、JPEG 或 WebP 图片');
     const source=await new Promise<string>((resolve,reject)=>{
      const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(Error('图片读取失败'));reader.readAsDataURL(file);
     });
     await submit(label,source);
    }
   }
   close();
  }catch(e){setError((e as Error).message);setBusy(false)}
 }
 return <Modal title={formula?'公式编辑器':table?'插入表格':'插入图片'} onClose={()=>{if(!busy)close()}}>
  <div className="document-index-settings">
   {formula?<><label>LaTeX 公式<textarea value={tex} onChange={event=>setTex(event.target.value)}/></label>
    <div style={{overflow:'auto'}}><div ref={preview} style={{width:'max-content',padding:10}} dangerouslySetInnerHTML={{__html:math}}/></div>
    {!math&&<span>请检查公式语法</span>}</>:<>
    {table&&!draft.cells&&<><div style={{display:'grid',gridTemplateColumns:'repeat(10,22px)',gap:3}}>
     {Array.from({length:80},(_,i)=>{
      const r=Math.floor(i/10)+1,c=i%10+1;
      return <button key={i} type="button" aria-label={r+' 行 '+c+' 列'} style={{height:20,minHeight:0,padding:0,background:r<=rows&&c<=cols?'#c7e9df':'white'}} onClick={()=>{setRows(r);setCols(c)}}/>;
     })}</div><label>行数<input type="number" min="1" value={rows} onChange={e=>setRows(Number(e.target.value))}/></label><label>列数<input type="number" min="1" value={cols} onChange={e=>setCols(Number(e.target.value))}/></label></>}
    {draft.cells&&<span>粘贴 {draft.cells.length} 行 × {draft.cells[0].length} 列</span>}
    {!table&&<label>图片<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>setFile(e.target.files?.[0])}/>{file?.name}</label>}
    <label>编号<input required value={number} onChange={event=>setNumber(event.target.value)}/></label>
    {numbers.includes(number.trim())&&<span>此编号已使用</span>}
    <label>{table?'表名':'图名'}<input required value={name} onChange={event=>setName(event.target.value)}/></label>
    <label>题注对齐<select value={align} onChange={event=>setAlign(event.target.value)}><option value="left">左对齐</option><option value="center">居中</option><option value="right">右对齐</option></select></label>
    <label>字体<select value={font} onChange={event=>setFont(event.target.value)}><option value="">正文默认</option><option value="Songti SC">宋体</option><option value="Heiti SC">黑体</option><option value="Kaiti SC">楷体</option><option>Arial</option><option>Times New Roman</option></select></label>
    <label>字号（磅）<input type="number" min="8" max="72" value={size} onChange={event=>setSize(Number(event.target.value))}/></label>
    <label>颜色<input type="color" value={color} onChange={event=>setColor(event.target.value)}/></label>
   </>}
   {error&&<span role="alert">{error}</span>}
   <button className="primary" disabled={busy||(formula?!math||!tex.trim():!name.trim()||size<8||size>72||!/^\d+(?:[.-]\d+)*$/.test(number.trim())||numbers.includes(number.trim())||(!table&&!file)||!Number.isInteger(rows)||!Number.isInteger(cols)||rows<1||cols<1||rows*cols>10000)} onClick={commit}>确认插入</button>
  </div>
 </Modal>;
}
