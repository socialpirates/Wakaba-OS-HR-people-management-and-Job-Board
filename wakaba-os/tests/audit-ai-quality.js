const { chromium } = require('playwright');const crypto=require('crypto');
const salt='abcdef0123456789',H=p=>crypto.pbkdf2Sync(p,salt,100000,32,'sha256').toString('hex');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const kid=n=>({name:n,status:'active',perms:{add:true,edit:true,status:true,numbers:true,reqDelete:true},salt,hash:H('Child@1234'),pwAt:1,created:1,by:'boss'});
const seed={meta:{super:{username:'boss',salt,hash:H('Boss@12345'),created:1}},users:{k1:kid('K1'),k2:kid('K2')},clients:{c1:{name:'ACME',num1:'9830012345',num2:'',poc:'X',status:'To contact',notes:'',profile:'',order:1}}};
const out=[];const rec=(n,ok,x)=>{out.push(ok);console.log((ok?'PASS ':'FAIL ')+n+(ok?'':' -> '+(x||'')))};
(async()=>{const b=await chromium.launch();const c=await b.newContext({timezoneId:'Asia/Kolkata',viewport:{width:1280,height:900},geolocation:{latitude:22.5,longitude:88.3},permissions:['geolocation']});const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.addInitScript(s=>{if(!localStorage.getItem('__mockdb'))localStorage.setItem('__mockdb',JSON.stringify(s))},seed);
await p.goto('file://'+__dirname+'/test.html');await sleep(900);
const dump=()=>p.evaluate(()=>window.__dump());
await p.fill('#lu','k1');await p.fill('#lp','Child@1234');await p.click('#go');await p.waitForSelector('#shell:not([hidden])');await sleep(1200);
await p.locator('#tabs button',{hasText:'AI assistant'}).click();await sleep(200);
await p.evaluate(()=>{window.__ai={name:'add_job',args:{company:'ACME',title:'Driver',vacancies:1,assignee:'k2',deadline:'2027-05-01'}}});
await p.fill('#ci','add a driver job for k2');await p.click('#csend');await sleep(1200);
let d=await dump();let j=Object.entries(d.jobs||{}).find(([k,v])=>v.title=='Driver');
rec('Child posts a job through AI chat',!!j);
rec('Child AI cannot assign job to someone else (forced to self or refused)',!j||j[1].assignee=='k1',JSON.stringify(j&&j[1].assignee));
// finish vacancy + close through AI
const id=j&&j[0];
await p.evaluate(async id=>{const t=tools().find(x=>x.name=='set_vacancy');if(t)await t.execute({job_id:id,vacancy:1,status:'Closed',remark:'Candidate joined office'})},id);
await p.evaluate(()=>{window.__ai={name:'close_job',args:{}}});
const r=await p.evaluate(async id=>{const t=tools().find(x=>x.name=='close_job');return t?await t.execute({job_id:id,remark:'All vacancies closed and candidate joined'}):'no tool'},id);
d=await dump();rec('AI closes a finished job with a remark (child, own job)',d.jobs[id].status=='Closed',r);
const names=await p.evaluate(()=>tools().map(t=>t.name));console.log('AI tools:',names.join(', '));
// duplicate ids on every tab
for(const t of ['My dashboard','Job board','Calendar tracker','Recruitment','AI assistant','Holidays','Clients']){await p.locator('#tabs button',{hasText:t}).first().click();await sleep(250);
 const dup=await p.evaluate(()=>{const m={};document.querySelectorAll('[id]').forEach(e=>{m[e.id]=(m[e.id]||0)+1});return Object.keys(m).filter(k=>m[k]>1)});rec('No duplicate element ids on '+t,dup.length==0,dup.join(','))}
// unlabeled form controls
const un=await p.evaluate(()=>[...document.querySelectorAll('input,select,textarea')].filter(e=>e.type!='hidden'&&e.type!='file'&&!e.getAttribute('aria-label')&&!(e.id&&document.querySelector('label[for="'+e.id+'"]'))&&!e.closest('label')).map(e=>e.id||e.name||e.type));
console.log('Unlabelled controls on current screen:',un.join(',')||'none');
rec('JavaScript errors during run',errs.length==0,errs.join('|'));
await b.close();console.log('DONE pass',out.filter(Boolean).length,'/',out.length)})();
