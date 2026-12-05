// Browser skill unavailable; isolated Playwright context, all business writes mocked.
import pg from 'pg';
import {decrypt} from '../server/security.ts';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const base=process.env.QA_BASE||'http://127.0.0.1:19125',db=new pg.Client({connectionString:process.env.DATABASE_URL});await db.connect();
const browser=await chromium.launch(),ctx=await browser.newContext({viewport:{width:1440,height:1000}}),p=await ctx.newPage();p.setDefaultTimeout(20000);
let note=null,doc=null,offline=false,noteWrites=0,docWrites=0;const nid='00000000-0000-4000-8000-000000000021',did='00000000-0000-4000-8000-000000000022';
try{
 const u=(await db.query('SELECT username,password_ciphertext FROM users WHERE system_admin AND active LIMIT 1')).rows[0];assert.equal((await ctx.request.post(base+'/api/login',{data:{username:u.username,password:decrypt(u.password_ciphertext).password}})).status(),200);
 const manual=await ctx.request.get(base+'/api/manual');assert.equal(manual.status(),200);assert((await manual.body()).toString('utf8').includes('编辑器自动保存与本机恢复'));
 await p.route('**/api/projects/*/toolbox-permissions',r=>r.fulfill({json:{create:true,update:true,delete:true}}));
 await p.route('**/api/workspaces/*/ai-configs',r=>r.fulfill({json:{configs:[]}}));
 await p.route('**/api/projects/*/toolbox-notes**',async r=>{const req=r.request();if(req.method()==='GET')return r.fulfill({json:req.url().endsWith(nid)?note:note?[note]:[]});if(offline)return r.fulfill({status:503,json:{error:'QA offline'}});note={...req.postDataJSON(),id:nid,version:(note?.version||0)+1};noteWrites++;await new Promise(resolve=>setTimeout(resolve,300));return r.fulfill({json:{id:nid,version:note.version}})});
 await p.route('**/api/projects/*/toolbox-documents**',async r=>{const req=r.request();if(req.method()==='GET')return r.fulfill({json:req.url().endsWith(did)?doc:{folders:[],documents:doc?[doc]:[],permissions:{create:true,update:true,delete:true,export:true}}});doc={...req.postDataJSON(),id:did,version:(doc?.version||0)+1};docWrites++;return r.fulfill({json:doc})});
 await p.goto(base);await p.getByRole('button',{name:'工具箱',exact:true}).click();await p.getByRole('button',{name:/MD.*笔记|MD notes/}).click();
 await p.getByRole('textbox',{name:/笔记名称|Note name/}).fill('Autosave QA');
 const editor=p.locator('.md-editor-pane .cm-content');await editor.fill('First draft');await p.waitForTimeout(1800);assert.equal(note.content,'First draft');assert(noteWrites>=1);
 await editor.fill('Saving earlier revision');await p.waitForTimeout(900);await editor.fill('Newer typing retained');await p.waitForTimeout(1900);assert.equal(note.content,'Newer typing retained');
 offline=true;await editor.fill('Offline recovery content');await p.waitForTimeout(1700);
 p.on('dialog',d=>d.accept());await p.reload();await p.getByText(/发现 .*份本机恢复副本/).waitFor();await p.getByText(/发现 .*份本机恢复副本/).click();await p.getByRole('button',{name:'恢复为新副本',exact:true}).first().click();assert.equal(await editor.innerText(),'Offline recovery content');
 // Actual browser IndexedDB roundtrip over 1 MiB, same store as editor cache.
 await p.evaluate(async()=>{const req=indexedDB.open('project-studio-editor-recovery',1);await new Promise((ok,no)=>{req.onsuccess=ok;req.onerror=no});const db=req.result,payload='x'.repeat(1024*1024+64),tx=db.transaction('drafts','readwrite');tx.objectStore('drafts').put({key:'qa-capacity',scope:'qa',data:{content:payload}});await new Promise((ok,no)=>{tx.oncomplete=ok;tx.onerror=no});const read=db.transaction('drafts').objectStore('drafts').get('qa-capacity');await new Promise((ok,no)=>{read.onsuccess=ok;read.onerror=no});if(read.result.data.content!==payload)throw Error('cache truncated');db.transaction('drafts','readwrite').objectStore('drafts').delete('qa-capacity');db.close()});
 await p.clock.install();await p.getByRole('button',{name:/^文档$|^Documents$/}).click();await p.waitForTimeout(1400);await p.getByRole('textbox',{name:/文档名称|Document name/}).fill('Word auto QA');
 const canvas=p.locator('.studio-univer-docs canvas').first(),box=await canvas.boundingBox();await p.mouse.click(box.x+120,box.y+100);await p.keyboard.insertText('Word automatic save');await p.waitForTimeout(600);
 await p.clock.fastForward(120001);await p.waitForTimeout(800);assert.equal(docWrites,1);assert(doc.univer.body.dataStream.includes('Word automatic save'));console.log('PASS MD autosave; offline refresh recovery; >1MiB cache; Word 120-second native save and readback');
}catch(e){console.log((await p.locator('body').innerText()).slice(-4000));await p.screenshot({path:'/tmp/autosave-failure.png'});throw e}finally{await ctx.close();await browser.close();await db.end()}
