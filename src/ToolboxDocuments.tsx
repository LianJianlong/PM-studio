import {adaptWriting,applyDocumentLayout,layoutContext} from './document-layout-preview';
import {documentLayoutPlan} from '../shared/document-layout';
import DocumentNavigation from './DocumentNavigation';
import DocumentIndexes,{buildDocumentIndex,documentCaptionLink,type CaptionTarget,type DocumentIndexKind,type IndexPageSettings} from './DocumentIndexes';
import SearchableSelect from './SearchableSelect';
import DocumentRewriteReview from './DocumentRewriteReview';
import {localWritingOperations} from '../shared/document-diff';
import {lazy,Suspense} from 'react';
const AIReadEvidence=lazy(()=>import('./AIReadEvidence'));
import {apiResult} from '../shared/http-result';
import PaneResize,{usePaneWidth,paneStyle} from './PaneResize';
import {Maximize2,Minimize2} from 'lucide-react';
import {safeDocumentCss} from '../shared/document-safe-style';
import {writingOperations,selectionOperations,type WritingOperation} from '../shared/document-writing';
import UniverDocumentEditor,{type DocumentEditorHandle} from './UniverDocumentEditor';
import {useEffect,useRef,useState} from 'react';import DOMPurify from 'dompurify';
import {api,useApi,useApp,useUnsavedChanges,ErrorBox,Modal} from './lib';import {translateUiValue as ui} from './i18n';import {emptyDocument,type StudioDocument} from '../shared/toolbox-document';import './toolbox-documents.css';import './document-ribbon.css';
const clean=(s:string)=>{const sanitized=DOMPurify.sanitize(s,{ADD_ATTR:['style'],FORBID_TAGS:['iframe','style','script','form','video','audio','svg'],FORBID_ATTR:['srcset','onerror']});const tree=new DOMParser().parseFromString(sanitized,'text/html');tree.querySelectorAll<HTMLElement>('[style]').forEach(element=>{for(const property of Array.from(element.style))if(!safeDocumentCss(property,element.style.getPropertyValue(property).trim()))element.style.removeProperty(property)});tree.querySelectorAll('img').forEach(img=>{if(!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(img.getAttribute('src')||''))img.remove()});return tree.body.innerHTML};
export default function ToolboxDocuments({onBusyChange}:{onBusyChange:(v:boolean)=>void}){
 const {project,workspace,tick,notify,navigate,context:appContext}=useApp(),base=`/projects/${project.id}/toolbox-documents`,catalog=useApi<any>(base,tick),tables=useApi<any[]>(`/projects/${project.id}/tables`,tick),models=useApi<any>(`/workspaces/${workspace.id}/ai-configs`,tick);
 const [aiWidth,setAiWidth]=usePaneWidth('document-ai',310,260,720),[paneBounds,setPaneBounds]=useState({width:window.innerWidth,viewport:window.innerWidth}),workbench=useRef<HTMLDivElement>(null);

 const [webSearch,setWebSearch]=useState(false);
 const [operation,setOperation]=useState<WritingOperation>('draft'),[candidates,setCandidates]=useState<any[]>([]),[target,setTarget]=useState<any>(null),[selectedText,setSelectedText]=useState('');
 const [wordCount,setWordCount]=useState(0);
 const [navigationRevision,setNavigationRevision]=useState(0);
 useEffect(()=>{const timer=setTimeout(()=>setNavigationRevision(value=>value+1),350);return()=>clearTimeout(timer)},[]);
 const [indexDialog,setIndexDialog]=useState<{kind:DocumentIndexKind;html:string;caret:number;pages:IndexPageSettings;caption?:CaptionTarget}|null>(null);
 const [maximized,setMaximized]=useState(false);
 const [aiOpen,setAiOpen]=useState(()=>window.innerWidth>1000);
 const [doc,setDoc]=useState<StudioDocument>({...emptyDocument,name:ui('未命名文档')}),[dirty,setDirty]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[panel,setPanel]=useState<'none'|'page'>('none'),[preview,setPreview]=useState(''),[frameLoaded,setFrameLoaded]=useState(false),[sourceIds,setSourceIds]=useState<string[]>([]),[provider,setProvider]=useState(''),[prompt,setPrompt]=useState(''),[aiContext,setAiContext]=useState(true),[aiWrite,setAiWrite]=useState(false),[proposal,setProposal]=useState<any>(null),[folderName,setFolderName]=useState('');
 const locked=useRef(false),mounted=useRef(true);const perms=catalog.data?.permissions||{},writable=!!perms.create;
 const editorRef=useRef<DocumentEditorHandle>(null),revision=useRef(0);
 useEffect(()=>{
  const timer=setTimeout(()=>{
   const text=editorRef.current?.getText()||'';
   let count=0;
   const remaining=text.replace(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu,()=>{count++;return ' '});
   setWordCount(count+(remaining.match(/[\p{L}\p{N}]+/gu)?.length||0));
  },120);
  return ()=>clearTimeout(timer);
 },[navigationRevision]);
 const importInput=useRef<HTMLInputElement>(null);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;onBusyChange(false)}},[onBusyChange]);useUnsavedChanges(dirty||busy);
 useEffect(()=>{if(!maximized)return;document.body.classList.add('word-document-maximized');const escape=(event:KeyboardEvent)=>{if(event.key==='Escape')setMaximized(false)};document.addEventListener('keydown',escape);return()=>{document.body.classList.remove('word-document-maximized');document.removeEventListener('keydown',escape)}},[maximized]);
 useEffect(()=>{const node=workbench.current;if(!node)return;const observer=new ResizeObserver(()=>setPaneBounds({width:node.clientWidth,viewport:window.innerWidth}));observer.observe(node);return()=>observer.disconnect()},[]);
 const [navWidth,setNavWidth]=usePaneWidth('document-navigation',185,150,520);
 const maxNavWidth=Math.max(150,Math.min(520,paneBounds.width-280-(aiOpen&&paneBounds.viewport>900?260:0)));
 const effectiveNavWidth=Math.min(navWidth,maxNavWidth);
 const maxAiWidth=Math.max(260,Math.min(720,paneBounds.viewport<=900?paneBounds.viewport-20:paneBounds.width-effectiveNavWidth-280)),effectiveAiWidth=Math.min(aiWidth,maxAiWidth);
 const enabled=(models.data?.configs||[]).filter((c:any)=>c.enabled),selectedProvider=provider||enabled[0]?.provider||'';
 async function action(fn:()=>Promise<void>){if(locked.current)return;locked.current=true;setBusy(true);onBusyChange(true);setError('');try{await fn()}catch(e:any){if(mounted.current)setError(e.message)}finally{locked.current=false;if(mounted.current){setBusy(false);onBusyChange(false)}}}
 const leave=()=>!dirty||confirm(ui('有未保存的内容，确定离开？'));
 function changed(patch:Partial<StudioDocument>){if(!writable||busy)return;revision.current++;setDoc(d=>({...d,...patch}));setDirty(true);setPreview('');setProposal(null);setCandidates([]);setTarget(null)}
 async function startDraft(name:string,content:string,edited:boolean){
  const editor=editorRef.current;
  if(!editor)return;
  await editor.load(content,undefined,emptyDocument.page);
  setDoc({...emptyDocument,name});setSaved(null);
  revision.current++;
  setNavigationRevision(value=>value+1);
  setDirty(edited);setAiWrite(false);setWebSearch(false);setPreview('');setIndexDialog(null);
  setProposal(null);setCandidates([]);setTarget(null);
 }
 function fresh(){
  if(locked.current||!writable||!leave())return;
  void action(()=>startDraft(ui('未命名文档'),'<p></p>',false));
 }
 function importFile(file?:File){
  if(!file||!writable||locked.current||!leave())return;
  const format=file.name.split('.').at(-1)?.toLowerCase();
  if(!format||!['doc','docx','ofd'].includes(format)){setError(ui('请选择 DOC、DOCX 或 OFD 文件'));return;}
  if(file.size>500*1024*1024){setError(ui('导入文件不能超过500MB'));return;}
  void action(async()=>{
   const response=await fetch('/api'+base+'/import',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Document-Format':format},body:file});
   const result=await apiResult<{content:string}>(response,'POST');
   if(!mounted.current)return;
   await startDraft(file.name.slice(0,-format.length-1).trim().slice(0,120)||ui('未命名文档'),clean(result.content),true);
   notify(ui('文档已导入，可编辑并另存为'));
  });
 }
 const snapshot=()=>({name:doc.name,folder_id:null,page:doc.page,content:clean(editorRef.current?.getHTML()||'<p></p>')});
 const [output,setOutput]=useState<'print'|'save'|null>(null);
 const [saved,setSaved]=useState<{name:string;format:string;version:string;location:string}|null>(null);
 const [format,setFormat]=useState('docx'),[filename,setFilename]=useState('');
 const [printers,setPrinters]=useState<string[]>([]),[printer,setPrinter]=useState(''),[copies,setCopies]=useState(1);
 function printPreview(){
  void action(async()=>{
   const r=await api(base+'/print/preview','POST',snapshot());
   if(mounted.current){setPreview(r.html);setFrameLoaded(false)}
  });
 }
 function choosePrint(){
  void action(async()=>{
   const options=await api<string[]>(base+'/printers');
   if(!options.length)throw Error('服务器尚未配置打印机');
   setPrinters(options);setPrinter(options[0]);setCopies(1);setOutput('print');
  });
 }
 function chooseSave(){
  setFilename(doc.name.trim());setFormat(saved?.format||'docx');setOutput('save');
 }
 function save(name=doc.name.trim(),extension=saved?.format||'docx'){
  void action(async()=>{
   const version=saved?.name===name&&saved.format===extension?saved.version:undefined;
   const result=await api(base+'/output','POST',{...snapshot(),action:'save',format:extension,name,version});
   setSaved({name,format:extension,version:result.version,location:result.location});
   setDoc(value=>({...value,name}));setDirty(false);setOutput(null);
   notify('已保存到服务器 · '+result.filename);
  });
 }
 function confirmPrint(){
  void action(async()=>{
   const result=await api(base+'/output','POST',{...snapshot(),action:'print',printer,copies});
   setOutput(null);notify('已提交服务器打印队列 · '+result.job);
  });
 }
 function generate(){
  void action(async()=>{
   const editor=editorRef.current;
   if(!editor)return;
   const request=prompt.trim()||ui(writingOperations[operation]);
   const automaticLayout=!sourceIds.length&&operation==='draft'&&aiContext&&editor.getText().trim()&&/(?:调整|修改|改成|更新|生成|插入|添加|设置|增设|改为|换成|改用|统一|重排|加上|用|排版).{0,30}(?:目录|标题|提纲|大纲|字体|字号|宋体|黑体|楷体)|(?:目录|标题|提纲|大纲|字体|字号).{0,16}(?:改|调|更新|设|换)|\b(?:format|restyle|rename|change|update|add|insert)\b.{0,45}\b(?:font|heading|title|outline|table of contents|list of figures|list of tables)\b/i.test(request);
   const mode=automaticLayout?'layout':operation;
   const range=editor.target(mode);
   const current=mode==='layout'||aiContext?clean(editor.getHTML()):'';
   const requestRevision=revision.current;
   if(mode==='layout'&&!aiContext)throw Error(ui('调整结构需启用「引用当前正文」'));
   const input=mode==='layout'
    ?{layout_context:layoutContext(current)}
    :{web_search:webSearch,selected_html:range.html||'',selected_text:selectionOperations.includes(mode)?range.text:'',before_text:aiContext?editor.textBetween(Math.max(0,range.point-6000),range.point).slice(-6000):'',after_text:aiContext?editor.textBetween(range.to,Math.min(editor.getSize(),range.to+6000)).slice(0,6000):'',current_text:aiContext?editor.getText().slice(0,30000):'',...(sourceIds.length?{table_ids:sourceIds}:{})};
   const result=await api(`/projects/${project.id}/ai/document-draft`,'POST',{provider:selectedProvider,prompt:request,operation:mode,...input});
   if(!mounted.current)return;
   const content=clean(mode==='layout'
    ?applyDocumentLayout(current,documentLayoutPlan.parse(result.layout),kind=>editor.getIndexPages(kind))
    :mode==='question'?result.content:adaptWriting(clean(result.content),current,doc.page));
   if(mode==='layout'&&content===current)throw Error(ui('这次排版方案没有改变文稿'));
   const next={...result,content,target:range,revision:requestRevision};
   setTarget(range);
   setCandidates(items=>items.length&&JSON.stringify(items[0].target)===JSON.stringify(range)?[...items.slice(-2),next]:[next]);
   setProposal(next);
  });
 }
 function adopt(html:string,from:number,to?:number){
  void action(async()=>{
    const editor=editorRef.current;
    if(!editor)throw Error('Editor not ready');
    await editor.insert(clean(html),from,to);
    editor.reveal(from);
    setProposal(null);setCandidates([]);setTarget(null);
    notify(ui('已写入当前文稿'));
  });
 }
 function applyTarget(){
  const editor=editorRef.current;
  if(!editor||!target||!proposal)return;
  if(!writable||!aiWrite||proposal.revision!==revision.current){
    setError(ui('文稿已变化或当前未允许采用，请重新生成'));return;
  }
  if(target.operation==='layout'){
    void action(async()=>{
      if(proposal.content.includes('<img')){
        await editor.load(proposal.content,undefined,doc.page);
        revision.current++;
        setNavigationRevision(value=>value+1);
        setDirty(true);
      }else await editor.replace(proposal.content);
      setProposal(null);setCandidates([]);setTarget(null);
      notify(ui('已应用排版方案'));
    });
    return;
  }
  if(selectionOperations.includes(target.operation)&&editor.textBetween(target.from,target.to)!==target.text){
    setError(ui('所选文字已变化，请重新生成'));return;
  }
  adopt(proposal.content,target.from,target.to);
 }
 const toolsDisabled=!writable||busy||!!preview;
 return <div className={'word-tool'+(maximized?' word-is-maximized':'')} data-doc-panel={panel} data-note-dirty={dirty} onKeyDown={e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();if(perms.export&&!busy&&doc.name.trim())save()}}}>
 <div className="word-filebar"><details className="word-doc-menu" onBlur={event=>{if(event.relatedTarget&&!event.currentTarget.contains(event.relatedTarget as Node))event.currentTarget.open=false}} onKeyDown={event=>{if(event.key==='Escape'){event.stopPropagation();event.currentTarget.open=false;}}}><summary>{ui('文档')} ▾</summary><div className="word-doc-menu-panel"><div className="word-doc-menu-actions" onClick={event=>{if((event.target as Element).closest('button:not(:disabled)')){const menu=event.currentTarget.closest<HTMLDetailsElement>('.word-doc-menu');if(menu)menu.open=false;}}}><button disabled={!perms.create||busy} onClick={fresh}>{ui('新建文档')}</button><button disabled={!writable||busy} onClick={()=>importInput.current?.click()}>{ui('导入文档')}</button><button disabled={busy} onClick={()=>setPanel(panel==='page'?'none':'page')}>{ui('页面设置')}</button><button disabled={busy} onClick={()=>setAiOpen(v=>!v)}>{ui('AI写作')}</button><button disabled={busy||!perms.export} onClick={()=>printPreview()}>{ui('打印预览')}</button><button disabled={busy||!perms.export} onClick={()=>save()}>保存</button><button disabled={busy||!perms.export} onClick={chooseSave}>另存为</button><button disabled={busy||!perms.export} onClick={choosePrint}>打印</button></div></div></details><input aria-label={ui('文档名称')} value={doc.name} maxLength={120} disabled={!writable||busy} onChange={e=>changed({name:e.target.value})}/><div className="word-file-actions" role="group" aria-label={ui('文档操作')}><button type="button" disabled={!writable||busy} title={ui('打开 DOC、DOCX 或 OFD 文档')} onClick={()=>importInput.current?.click()}>{ui('打开')}</button><button type="button" disabled={busy||!perms.export||!doc.name.trim()} title={ui('保存到服务器')} onClick={()=>save()}>{ui('保存')}</button><button type="button" disabled={busy||!perms.export} onClick={chooseSave}>另存为</button><button type="button" disabled={busy||!perms.export} onClick={choosePrint}>{ui('打印')}</button><button type="button" disabled={busy||!perms.export} onClick={()=>printPreview()}>{ui('预览')}</button></div><button className="word-maximize-button" title={ui(maximized?'退出最大化（Esc）':'最大化文档')} aria-label={ui(maximized?'退出最大化':'最大化文档')} onClick={()=>setMaximized(v=>!v)}>{maximized?<Minimize2 size={16}/>:<Maximize2 size={16}/>}</button><input ref={importInput} type="file" accept=".doc,.docx,.ofd" hidden onChange={event=>{const file=event.target.files?.[0];event.target.value='';importFile(file)}}/><span className="help">{ui(busy?'处理中':dirty?'文稿有未保存的改动':saved?'已保存 · '+saved.name+'.'+saved.format:'保存至服务器个人目录')}</span></div>
 {(error||catalog.error||models.error)&&<ErrorBox message={ui(error||catalog.error||models.error)}/>}

 <div ref={workbench} style={{...paneStyle('--document-ai-width',effectiveAiWidth),...paneStyle('--document-nav-width',effectiveNavWidth)}} className={'word-workbench'+(aiOpen?' has-ai':'')}><DocumentNavigation key={doc.id||'draft'} editor={editorRef} revision={navigationRevision}/>
 <PaneResize name="调整文档导航栏宽度" width={effectiveNavWidth} onChange={setNavWidth} minimum={150} maximum={maxNavWidth}/>
 <main className="word-main">
 {panel==='page'&&<section className="word-options"><label>{ui('显示页码')}<input type="checkbox" aria-label={ui('显示页码')} checked={doc.page.page_numbers||false} disabled={!writable||busy} onChange={e=>changed({page:{...doc.page,page_numbers:e.target.checked}})}/></label><label>{ui('纸张方向')}<select aria-label={ui('纸张方向')} value={doc.page.orientation} disabled={!writable||busy} onChange={e=>changed({page:{...doc.page,orientation:e.target.value as any}})}><option value="portrait">{ui('纵向')}</option><option value="landscape">{ui('横向')}</option></select></label><label>{ui('页边距（毫米）')}<input aria-label={ui('页边距（毫米）')} type="number" min={10} max={30} value={doc.page.margin} disabled={!writable||busy} onChange={e=>changed({page:{...doc.page,margin:Number(e.target.value)}})}/></label><label>{ui('页眉')}<input aria-label={ui('页眉')} value={doc.page.header} maxLength={300} disabled={!writable||busy} onChange={e=>changed({page:{...doc.page,header:e.target.value}})}/></label><label>{ui('页脚')}<input aria-label={ui('页脚')} value={doc.page.footer} maxLength={300} placeholder="{{日期}}" disabled={!writable||busy} onChange={e=>changed({page:{...doc.page,footer:e.target.value}})}/></label><label>{ui('默认字体')}<select aria-label={ui('默认字体')} value={doc.page.font} disabled={!writable||busy} onChange={e=>changed({page:{...doc.page,font:e.target.value as any}})}>{[['song','宋体'],['hei','黑体'],['kai','楷体'],['system','默认字体'],['arial','Arial'],['times','Times New Roman']].map(([v,t])=><option key={v} value={v}>{ui(t)}</option>)}</select></label></section>}

 {preview&&<div className="word-preview-bar"><button onClick={()=>setPreview('')}>{ui('返回编辑')}</button><button className="primary" disabled={!frameLoaded} onClick={choosePrint}>{ui('打印')}</button><span className="help">{ui('打印使用当前编辑稿，不会自动保存。')}</span></div>}
 {indexDialog&&<DocumentIndexes kind={indexDialog.kind} html={indexDialog.html} pages={indexDialog.pages} caption={indexDialog.caption} onCaption={(name,number)=>void action(async()=>{
   const editor=editorRef.current,target=indexDialog.caption;
   if(!editor||!target||!writable)return;
   const paragraph=document.createElement('p'),link=document.createElement('a');
   link.setAttribute('href',documentCaptionLink+indexDialog.kind+':'+(target.id||crypto.randomUUID()));
   link.textContent=(indexDialog.kind==='figures'?'图 ':'表 ')+number+' '+name;
   paragraph.append(link);
   await editor.insert(paragraph.outerHTML,target.from,target.to);
   setIndexDialog(null);
 })} existing={!!editorRef.current?.getIndexRange(indexDialog.kind)} onClose={()=>setIndexDialog(null)} onInsert={(title,entries,indent,position)=>void action(async()=>{
   const editor=editorRef.current;
   if(!editor||!writable)return;
   const {kind,caret}=indexDialog;
   const range=position==='update'?editor.getIndexRange(kind,caret):undefined;
   if(position==='update'&&!range)throw Error(ui('找不到待更新的目录'));
   const from=range?.from??(position==='start'?0:position==='end'?editor.getSize():caret);
   const before=editor.textBetween(Math.max(0,from-1),from);
   const atMiddle=from>0&&before!=='\r'&&before!=='\n';
   const html=buildDocumentIndex(kind,title,entries,indent,indexDialog.pages);
   await editor.insert((atMiddle?'<p><br></p>':'')+html,from,range?.to);
   await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
   const updated=buildDocumentIndex(kind,title,entries,indent,editor.getIndexPages(kind));
   const written=editor.getIndexRange(kind,from);
   // Compare rendered text only; directory links receive a new internal ID on paste.
   if(written&&updated!==html)await editor.insert(updated,written.from,written.to);
   setIndexDialog(null);
 })}/>}
 <div className="word-univer-space" onKeyDownCapture={e=>{if(busy)e.preventDefault()}} style={{pointerEvents:busy?'none':undefined,display:preview?'none':undefined}}><UniverDocumentEditor ref={editorRef} editable={writable} onIndex={kind=>{const editor=editorRef.current;if(editor&&writable&&!locked.current)setIndexDialog({kind,html:editor.getHTML(),caret:editor.getCaret(),pages:editor.getIndexPages(kind),caption:editor.getCaptionTarget(kind)})}} page={doc.page} onError={setError} onSelection={setSelectedText} onChange={()=>{setNavigationRevision(value=>value+1);revision.current++;setDirty(true);setPreview('');setProposal(null);setCandidates([]);setTarget(null)}}/></div>
 {preview&&<iframe key={preview} className="word-print-frame" title={ui('文档打印预览')} sandbox="" srcDoc={preview} onLoad={()=>setFrameLoaded(true)}/>}
 {output&&<Modal title={output==='save'?'另存为':'服务器打印'} onClose={()=>{if(!busy)setOutput(null)}}>
  <div className="document-index-settings">
   {output==='save'?<>
    <label>文件名<input value={filename} maxLength={120} onChange={event=>setFilename(event.target.value)}/></label>
    <label>文件格式<select value={format} onChange={event=>setFormat(event.target.value)}>
     <option value="docx">Word (.docx)</option><option value="doc">Word 97–2003 (.doc)</option>
     <option value="pdf">PDF (.pdf)</option><option value="ofd">OFD（图像版）(.ofd)</option><option value="html">网页 (.html)</option>
    </select></label>
    <small>服务器个人目录 / 当前项目 / {filename}.{format}</small>
    <button className="primary" disabled={busy||!filename.trim()} onClick={()=>save(filename.trim(),format)}>确认保存</button>
   </>:<>
    <label>打印机<select value={printer} onChange={event=>setPrinter(event.target.value)}>{printers.map(name=><option key={name}>{name}</option>)}</select></label>
    <label>份数<input type="number" min={1} max={100} value={copies} onChange={event=>setCopies(Number(event.target.value))}/></label>
    <button className="primary" disabled={busy||!Number.isInteger(copies)||copies<1||copies>100} onClick={confirmPrint}>确认打印</button>
   </>}
   {error&&<ErrorBox message={error}/>}
  </div>
 </Modal>}
 <footer className="word-count-status">{ui('字数')} {wordCount.toLocaleString()}</footer>
 </main>{aiOpen&&<aside className="word-ai-sidebar"><PaneResize name="调整AI写作栏宽度" width={effectiveAiWidth} onChange={setAiWidth} minimum={260} maximum={maxAiWidth} direction={-1}/><div className="word-ai-heading"><strong>{ui('AI写作')}</strong><button onClick={()=>setAiOpen(false)} aria-label={ui('收起AI写作')}>×</button></div><section className="word-ai"><div className="word-option-row"><strong>{ui('AI写作')}</strong><select aria-label={ui('模型服务')} value={selectedProvider} disabled={busy} onChange={e=>{setProvider(e.target.value);setProposal(null);setCandidates([]);setTarget(null)}}><option value="">{ui('选择模型服务')}</option>{enabled.map((c:any)=><option key={c.provider} value={c.provider}>{c.provider} · {c.model}</option>)}</select><div className="word-writing-toggle-row"><label><input type="checkbox" checked={aiContext} disabled={busy} onChange={e=>{setAiContext(e.target.checked);setProposal(null);setCandidates([]);setTarget(null)}}/>{ui('引用当前正文')}</label><label><input type="checkbox" checked={aiWrite} disabled={busy} onChange={e=>setAiWrite(e.target.checked)}/>{ui('允许采用AI草稿')}</label><label><input type="checkbox" checked={webSearch} disabled={busy} onChange={e=>{setWebSearch(e.target.checked);setProposal(null);setCandidates([]);setTarget(null)}}/>{ui('\u8054\u7f51\u641c\u7d22')}</label></div></div>{webSearch&&<div className="word-web-controls"><small>{ui('\u7531AI\u81ea\u52a8\u68c0\u7d22\u516c\u5f00\u8d44\u6599\uff0c\u7ed3\u5408\u5f53\u524d\u6b63\u6587\u548c\u6388\u6743\u6570\u636e\u6574\u7406\uff1b\u641c\u7d22\u670d\u52a1\u53ef\u80fd\u4f7f\u7528\u914d\u989d\u3002')}</small></div>}<p className="word-business-boundary">{ui('\u4e1a\u52a1\u6570\u636e\u53ea\u8bfb\uff0cAI\u5199\u4f5c\u4ec5\u4fee\u6539\u6587\u6863')} <button type="button" disabled={busy} onClick={()=>navigate('ai')}>{ui('\u4e1a\u52a1\u6570\u636e\u53d8\u66f4\u8bf7\u5230AI\u52a9\u624b')}</button></p><div className="word-writing-actions">{Object.entries(writingOperations).map(([key,label])=><button key={key} disabled={busy} title={ui(localWritingOperations.includes(key)?'先选中文字，再输入要求并发送':'选择操作后输入要求并发送')} className={operation===key?'active':''} onClick={()=>{setOperation(key as WritingOperation);setProposal(null);setCandidates([]);setTarget(null)}}>{ui(label)}</button>)}</div><p className="word-selection-note">{selectedText?ui('已选文字')+' '+selectedText.length+' / 12000':ui('局部改写需先选中文字；续写使用当前光标位置。')}</p><textarea aria-label={ui('文档写作要求')} value={prompt} maxLength={6000} disabled={busy} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&e.keyCode!==229){e.preventDefault();if(!busy&&selectedProvider&&(prompt.trim()||operation!=='draft'))generate()}}} onChange={e=>{setPrompt(e.target.value);setProposal(null);setCandidates([]);setTarget(null)}} placeholder={ui('输入写作或排版要求，例如：统一正文为宋体 12 磅，更新目录')}/><p className="word-send-hint">{ui('Enter发送，Shift+Enter换行')}</p><div className="word-option-row word-writing-compose-actions"><SearchableSelect aria-label={ui('AI引用数据表')} value="" disabled={busy} onChange={e=>{if(e.target.value)setSourceIds(ids=>[...new Set([...ids,e.target.value])]);setProposal(null);setCandidates([]);setTarget(null)}}><option value="">{ui('添加引用表')}</option>{tables.data?.filter((t:any)=>t.lifecycle==='active').map((t:any)=><option key={t.id} value={t.id}>{[appContext?.departments?.find((d:any)=>d.id===t.department_id)?.name,t.name].filter(Boolean).join(' / ')}</option>)}</SearchableSelect>{sourceIds.map(id=><button type="button" disabled={busy} key={id} onClick={()=>{setSourceIds(ids=>ids.filter(item=>item!==id));setProposal(null);setCandidates([]);setTarget(null)}}>{tables.data?.find(t=>t.id===id)?.name} ×</button>)}<button disabled={busy||!selectedProvider||(operation==='draft'&&!prompt.trim())} onClick={generate}>{ui(busy?'处理中':'发送')}</button><span className="help">{ui('仅发送写作要求、已选正文及授权数据；不发送图片。')}</span></div>{proposal&&<><div className="word-writing-candidates">{target&&<button className="primary" disabled={!aiWrite||toolsDisabled} onClick={applyTarget}>{ui(target.operation==='layout'?'确认应用排版':'确认写入文稿')}</button>}{candidates.map((candidate,index)=><button className={proposal===candidate?'active':''} key={index} onClick={()=>{setProposal(candidate);setTarget(candidate.target)}}>{ui('方案')} {index+1}</button>)}<button disabled={busy} onClick={generate}>{ui('再生成一个')}</button></div>{target?.text&&selectionOperations.includes(target.operation)&&!localWritingOperations.includes(target.operation)&&<details className="word-writing-original"><summary>{ui('原文对照')}</summary><p>{target.text}</p></details>}<Suspense fallback={null}><AIReadEvidence result={proposal} project={project.id}/></Suspense>{proposal.evidence?.length>0&&<p className="help">{ui('\u5df2\u8bfb\u53d6\u6388\u6743\u6570\u636e')} {proposal.evidence.length} {ui('\u6b65')}</p>}<div className="word-ai-proposal word-writing-preview">{proposal.web&&<small>{proposal.web.provider} · {proposal.web.sources.length} 条来源见文末</small>}{target&&localWritingOperations.includes(target.operation)?<DocumentRewriteReview before={target.text} html={clean(proposal.content)}/>:<div dangerouslySetInnerHTML={{__html:clean(proposal.content)}}/>}</div><details className="word-writing-help"><summary>{ui('写入说明')}</summary><p className="help">{ui('确认后写入当前文稿，可保存至服务器个人目录。')}</p></details><div className="word-option-row word-writing-accept">{target?.operation!=='layout'&&!localWritingOperations.includes(target?.operation)&&<details className="word-writing-more"><summary>{ui('更多采用方式')}</summary><button className="primary" disabled={!aiWrite||toolsDisabled} onClick={()=>{adopt(proposal.content,editorRef.current?.getSize()||0)}}>{ui('确认追加到正文')}</button>{(!target||['draft','outline'].includes(target.operation))&&<button disabled={!aiWrite||toolsDisabled} onClick={()=>{if(confirm(ui('用预览内容替换全部正文（包括现有图片和表格），可撤销。是否继续？'))){adopt(proposal.content,0,editorRef.current?.getSize()||0)}}}>{ui('确认替换正文')}</button>}</details>}<button disabled={busy} onClick={()=>{setProposal(null);setCandidates([]);setTarget(null)}}>{ui('放弃草稿')}</button></div></>}</section></aside>}</div></div>
}
function promptFolderName(current:string){return window.prompt(ui('文件夹名称'),current)?.trim()||''}
