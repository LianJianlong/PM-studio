import DocumentInsert,{pastedObject,type ObjectDraft} from './DocumentInsert';
import {createPortal} from 'react-dom';
import {useState} from 'react';
import {IRenderManagerService} from '@univerjs/engine-render';
import {DocSkeletonManagerService} from '@univerjs/docs';
import {translateUiValue as ui} from './i18n';
import {documentCaptionLink,documentIndexLink,documentIndexTitles,type CaptionTarget,type DocumentIndexKind,type IndexEntry,type IndexPageSettings} from './DocumentIndexes';
import {forwardRef,useEffect,useImperativeHandle,useRef} from 'react';
import {createUniver,LocaleType,ImageSourceType,normalizeBody,ICommandService,type IDocumentData} from '@univerjs/presets';
import {UniverDocsCorePreset,convertClipboardHtmlToDocumentData,convertBodyToHtml,DocHtmlExportService,InnerPasteCommand,DocSelectionManagerService} from '@univerjs/preset-docs-core';
import {UniverDocsDrawingPreset} from '@univerjs/preset-docs-drawing';
import drawingZh from '@univerjs/preset-docs-drawing/locales/zh-CN';
import drawingEn from '@univerjs/preset-docs-drawing/locales/en-US';
import '@univerjs/preset-docs-drawing/lib/index.css';
import zhCN from '@univerjs/preset-docs-core/locales/zh-CN';
import enUS from '@univerjs/preset-docs-core/locales/en-US';
import '@univerjs/preset-docs-core/lib/index.css';
import {prepareUniverHtml,exportUniverImages,semanticUniverHeadings,styleUniverIndexRanges} from './univer-document-html';
import {interfaceLocale} from './i18n';
import type {StudioDocument} from '../shared/toolbox-document';
import {localWritingOperations} from '../shared/document-diff';
import {selectionOperations,type WritingOperation} from '../shared/document-writing';
export interface DocumentEditorHandle {
 load(html:string,native?:unknown,page?:StudioDocument['page']):Promise<void>; getHTML():string; getNative():unknown; getText():string; getPages():number[]; getCaptionTarget(kind:DocumentIndexKind):CaptionTarget|undefined; getCaret():number; getIndexPages(kind:DocumentIndexKind):IndexPageSettings; getIndexRange(kind:DocumentIndexKind,near?:number):{from:number;to:number}|undefined;
 textBetween(from:number,to:number):string; getSize():number; reveal(offset:number):void;
 target(operation:WritingOperation):{from:number;to:number;text:string;operation:WritingOperation;point:number;whole:boolean;html?:string};
 insert(html:string,from?:number,to?:number):Promise<void>; replace(html:string):Promise<void>;
}
export default forwardRef<DocumentEditorHandle,{editable:boolean;page:StudioDocument['page'];onChange:()=>void;onSelection:(text:string)=>void;onError:(message:string)=>void;onIndex:(kind:DocumentIndexKind)=>void}>(function UniverDocumentEditor(props,ref){
 const [draft,setDraft]=useState<ObjectDraft>();
 const [insertTab,setInsertTab]=useState(false);
 const [indexToolbar,setIndexToolbar]=useState<HTMLElement|null>(null);
 const host=useRef<HTMLDivElement>(null),state=useRef<any>(null),latest=useRef(props),pending=useRef<{html:string;native?:unknown;page?:StudioDocument['page']}>({html:'<p></p>'});latest.current=props;
 const data=(html:string,native?:unknown)=>{
 const converted=native?structuredClone(native) as IDocumentData:convertClipboardHtmlToDocumentData(prepareUniverHtml(html));
 styleUniverIndexRanges(converted.body);
 const page=pending.current.page||latest.current.page,mm=96/25.4;
 return {...converted,id:crypto.randomUUID(),title:'Document',locale:interfaceLocale().startsWith('en')?LocaleType.EN_US:LocaleType.ZH_CN,documentStyle:{...converted.documentStyle,documentFlavor:1,textStyle:{ff:({song:'Songti SC',hei:'Heiti SC',kai:'Kaiti SC',system:'Arial',arial:'Arial',times:'Times New Roman'})[page.font],fs:page.size,...converted.documentStyle?.textStyle},pageSize:{width:(page.orientation==='portrait'?210:297)*mm,height:(page.orientation==='portrait'?297:210)*mm},marginTop:page.margin*mm,marginBottom:page.margin*mm,marginLeft:page.margin*mm,marginRight:page.margin*mm},body:converted.body||{dataStream:'\r\n',paragraphs:[{startIndex:0}]}} as IDocumentData;
 };
 async function load(html:string,native?:unknown,page?:StudioDocument['page']){pending.current={html,native,page};const s=state.current;if(!s)return;const previous=s.doc?.save();s.loading=true;s.lastRange=null;try{const images:{marker:string;source:string;width?:number;height?:number}[]=[];if(!native){const tree=new DOMParser().parseFromString(html,'text/html');tree.querySelectorAll('img').forEach((img,index)=>{const marker='STUDIOIMAGE'+index+'END',source=img.getAttribute('src')||'';if(!/^data:image\/(png|jpeg|webp);base64,/.test(source))throw Error('Only embedded images are supported');images.push({marker,source,width:Math.min(600,Number(img.getAttribute('width'))||400),...(Number(img.getAttribute('height'))?{height:Number(img.getAttribute('height'))}:{})})});for(const [index,img]of Array.from(tree.querySelectorAll('img')).entries())img.replaceWith(tree.createTextNode(images[index].marker));html=tree.body.innerHTML}
 if(s.doc)s.api.disposeUnit(s.doc.getId());s.doc=s.api.createDocument(data(html,native));await s.doc.getPermission().setEditable(true);for(const image of images){const offset=s.doc.getBody().dataStream.indexOf(image.marker);if(offset<0)throw Error('Image position could not be restored');const inserted=await s.doc.insertImage({source:image.source,imageSourceType:ImageSourceType.BASE64,width:image.width,height:image.height,textRange:{startOffset:offset,endOffset:offset+image.marker.length}});if(!inserted)throw Error('Image import failed')}
 await s.doc.getPermission().setEditable(latest.current.editable);s.last=JSON.stringify(s.doc.save());latest.current.onSelection('')}catch(error){if(previous){if(s.doc)s.api.disposeUnit(s.doc.getId());s.doc=s.api.createDocument(previous);await s.doc.getPermission().setEditable(latest.current.editable);s.last=JSON.stringify(s.doc.save())}throw error}finally{s.loading=false}}
 useEffect(()=>{
 const locale=interfaceLocale().startsWith('en')?LocaleType.EN_US:LocaleType.ZH_CN;
 const {univer,univerAPI}=createUniver({locale,locales:{[LocaleType.ZH_CN]:{...zhCN,...drawingZh,studioIndex:{contents:'目录',figures:'图目录',tables:'表目录'}},[LocaleType.EN_US]:{...enUS,...drawingEn,studioIndex:{contents:'Table of contents',figures:'List of figures',tables:'List of tables'}}},presets:[UniverDocsCorePreset({container:host.current!,header:true,toolbar:true,footer:false,disableAutoFocus:true}),UniverDocsDrawingPreset()]});
 const injector=univer.__getInjector(),s:any={univer,api:univerAPI,injector,doc:null,loading:true,last:''};state.current=s;void load(pending.current.html,pending.current.native).catch(e=>latest.current.onError(e.message));
 const command=injector.get(ICommandService).onCommandExecuted(()=>{if(s.loading||!s.doc)return;const next=JSON.stringify(s.doc.save());if(next!==s.last){s.last=next;latest.current.onChange()}});
 const selection=injector.get(DocSelectionManagerService).textSelection$.subscribe(()=>{const r=injector.get(DocSelectionManagerService).getActiveTextRange();if(r)s.lastRange={...r};latest.current.onSelection(r?s.doc.getBody().dataStream.slice(Math.min(r.startOffset,r.endOffset),Math.max(r.startOffset,r.endOffset)):'')});
 const ribbon=host.current!;
 const updateStartTab=()=>{
  const tab=ribbon.querySelector('[role="tablist"] [role="tab"][aria-selected="true"]');
  const bar=ribbon.querySelector<HTMLElement>('[data-u-comp="ribbon-toolbar"]');
  const inserting=['插入','Insert'].includes(tab?.textContent?.trim()||'');
  setInsertTab(inserting);
  const group=tab&&(inserting||['开始','Start','Home'].includes(tab.textContent?.trim()||''))?bar?.parentElement:null;
  setIndexToolbar(group||null);
 };
 const tabObserver=new MutationObserver(updateStartTab);
 tabObserver.observe(ribbon,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-selected']});
 updateStartTab();
 const observer=new ResizeObserver(()=>window.dispatchEvent(new Event('resize')));observer.observe(host.current!);
 return()=>{tabObserver.disconnect();observer.disconnect();command.dispose();selection.unsubscribe();state.current=null;univer.dispose()};
 },[]);
 useEffect(()=>{const s=state.current;if(s?.doc){s.loading=true;void s.doc.getPermission().setEditable(props.editable).finally(()=>{s.last=JSON.stringify(s.doc.save());s.loading=false})}},[props.editable]);
 useEffect(()=>{const s=state.current;if(!s?.doc||!props.editable)return;const mm=96/25.4,p=props.page;for(const section of s.doc.getSections())section.setPageSetup({pageSize:{width:(p.orientation==='portrait'?210:297)*mm,height:(p.orientation==='portrait'?297:210)*mm},marginTop:p.margin*mm,marginBottom:p.margin*mm,marginLeft:p.margin*mm,marginRight:p.margin*mm})},[props.page.orientation,props.page.margin]);
 const getText=()=>state.current?.doc?.getBody().dataStream||'';
 const size=()=>Math.max(0,getText().length-2);
 async function insert(html:string,from?:number,to?:number){
 const s=state.current;if(!s?.doc||!latest.current.editable)throw Error('Document is not editable');
 const manager=s.injector.get(DocSelectionManagerService),selected=manager.getActiveTextRange(),start=from??selected?.startOffset??size(),end=to??from??selected?.endOffset??start;
 const range={startOffset:start,endOffset:end,collapsed:start===end,isActive:true,segmentId:'',segmentPage:0},unitId=s.doc.getId(),before=JSON.stringify(s.doc.save().body);
 const fragment=convertClipboardHtmlToDocumentData(prepareUniverHtml(html),unitId);if(!fragment.body)throw Error('Empty document fragment');fragment.body=normalizeBody(fragment.body);styleUniverIndexRanges(fragment.body);
 manager.replaceSelectionInfoWithoutRefresh({textRanges:[range],rectRanges:[],segmentId:'',isEditing:true,style:{strokeWidth:1,stroke:'#008572',strokeActive:'#008572',fill:'#00857222'},segmentPage:0},{unitId,subUnitId:unitId});
 const cursor=start+fragment.body.dataStream.length,ok=s.injector.get(ICommandService).syncExecuteCommand(InnerPasteCommand.id,{unitId,segmentId:'',doc:fragment,selections:[range],textRanges:[{startOffset:cursor,endOffset:cursor,collapsed:true,segmentId:''}]});
 if(!ok||JSON.stringify(s.doc.save().body)===before)throw Error('\u672c\u6b21\u91c7\u7528\u672a\u6539\u53d8\u6b63\u6587\uff0c\u9884\u89c8\u5df2\u4fdd\u7559\uff0c\u8bf7\u6838\u5bf9\u5185\u5bb9\u540e\u91cd\u8bd5');
 }

 function layoutPages(){
  const s=state.current;
  const render=s?.injector.get(IRenderManagerService).getRenderUnitById(s.doc?.getId());
  return (render?.with(DocSkeletonManagerService).getSkeleton()?.getSkeletonData()?.pages||[]) as {st:number;pageNumber:number;pageWidth:number;marginLeft:number;marginRight:number}[];
 }
 function getIndexPages(kind:DocumentIndexKind):IndexPageSettings{
  const s=state.current,body=s?.doc?.getBody(),pages=layoutPages(),first=pages[0];
  const offsets=new Map<string,number[]>(),captions=new Map<string,number>();
  const ranges=(body?.customRanges||[]) as {startIndex:number;properties?:{url?:string}}[];
  const memberRanges=new Set(ranges.filter(item=>String(item.properties?.url||'').includes('#studio-index')).map(item=>item.startIndex));
  for(const item of ranges){
    const id=String(item.properties?.url||'').split(documentCaptionLink+kind+':')[1];
    if(id)captions.set(id,item.startIndex);
  }
  let start=0;
  for(const paragraph of body?.paragraphs||[]){
    const end=paragraph.startIndex;
    const value=body.dataStream.slice(start,end).replace(/[\x00-\x1f]/g,'').trim();
    if(value&&!Array.from(memberRanges).some(index=>index>=start&&index<=end)&&(kind!=='contents'||paragraph.paragraphStyle?.namedStyleType)){
      const matches=offsets.get(value)||[];matches.push(start);offsets.set(value,matches);
    }
    start=end+1;
  }
  const style=s?.doc?.save().documentStyle?.textStyle,settings=latest.current.page;
  return {width:first?first.pageWidth-first.marginLeft-first.marginRight:(settings.orientation==='portrait'?210-2*settings.margin:297-2*settings.margin)*96/25.4,font:style?.ff||'Arial',size:style?.fs||settings.size,pageFor:(entry:IndexEntry)=>{
    const target=entry.captionId?captions.get(entry.captionId):offsets.get(entry.text)?.[entry.occurrence];
    if(target===undefined)return;
    let index=pages.length-1;
    while(index>=0&&pages[index].st>target)index--;
    return index>=0?index+1:undefined;
  }};
 }
 function getCaret(){
  const s=state.current;
  const selection=s?.injector.get(DocSelectionManagerService).getActiveTextRange()||s?.lastRange;
  if(!selection||selection.segmentId)return size();
  return Math.max(0,Math.min(size(),selection.direction==='backward'?selection.startOffset:selection.endOffset));
 }
 useImperativeHandle(ref,()=>({load,getText,getCaret,getIndexPages,getPages:()=>layoutPages().map(page=>Math.max(0,page.st)),
 getCaptionTarget:kind=>{
  const s=state.current;
  if(!s?.doc||kind==='contents')return;
  const body=s.doc.getBody(),selection=s.injector.get(DocSelectionManagerService).getActiveTextRange()||s.lastRange;
  const offset=Math.min(size(),selection?.startOffset??size());
  if(selection?.segmentId||body.tables?.some((table:{startIndex:number;endIndex:number})=>table.startIndex<=offset&&offset<table.endIndex))return;
  let from=0;
  for(const paragraph of body.paragraphs||[]){
    const end=paragraph.startIndex;
    if(offset<=end){
      const marker=body.customRanges?.find((item:{startIndex:number;properties?:{url?:string}})=>item.startIndex>=from&&item.startIndex<=end&&String(item.properties?.url||'').includes(documentCaptionLink+kind+':'));
      if(marker)return {from,to:Math.min(size(),end+1),id:String(marker.properties?.url).split(documentCaptionLink+kind+':')[1],text:body.dataStream.slice(from,end).replace(/[\x00-\x1f]/g,'').trim()};
      return {from,to:from};
    }
    from=end+1;
  }
 },getIndexRange:(kind,near)=>{
  const body=state.current?.doc?.getBody();
  if(!body)return;
  const ranges=body.customRanges||[];
  const headerOffsets=new Set<number>(ranges.filter((item:any)=>String(item.properties?.url||'').endsWith('#studio-index-block:'+kind)).map((item:any)=>item.startIndex));
  const entryOffsets=new Set<number>(ranges.filter((item:any)=>String(item.properties?.url||'').includes(documentIndexLink+kind+':')).map((item:any)=>item.startIndex));
  const blocks:{from:number;to:number}[]=[];
  let start=0,current:{from:number;to:number}|undefined;
  for(const paragraph of body.paragraphs||[]){
    const end=paragraph.startIndex,contains=(offset:number)=>offset>=start&&offset<=end;
    if(Array.from(headerOffsets).some(contains)){
      current={from:start,to:Math.min(size(),end+1)};
      blocks.push(current);
    }else if(current&&Array.from(entryOffsets).some(contains))current.to=Math.min(size(),end+1);
    else current=undefined;
    start=end+1;
  }
  return near===undefined?blocks[0]:blocks.reduce<typeof blocks[number]|undefined>((closest,block)=>!closest||Math.abs(block.from-near)<Math.abs(closest.from-near)?block:closest,undefined);
 },getSize:size,reveal:(offset)=>{const s=state.current;if(s?.doc)s.doc.setSelection(Math.max(0,Math.min(offset,size())),Math.max(0,Math.min(offset,size())))},getNative:()=>state.current?.doc?.save(),getHTML:()=>{const s=state.current;if(!s?.doc)return pending.current.html;return semanticUniverHeadings(exportUniverImages(s.injector.get(DocHtmlExportService).transformDocumentForHtmlExport(s.doc.save()),convertBodyToHtml))},textBetween:(a,b)=>getText().slice(a,b),target:(operation)=>{
 const s=state.current,r=s?.injector.get(DocSelectionManagerService).getActiveTextRange()||s?.lastRange,start=Math.min(r?.startOffset??size(),r?.endOffset??size()),end=Math.max(r?.startOffset??size(),r?.endOffset??size()),whole=selectionOperations.includes(operation)&&start===end;
 if(localWritingOperations.includes(operation)&&start===end)throw Error('请先选中需要修改的文字');
 let from=whole?0:start,to=whole?size():end,html:string|undefined;
 if(operation==='table_edit'){
 const body=s.doc.getBody(),table=(body.tables||[]).filter((t:any)=>t.startIndex<=start&&start<t.endIndex).sort((a:any,b:any)=>(a.endIndex-a.startIndex)-(b.endIndex-b.startIndex))[0]||((body.tables||[]).length===1?body.tables[0]:null);
 if(!table)throw Error('\u8bf7\u5148\u5c06\u5149\u6807\u70b9\u5165\u9700\u8981\u4fee\u6539\u7684\u8868\u683c');from=table.startIndex;to=table.endIndex;
 if((body.customBlocks||[]).some((block:any)=>block.startIndex>=from&&block.startIndex<to))throw Error('\u542b\u56fe\u7247\u6216\u5bf9\u8c61\u7684\u8868\u683c\u8bf7\u5148\u624b\u52a8\u7f16\u8f91\uff0c\u907f\u514d\u8986\u76d6\u5bf9\u8c61');
 const fragment=s.doc.getDocumentDataModel().sliceBody(from,to);html=exportUniverImages({...s.doc.save(),body:fragment},convertBodyToHtml);
 }
 const text=getText().slice(from,to);if(selectionOperations.includes(operation)){if(!text.trim())throw Error('\u8bf7\u5148\u8f93\u5165\u6b63\u6587');if(text.length>12000)throw Error('\u6b63\u6587\u8d85\u8fc712000\u5b57\u7b26\uff0c\u8bf7\u5148\u9009\u62e9\u8303\u56f4');if(operation!=='table_edit'&&/[\x00-\x09\x0b-\x0c\x0e-\x1f]/.test(text))throw Error('\u8bf7\u4ec5\u9009\u62e9\u6587\u5b57\uff0c\u4e0d\u5305\u542b\u8868\u683c\u6216\u56fe\u7247')}
 return {from,to,text,html,operation,point:operation==='continue'?end:from,whole};
 },insert,replace:(html)=>insert(html,0,size())}));
 function jumpIndex(event:React.MouseEvent<HTMLDivElement>){
  if(!event.shiftKey||event.button!==0||!(event.target instanceof HTMLCanvasElement))return;
  const s=state.current;
  const range=s?.injector.get(DocSelectionManagerService).getActiveTextRange();
  if(!range||range.segmentId)return;
  const offset=range.direction==='backward'?range.startOffset:range.endOffset;
  const body=s.doc.getBody(),ranges=body.customRanges||[];
  const indexRanges=ranges.filter((item:any)=>String(item.properties?.url||'').includes(documentIndexLink));
  const link=indexRanges.find((item:any)=>item.startIndex<=offset&&offset<=item.endIndex+1);
  if(!link)return;
  const parts=String(link.properties.url).split(documentIndexLink)[1].match(/^(contents|figures|tables):(\d+):([^:]+)(?::([a-f0-9-]+))?$/);
  if(!parts)return;
  if(parts[4]){
    const target=ranges.find((item:{startIndex:number;endIndex:number;properties?:{url?:string}})=>String(item.properties?.url||'').endsWith(documentCaptionLink+parts[1]+':'+parts[4]));
    if(target)s.doc.setSelection(target.startIndex,Math.min(size(),target.endIndex+1));
    return;
  }
  let text:string;
  try{text=decodeURIComponent(parts[3]);}catch{return;}
  const wanted=Number(parts[2]);
  let occurrence=0,start=0;
  for(const paragraph of body.paragraphs||[]){
    const end=paragraph.startIndex;
    const value=body.dataStream.slice(start,end).replace(/^[\x00-\x1f]+/,'').trim();
    const isEntry=indexRanges.some((item:any)=>item.startIndex>=start&&item.startIndex<=end);
    if(!isEntry&&value===text&&occurrence++===wanted){
      s.doc.setSelection(start,end);
      return;
    }
    start=end+1;
  }
 }
 function objectOffset(){
  const caret=getCaret();
  const body=state.current?.doc?.getBody();
  for(const range of body?.customRanges||[]){
   if(String(range.properties?.url||'').includes(documentCaptionLink)&&range.startIndex<=caret&&caret<=range.endIndex+1){
    return Math.min(size(),range.endIndex+2);
   }
  }
  return caret;
 }
 async function submitObject(html:string,source?:string){
  const s=state.current;
  if(!s?.doc||!draft||!latest.current.editable)throw Error('当前文档不可编辑');
  const at=draft.offset;
  if(!source){await insert(html,at);return}
  const image=new Image();image.src=source;await image.decode();
  const width=Math.min(draft.kind==='formula'?image.width/2:image.width,480);
  const ok=await s.doc.insertImage({source,imageSourceType:ImageSourceType.BASE64,width,height:width*image.height/image.width,textRange:{startOffset:at,endOffset:at}});
  if(!ok)throw Error('图片插入失败');
  if(html)await insert('<p><br></p>'+html,at+1);
 }
 useEffect(()=>{
  let editorFocused=false;
  function remember(event:Event){
   if(event.target instanceof Node)editorFocused=!!host.current?.contains(event.target);
  }
  function paste(event:ClipboardEvent){
   const root=host.current;
   if(!root||!root.getClientRects().length||!latest.current.editable||draft||!event.clipboardData)return;
   if(!(event.target instanceof Node)||(!root.contains(event.target)&&!(editorFocused&&event.target===document.body)))return;
   const object=pastedObject(event.clipboardData,objectOffset());
   if(!object)return;
   event.stopImmediatePropagation();
   event.preventDefault();
   setDraft(object);
  }
  window.addEventListener('pointerdown',remember,true);
  window.addEventListener('paste',paste,true);
  return ()=>{
   window.removeEventListener('pointerdown',remember,true);
   window.removeEventListener('paste',paste,true);
  };
 },[draft]);
 return <div className="studio-document-editor">{draft&&<DocumentInsert draft={draft} html={semanticUniverHeadings(exportUniverImages(state.current.doc.save(),convertBodyToHtml))} close={()=>setDraft(undefined)} submit={submitObject}/>}
 <div ref={host} onClick={jumpIndex} className="studio-univer-docs" aria-label="Univer Docs"/>
  {indexToolbar&&createPortal(<div className={insertTab?'studio-insert-ribbon':'studio-index-ribbon'} aria-label={ui(insertTab?'插入工具':'开始 · 目录工具')}>{insertTab?(['table','figure','formula'] as const).map((kind,i)=><button type="button" key={kind} disabled={!props.editable} onClick={()=>setDraft({kind,offset:objectOffset()})}>{['表格','图片','公式'][i]}</button>):Object.entries(documentIndexTitles).map(([kind,title])=><button type="button" key={kind} disabled={!props.editable} onClick={()=>props.onIndex(kind as DocumentIndexKind)}>{ui(title)}</button>)}</div>,indexToolbar)}
 </div>;
});
