import {buildDocumentIndex,collectDocumentIndex,documentIndexTitles,type DocumentIndexKind,type IndexPageSettings} from './DocumentIndexes';
import type {DocumentLayoutPlan} from '../shared/document-layout';
import type {StudioDocument} from '../shared/toolbox-document';
import {translateUiValue as ui} from './i18n';

const kinds=['contents','figures','tables'] as const;
const fontNames={song:'Songti SC',hei:'Heiti SC',kai:'Kaiti SC',system:'Arial',arial:'Arial',times:'Times New Roman'};
const heading=/^H([1-6])$/;
const parse=(html:string)=>new DOMParser().parseFromString(html,'text/html');
const indexSelector='a[href*="#studio-index-block:"],a[href*="#studio-index:"]';
const isIndex=(el:Element)=>!!el.querySelector(indexSelector);
const editable=(el:Element)=>el.matches('p,h1,h2,h3,h4,h5,h6')&&!el.querySelector('img,table,math,a[href*="#studio-caption:"]');
const blocks=(tree:Document)=>Array.from(tree.body.children).filter(el=>!isIndex(el));
function indexHeader(el:Element,kind:DocumentIndexKind){
  return el.querySelector('a[href$="#studio-index-block:'+kind+'"]');
}
export function layoutContext(html:string){
  const tree=parse(html),all=blocks(tree);
  return {
    blocks:all.slice(0,400).map((el,i)=>{
      const level=heading.exec(el.tagName)?.[1];
      return {number:i+1,kind:editable(el)?level?'heading':'paragraph':'protected',text:editable(el)?(el.textContent||'').trim().slice(0,800):'',...(level?{level:Number(level)}:{})};
    }),
    indexes:kinds.filter(kind=>tree.body.querySelector('a[href$="#studio-index-block:'+kind+'"]')),
    truncated:all.length>400
  };
}
function style(elements:HTMLElement[],font?:string,size?:number,override=false){
  for(const el of elements){
    if(font&&(override||!el.style.fontFamily))el.style.fontFamily=font;
    if(size&&(override||!el.style.fontSize))el.style.fontSize=size+'pt';
  }
}
function styledText(root:ParentNode){
  return Array.from(root.querySelectorAll<HTMLElement>('p,h1,h2,h3,h4,h5,h6,li,td,th,span,a,strong,em,b,i,u,s,sub,sup'));
}
export function adaptWriting(html:string,current:string,page:StudioDocument['page']){
  const tree=parse(html),source=parse(current);
  for(const el of styledText(tree.body)){
    if(el.parentElement?.closest('p,h1,h2,h3,h4,h5,h6,li,td,th,span,a'))continue;
    const example=source.body.querySelector<HTMLElement>(el.tagName.toLowerCase()),run=example?.querySelector<HTMLElement>('span[style]');
    const font=example?.style.fontFamily||run?.style.fontFamily||fontNames[page.font];
    if(!el.style.fontFamily)el.style.fontFamily=font;
    const size=example?.style.fontSize||run?.style.fontSize;
    if(!el.style.fontSize&&(size||!heading.test(el.tagName)))el.style.fontSize=size||page.size+'pt';
  }
  return tree.body.innerHTML;
}
export function applyDocumentLayout(html:string,plan:DocumentLayoutPlan,pages?:(kind:DocumentIndexKind)=>IndexPageSettings){
  const tree=parse(html),original=blocks(tree);
  if(!original.length&&!plan.edits.length)throw Error(ui('文档没有可调整的正文'));
  for(const edit of plan.edits){
    const current=original[edit.number-1] as HTMLElement|undefined;
    if(edit.number!==0&&(!current||!editable(current)))throw Error(ui('方案引用了无法修改的段落，请重新生成'));
    if(edit.number===0&&!edit.title)throw Error(ui('新增标题需要标题文字'));
    let result=current;
    if(!current||edit.level!==undefined){
      const level=edit.level??1;
      result=tree.createElement(level?'h'+level:'p');
      if(current){
        result.style.cssText=current.style.cssText;
        result.append(...Array.from(current.childNodes));
        current.replaceWith(result);
        original[edit.number-1]=result;
      }else tree.body.append(result);
    }
    if(edit.title!==undefined)result!.textContent=edit.title;
    style([result!,...styledText(result!)],edit.font,edit.size,true);
  }
  for(const kind of kinds){
    const requested=plan.indexes.find(change=>change.kind===kind);
    const headers=Array.from(tree.body.children).filter(el=>indexHeader(el,kind));
    if(!headers.length&&!requested)continue;
    const entries=collectDocumentIndex(tree.body.innerHTML,kind,requested?.depth??6);
    if(requested?.action==='ensure'&&!entries.length)throw Error(ui('没有匹配的标题或题注，无法生成目录'));
    const title=requested?.title||headers[0]?.textContent?.trim()||ui(documentIndexTitles[kind]);
    const fresh=requested?.action==='remove'?'':buildDocumentIndex(kind,title,entries,true,pages?.(kind));
    if(!headers.length){if(fresh)tree.body.insertAdjacentHTML('afterbegin',fresh);continue;}
    headers.forEach((header,i)=>{
      let next=header.nextElementSibling;
      while(next?.querySelector('a[href*="#studio-index:'+kind+':"]')){
        const entry=next;next=next.nextElementSibling;entry.remove();
      }
      if(i===0&&fresh)header.insertAdjacentHTML('beforebegin',fresh);
      header.remove();
    });
  }
  if(plan.font||plan.size){
    const overrides=original.flatMap((element,index)=>plan.edits.filter(edit=>edit.number===index+1&&(edit.font||edit.size)).map(edit=>({element,edit})));
    const body=styledText(tree.body);
    style(body,plan.font,plan.size,true);
    for(const {element,edit} of overrides)style([element as HTMLElement,...styledText(element)],edit.font,edit.size,true);
  }
  return tree.body.innerHTML;
}
