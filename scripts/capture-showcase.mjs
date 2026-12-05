// Actual application screenshots against the isolated fictional-data demo.
// Browser plugin not available; Playwright used. Never point at a business deployment.
import fs from 'node:fs/promises';import {chromium} from 'playwright';import assert from 'node:assert/strict';
const manifest=JSON.parse(await fs.readFile('secrets/demo-manifest.json','utf8')),origin=manifest.origin;
const env=Object.fromEntries((await fs.readFile('.env','utf8')).split('\n').filter(l=>l.includes('=')).map(l=>[l.slice(0,l.indexOf('=')),l.slice(l.indexOf('=')+1)]));
if(!/127\.0\.0\.1:19130$/.test(origin))throw Error('Showcase capture only supports the disposable local demo at port 19130.');
const browser=await chromium.launch({...(process.env.PLAYWRIGHT_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH}:{})}),context=await browser.newContext({viewport:{width:1680,height:1050},deviceScaleFactor:1}),page=await context.newPage(),errors=[];page.setDefaultTimeout(25000);page.on('pageerror',e=>errors.push(e.message));const fixtures={};const pending=[];page.on('response',response=>{if(response.url().includes('/api/')&&response.request().method()==='GET')pending.push((async()=>{try{fixtures[new URL(response.url()).pathname+new URL(response.url()).search]=await response.json()}catch{}})())});
try{
 assert.equal((await context.request.post(origin+'/api/login',{data:{username:'superadmin',password:env.SYSTEM_ADMIN_PASSWORD}})).status(),200);
 const boot=await (await context.request.get(origin+'/api/bootstrap')).json(),user=boot.user.id;
 await page.addInitScript(({user,manifest})=>{localStorage.setItem(`project-studio:preferences:v1:${user}`,JSON.stringify({language:'en',theme:'light',accent:'green',density:'compact',textSize:'standard'}));if(!sessionStorage.getItem('showcase-init')){sessionStorage.setItem(`project-studio:navigation:v1:${user}`,JSON.stringify({workspaceId:manifest.workspace,projectId:manifest.project,page:'overview'}));sessionStorage.setItem('showcase-init','true')}},{user,manifest});
 await page.goto(origin);await page.locator('.user-menu').waitFor();
 async function capture(name,route,tab){
  await page.evaluate(({user,manifest,route,tab})=>{sessionStorage.setItem(`project-studio:navigation:v1:${user}`,JSON.stringify({workspaceId:manifest.workspace,projectId:manifest.project,page:route}));if(tab)sessionStorage.setItem(`project-studio:v1:planning-tab:${user}:${manifest.project}`,JSON.stringify(tab));sessionStorage.setItem(`project-studio:v1:catalog:${user}:${manifest.project}:table`,JSON.stringify(manifest.daily));sessionStorage.setItem(`project-studio:v1:catalog:${user}:${manifest.project}:mode`,JSON.stringify('entry'));localStorage.setItem(`project-studio:v1:records:${user}:${manifest.project}:${manifest.daily}:column-order`,JSON.stringify(['__status','name','date','location','planned','actual','unit','workers','issues','next_plan','code']));},{user,manifest,route,tab});
  await page.reload();await page.locator('.user-menu').waitFor();await page.waitForTimeout(1400);
  assert((await page.locator('body').innerText()).includes('海湾社区医院'));assert.equal(await page.locator('vite-error-overlay').count(),0);
  await page.screenshot({path:`docs/images/screenshots/${name}.png`});console.log('Captured '+name);
 }
 await capture('01-overview','overview');
 await capture('02-activities','planning','table');
 await capture('03-gantt','planning','gantt');
 await capture('04-cost','planning','cost');
 await capture('05-data-entry','data');
 await capture('06-reports','reports');
 // A real interaction, not merely a screenshot of a fixed state.
 await page.getByRole('button',{name:/Report design|报表设计/i,exact:true}).click();await page.waitForTimeout(500);assert(await page.locator('.report-folders').count()>0);await page.screenshot({path:'docs/images/screenshots/07-report-folders.png'});
 const reports=await (await context.request.get(origin+`/api/projects/${manifest.project}/report-documents`)).json(),report=reports.find(r=>r.category==='进度'&&r.cadence==='custom');assert(report);
 await page.evaluate(({user,manifest,id})=>sessionStorage.setItem(`project-studio:v1:report-design:${user}:${manifest.project}`,JSON.stringify(id)),{user,manifest,id:report.id});await page.reload();await page.locator('.rd-shell').waitFor();await page.getByLabel('Reporting period start',{exact:true}).fill('2026-11-01');await page.getByLabel('Reporting period end',{exact:true}).fill('2026-12-05');await page.getByRole('button',{name:'Apply to entire report',exact:true}).click();await page.getByRole('button',{name:'Preview',exact:true}).click();await page.waitForTimeout(1500);await page.screenshot({path:'docs/images/screenshots/06-reports.png'});
 assert.deepEqual(errors,[]);await fs.writeFile('secrets/showcase-qa.json',JSON.stringify({origin,viewport:'1680x1050',errors,screenshots:6,interaction:'Reports → report designer → category folders'},null,2));
}finally{await Promise.allSettled(pending);await fs.writeFile('/tmp/pmstudio-showcase-fixtures.json',JSON.stringify(fixtures));await context.close();await browser.close()}
