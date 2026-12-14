import {useState} from 'react';

import {Modal} from './lib';
import {translateUiValue as ui} from './i18n';

export const documentIndexLink='#studio-index:';
export const documentCaptionLink='#studio-caption:';
export type CaptionTarget={from:number;to:number;id?:string;text?:string};

export type DocumentIndexKind='contents'|'figures'|'tables';
export const documentIndexTitles={contents:'目录',figures:'图目录',tables:'表目录'} as const;

export type IndexEntry={text:string;level:number;occurrence:number;captionId?:string};
export type IndexPosition='cursor'|'start'|'end'|'update';
export type IndexPageSettings={pageFor:(entry:IndexEntry)=>number|undefined;width:number;font:string;size:number};

export function collectDocumentIndex(html:string,kind:DocumentIndexKind,depth:number){
  const tree=new DOMParser().parseFromString(html,'text/html');
  const entries:IndexEntry[]=[];
  const occurrences=new Map<string,number>();
  function add(text:string,level:number,captionId?:string){const occurrence=occurrences.get(text)||0;occurrences.set(text,occurrence+1);entries.push({text,level,occurrence,captionId});}
  if(kind==='contents'){
    for(const heading of tree.querySelectorAll('h1,h2,h3,h4,h5,h6,[role=heading][aria-level]')){
      const level=Number(heading.getAttribute('aria-level')||heading.tagName.slice(1));
      const text=heading.textContent?.trim()||'';
      if(level<=depth&&text&&!Object.values(documentIndexTitles).some(title=>ui(title)===text||title===text))add(text,level);
    }
  }else{
    const pattern=kind==='figures'?/^(?:图|figure\s*)[\s　]*[0-9０-９]+/iu:/^(?:表|table\s*)[\s　]*[0-9０-９]+/iu;
    for(const paragraph of tree.querySelectorAll('p,caption,figcaption')){
      const text=paragraph.textContent?.trim()||'';
      const marker=paragraph.querySelector('a[href*="'+documentCaptionLink+kind+':"]');
      const captionId=marker?.getAttribute('href')?.split(documentCaptionLink+kind+':')[1];
      if(text&&(captionId||pattern.test(text))&&!paragraph.querySelector('a[href*="studio-index"]'))add(text,1,captionId);
    }
  }
  return entries;
}

export function buildDocumentIndex(kind:DocumentIndexKind,title:string,entries:ReturnType<typeof collectDocumentIndex>,indent=true,pages?:IndexPageSettings){
    const output=document.createElement('div');
    const heading=document.createElement('p');
    const bold=document.createElement('strong');
    const marker=document.createElement('a');
    marker.setAttribute('href','#studio-index-block:'+kind);
    marker.style.textDecoration='none';
    marker.style.color='#182b3b';
    marker.textContent=title.trim();
    bold.append(marker);
    heading.append(bold);
    output.append(heading);
    const measure=pages?document.createElement('canvas').getContext('2d'):null;
    if(measure&&pages)measure.font=pages.size+'pt "'+pages.font+'"';
    for(const entry of entries){
      const {text,level,occurrence,captionId}=entry;
      const paragraph=document.createElement('p');
      const link=document.createElement('a');
      link.setAttribute('href',documentIndexLink+kind+':'+occurrence+':'+encodeURIComponent(text)+(captionId?':'+captionId:''));
      link.style.textDecoration='none';
      link.style.color='#182b3b';
      link.textContent=(indent?'　'.repeat(level-1):'')+text;
      paragraph.append(link);
      const page=pages?.pageFor(entry);
      if(page!==undefined&&pages){
        paragraph.style.fontFamily=pages.font;
        paragraph.style.fontSize=pages.size+'pt';
        const used=measure?.measureText(link.textContent+'  '+page).width??0;
        const dot=measure?.measureText('.').width||4;
        const dots=Math.max(3,Math.floor((pages.width-12-used)/dot));
        paragraph.append(' '+'.'.repeat(dots)+' '+page);
      }
      output.append(paragraph);
    }
    output.append(document.createElement('p'));
    return output.innerHTML;
  }

export default function DocumentIndexes({kind,html,existing,caption,pages,onCaption,onClose,onInsert}:{kind:DocumentIndexKind;html:string;existing:boolean;caption?:CaptionTarget;pages:IndexPageSettings;onCaption:(name:string,number:string)=>void;onClose:()=>void;onInsert:(title:string,entries:IndexEntry[],indent:boolean,position:IndexPosition)=>void}){
  const [title,setTitle]=useState<string>(ui(documentIndexTitles[kind]));
  const [depth,setDepth]=useState(3);
  const [indent,setIndent]=useState(true);
  const [position,setPosition]=useState<IndexPosition>(existing?'update':'cursor');
  const entries=collectDocumentIndex(html,kind,depth);
  const matchingCaption=caption?.text?.match(/^[图表] (\S+) (.+)$/u);
  const [name,setName]=useState(matchingCaption?.[2]||'');
  const [number,setNumber]=useState(matchingCaption?.[1]||String(1+entries.reduce((highest,entry)=>Math.max(highest,Number(entry.text.match(/^(?:图|表|figure|table)\s*(\d+)/iu)?.[1])||0),0)));
  return <Modal title={ui(documentIndexTitles[kind])+' · '+ui('设置')} onClose={onClose}>
    <div className="document-index-settings">
      {kind!=='contents'&&<fieldset>
        <legend>{ui(kind==='figures'?'图题注':'表题注')}</legend>
        <label>{ui('编号')}<input maxLength={24} value={number} onChange={event=>setNumber(event.target.value)}/></label>
        <label>{ui(kind==='figures'?'图名':'表名')}<input maxLength={200} value={name} onChange={event=>setName(event.target.value)}/></label>
        <p className="help">{ui('先将光标放在图片或表格旁的独立段落。单击目录条目时按住 Shift，即可跳转至题注。')}</p>
        <button type="button" disabled={!caption||!name.trim()||!/^\S+$/u.test(number.trim())} onClick={()=>onCaption(name.trim(),number.trim())}>{ui(caption?.id?'更新题注':'插入题注')}</button>
      </fieldset>}
      <label>{ui('目录标题')}<input maxLength={100} value={title} onChange={event=>setTitle(event.target.value)}/></label>
      {kind==='contents'&&<>
        <label>{ui('包含标题级数')}<select value={depth} onChange={event=>setDepth(Number(event.target.value))}>{[1,2,3,4,5].map(level=><option key={level}>{level}</option>)}</select></label>
        <label><input type="checkbox" checked={indent} onChange={event=>setIndent(event.target.checked)}/>{ui('按标题级别缩进')}</label>
      </>}
      <label>{ui('插入位置')}<select value={position} onChange={event=>setPosition(event.target.value as IndexPosition)}>{existing&&<option value="update">{ui('更新现有目录')}</option>}<option value="cursor">{ui('当前光标位置')}</option><option value="start">{ui('文档开头')}</option><option value="end">{ui('文档末尾')}</option></select></label>
      <p className="help">{ui(kind==='contents'?'从正文标题样式提取条目。':'从以图或表加编号开头的题注中提取条目，例如“图 1 施工布置”。')}{' '}{ui('目录按当前正文生成。正文修改后可重新生成。')}</p>
      <strong>{ui('预览')} · {entries.length}</strong>
      <div className="document-index-preview">{entries.length?entries.map((entry,index)=><div className="document-index-preview-entry" key={index} style={{paddingInlineStart:indent?(entry.level-1)*16:0}}><span>{entry.text}</span><span className="document-index-leader"/><span>{pages.pageFor(entry)??'—'}</span></div>):<p>{ui('没有找到匹配条目')}</p>}</div>
      <button className="primary" type="button" disabled={!title.trim()||!entries.length} onClick={()=>onInsert(title,entries,indent,position)}>{ui(position==='update'?'更新目录':'插入目录')}</button>
    </div>
  </Modal>;
}
