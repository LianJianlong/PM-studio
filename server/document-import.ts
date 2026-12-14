import {execFile} from 'node:child_process';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,posix} from 'node:path';
import {promisify} from 'node:util';
import yauzl from 'yauzl';
import {SaxesParser} from 'saxes';
import {escapeDocument} from '../shared/toolbox-document.ts';
import {requireThat} from './auth.ts';
import {cleanDocument} from './document-content.ts';

export const documentImportLimit=500*1024*1024;
type XmlNode={name:string;attrs:Record<string,string>;children:XmlNode[];text:string};
const local=(name:string)=>name.split(':').at(-1)!;
const find=(node:XmlNode,name:string)=>node.children.find(child=>child.name===name);
function parseXml(xml:string){
  const root:XmlNode={name:'root',attrs:{},children:[],text:''};
  const stack=[root];
  const parser=new SaxesParser();
  let nodes=0;
  parser.on('doctype',()=>{throw Error('文档 XML 不允许声明 DTD');});
  parser.on('opentag',tag=>{
    requireThat(stack.length<128&&++nodes<=250000,400,'文档结构过于复杂');
    const node:XmlNode={name:local(tag.name),attrs:Object.fromEntries(Object.entries(tag.attributes).map(([key,value])=>[local(key),String(value)])),children:[],text:''};
    stack.at(-1)!.children.push(node);
    stack.push(node);
  });
  parser.on('text',text=>{stack.at(-1)!.text+=text});
  parser.on('cdata',text=>{stack.at(-1)!.text+=text});
  parser.on('closetag',()=>{stack.pop()});
  parser.write(xml).close();
  return root;
}

async function archiveXml(bytes:Buffer,read:(get:(name:string)=>Promise<XmlNode>)=>Promise<string>){
  const zip=await new Promise<yauzl.ZipFile>((resolve,reject)=>yauzl.fromBuffer(bytes,{lazyEntries:true,autoClose:false},(error,result)=>error||!result?reject(error):resolve(result)));
  try{
    const entries=new Map<string,yauzl.Entry>();
    let entryCount=0;
    await new Promise<void>((resolve,reject)=>{
      zip.on('error',reject);zip.on('end',resolve);
      zip.on('entry',entry=>{
        if(++entryCount>4000){reject(Error('文档压缩包条目过多'));return;}
        entries.set(entry.fileName,entry);zip.readEntry();
      });
      zip.readEntry();
    });
    let expanded=0;
    return await read(async name=>{
      const entry=entries.get(name);
      requireThat(entry,400,'文档缺少必要文件');
      expanded+=entry.uncompressedSize;
      requireThat(expanded<=20*1024*1024,400,'文档解压后的 XML 过大');
      const stream=await new Promise<NodeJS.ReadableStream>((resolve,reject)=>zip.openReadStream(entry,(error,stream)=>error||!stream?reject(error):resolve(stream)));
      const chunks:Buffer[]=[];
      for await(const chunk of stream)chunks.push(Buffer.from(chunk));
      const buffer=Buffer.concat(chunks);
      const encoding=buffer[0]===0xff&&buffer[1]===0xfe?'utf-16le':buffer[0]===0xfe&&buffer[1]===0xff?'utf-16be':'utf-8';
      return parseXml(new TextDecoder(encoding).decode(buffer));
    });
  }finally{zip.close();}
}

function wordHtml(document:XmlNode){
  function inline(node:XmlNode):string{
    if(node.name==='t')return escapeDocument(node.text);
    if(node.name==='tab')return '　';
    if(node.name==='br'||node.name==='cr')return '<br>';
    if(node.name==='del'||node.name==='instrText'||node.name==='rPr')return '';
    let content=node.children.map(inline).join('');
    if(node.name==='r'){
      const properties=find(node,'rPr');
      for(const [key,tag] of [['b','strong'],['i','em'],['u','u']] as const){
        const property=properties&&find(properties,key);
        if(property&&!['0','false','none','off'].includes(property.attrs.val))content=`<${tag}>${content}</${tag}>`;
      }
    }
    return content;
  }
  function block(node:XmlNode):string{
    if(node.name==='p'){
      const properties=find(node,'pPr');
      const style=properties&&find(properties,'pStyle')?.attrs.val;
      const outline=properties&&find(properties,'outlineLvl')?.attrs.val;
      const level=/^(?:heading|标题)\s*([1-5])$/i.exec(style||'')?.[1]??(outline&&/^[0-4]$/.test(outline)?String(Number(outline)+1):undefined);
      const tag=level?'h'+level:'p';
      return `<${tag}>${node.children.filter(child=>child.name!=='pPr').map(inline).join('')}</${tag}>`;
    }
    if(node.name==='tbl')return '<table><tbody>'+node.children.filter(child=>child.name==='tr').map(block).join('')+'</tbody></table>';
    if(node.name==='tr')return '<tr>'+node.children.filter(child=>child.name==='tc').map(block).join('')+'</tr>';
    if(node.name==='tc'){
      const properties=find(node,'tcPr');
      const span=Number(properties&&find(properties,'gridSpan')?.attrs.val);
      return `<td${Number.isInteger(span)&&span>1&&span<=1000?' colspan="'+span+'"':''}>${node.children.map(block).join('')}</td>`;
    }
    if(['body','sdt','sdtContent'].includes(node.name))return node.children.map(block).join('');
    return '';
  }
  const body=find(find(document,'document')||document,'body');
  requireThat(body,400,'无法读取 DOCX 正文');
  return block(body);
}

function relative(base:string,value:string){
  requireThat(value&&!value.includes('\\')&&!value.includes('\0'),400,'OFD 内部路径无效');
  const result=posix.normalize(value.startsWith('/')?value.slice(1):posix.join(base,value));
  requireThat(!result.startsWith('../')&&result!=='..',400,'OFD 内部路径无效');
  return result;
}
async function ofdHtml(get:(name:string)=>Promise<XmlNode>){
  const root=find(await get('OFD.xml'),'OFD');
  requireThat(root,400,'无法读取 OFD 目录');
  const pages:string[]=[];
  for(const body of root.children.filter(node=>node.name==='DocBody')){
    const rootPath=relative('',find(body,'DocRoot')?.text.trim()||'');
    const doc=find(await get(rootPath),'Document');
    requireThat(doc,400,'无法读取 OFD 正文');
    for(const entry of find(doc,'Pages')?.children||[]){
      if(entry.name!=='Page')continue;
      const page=await get(relative(posix.dirname(rootPath),entry.attrs.BaseLoc||''));
      const paragraphs:string[]=[];
      function walk(node:XmlNode){
        if(node.name==='TextCode'&&node.text.trim())paragraphs.push('<p>'+escapeDocument(node.text)+'</p>');
        else node.children.forEach(walk);
      }
      walk(page);
      if(paragraphs.length)pages.push(paragraphs.join(''));
    }
  }
  return pages.join('<p></p>');
}

export async function importToolboxDocument(bytes:Buffer,format:'doc'|'docx'|'ofd'){
  requireThat(bytes.length>0&&bytes.length<=documentImportLimit,400,'文件须小于或等于500MB');
  let html:string;
  if(format==='doc'){
    requireThat(process.platform==='darwin',400,'此服务器不支持旧版 DOC，请先另存为 DOCX');
    requireThat(bytes.subarray(0,8).equals(Buffer.from('d0cf11e0a1b11ae1','hex')),400,'文件不是有效的 Word DOC');
    const directory=await mkdtemp(join(tmpdir(),'studio-doc-import-'));
    try{
      const path=join(directory,'input.doc');
      await writeFile(path,bytes,{mode:0o600});
      const result=await promisify(execFile)('/usr/bin/textutil',['-convert','html','-format','doc','-stdout','-strip','-noload','-nostore',path],{cwd:directory,timeout:15000,maxBuffer:1600000});
      html=result.stdout.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1]||result.stdout;
    }finally{await rm(directory,{recursive:true,force:true});}
  }else{
    html=await archiveXml(bytes,async get=>format==='docx'?wordHtml(await get('word/document.xml')):ofdHtml(get));
  }
  const content=cleanDocument(html);
  requireThat(content.trim()&&content.replace(/<[^>]*>/g,'').trim(),400,'没有可编辑文字。扫描件需要先进行 OCR');
  requireThat(content.length<=1500000,400,'导入后的正文过长，请分拆文档');
  return content;
}
