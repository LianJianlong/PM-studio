import {emptyDocument} from '../shared/toolbox-document.ts';

import test from 'node:test';
import assert from 'node:assert/strict';
import {PassThrough} from 'node:stream';
import {importToolboxDocument} from '../server/document-import.ts';
import {exportDocumentWord} from '../server/document-export.ts';

test('DOCX imports editable headings, text, and table cells from a generated Word document',async()=>{
  const bytes=await exportDocumentWord({...emptyDocument,name:'QA',content:'<h1>Import QA</h1><p>Editable text</p><table><tr><td>Cell QA</td></tr></table>'});
  const html=await importToolboxDocument(Buffer.from(bytes),'docx');
  assert.match(html,/<h1>Import QA<\/h1>/);
  assert.match(html,/Editable text/);
  assert.match(html,/<td>.*Cell QA.*<\/td>/);
});
test('OFD follows its document and page manifest and extracts editable text',async()=>{
  const {createRequire}=await import('node:module');
  const require=createRequire(import.meta.url);
  const archive=require('archiver')('zip');
  const stream=new PassThrough();
  const reading=(async()=>{const parts=[];for await(const chunk of stream)parts.push(Buffer.from(chunk));return Buffer.concat(parts)})();
  archive.pipe(stream);
  archive.append('<ofd:OFD xmlns:ofd="urn:ofd"><ofd:DocBody><ofd:DocRoot>Doc_0/Document.xml</ofd:DocRoot></ofd:DocBody></ofd:OFD>',{name:'OFD.xml'});
  archive.append('<ofd:Document xmlns:ofd="urn:ofd"><ofd:Pages><ofd:Page BaseLoc="Pages/Page_0/Content.xml"/></ofd:Pages></ofd:Document>',{name:'Doc_0/Document.xml'});
  archive.append('<ofd:Page xmlns:ofd="urn:ofd"><ofd:Content><ofd:TextObject><ofd:TextCode>编辑文字</ofd:TextCode></ofd:TextObject></ofd:Content></ofd:Page>',{name:'Doc_0/Pages/Page_0/Content.xml'});
  await archive.finalize();
  assert.equal(await importToolboxDocument(await reading,'ofd'),'<p>编辑文字</p>');
});
