/* ===== Attendance, leave and holidays ===== */
var HR={a:{},lv:{},bk:{},hol:{},loaded:false,wantIn:false,auto:false,hbBusy:false,col:{},date:"",lf:"pending",year:new Date().getFullYear(),tz:(function(){try{return Intl.DateTimeFormat().resolvedOptions().timeZone}catch(e){return""}})(),tabs:{me:1,att:1,lvq:1,bkt:1,hol:1}};
var LT=["Casual","Sick","Earned"],LDEF={Casual:12,Sick:8,Earned:15},DAYMS=28800000;
function p2(n){return(n<10?"0":"")+n}
function hms(ms){ms=Math.max(0,Math.floor(ms/1000));return p2(Math.floor(ms/3600))+":"+p2(Math.floor(ms%3600/60))+":"+p2(ms%60)}
function tmS(t){return t?new Date(t).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit",second:"2-digit"}):"-"}
function tmM(t){return t?new Date(t).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}):"-"}
function pd(s){var p=String(s).split("-");return new Date(+p[0],+p[1]-1,+p[2])}
function ds(d){return d.getFullYear()+"-"+p2(d.getMonth()+1)+"-"+p2(d.getDate())}
function dfmt(s){return s?pd(s).toLocaleDateString("en-IN",{weekday:"short",day:"2-digit",month:"short",year:"numeric"}):"-"}
function aid(u,d){return u+"_"+d}
function actKids(){return Object.keys(S.u).filter(function(k){return S.u[k].status=="active"}).sort()}
function nm(u){var a=acct(u);return a?(a.name||u):u}
function cap(s){return s?s.charAt(0).toUpperCase()+s.slice(1):"-"}
function stTag(s){return '<span class="tag'+(s=="approved"?"":" w")+'">'+esc(cap(s))+'</span>'}
function mapLink(l){if(l&&l.lat!=null)return '<a href="https://www.openstreetmap.org/?mlat='+l.lat+'&amp;mlon='+l.lng+'#map=17/'+l.lat+'/'+l.lng+'" target="_blank" rel="noopener">'+Number(l.lat).toFixed(4)+', '+Number(l.lng).toFixed(4)+'</a>';if(l&&l.err)return '<span style="color:var(--muted)" title="'+esc(l.err)+'">No location</span>';return "-"}
HR.init=function(db){var C=HR.col;C.a=db.collection("attendance");C.l=db.collection("leaves");C.b=db.collection("buckets");C.h=db.collection("holidays");
function snap(col,key,after){col.onSnapshot(function(s){HR[key]={};s.docs.forEach(function(d){HR[key][d.id]=d.data()});if(after)after();draw()},function(){})}
C.a.where("date",">=",dayOf(Date.now()-60*864e5)).onSnapshot(function(s){HR.a={};s.docs.forEach(function(d){HR.a[d.id]=d.data()});HR.loaded=true;HR.tryIn();draw()},function(){});
snap(C.l,"lv");snap(C.b,"bk");snap(C.h,"hol")};
/* location */
HR.loc=function(){return new Promise(function(res){if(!navigator.geolocation)return res({err:"Location is not available in this view"});var done=false,t=setTimeout(function(){if(!done){done=true;res({err:"Location request timed out"})}},9000);
try{navigator.geolocation.getCurrentPosition(function(p){if(done)return;done=true;clearTimeout(t);res({lat:+p.coords.latitude.toFixed(6),lng:+p.coords.longitude.toFixed(6),acc:Math.round(p.coords.accuracy)})},function(e){if(done)return;done=true;clearTimeout(t);res({err:e&&e.code==1?"Location permission was blocked":"Location unavailable"})},{enableHighAccuracy:true,timeout:8000,maximumAge:0})}catch(e){clearTimeout(t);done=true;res({err:"Location unavailable"})}})};
/* attendance writes */
HR.mut=function(u,d,fn,keys){var id=aid(u,d),old=HR.a[id],rec=old?JSON.parse(JSON.stringify(old)):{user:u,date:d,mode:"",status:"pending",sessions:[]};fn(rec);HR.a[id]=rec;
var data;if(old){data={};keys.forEach(function(k){data[k]=rec[k]===undefined?null:rec[k]})}else data=rec;
var p=old?HR.col.a.doc(id).update(data):HR.col.a.doc(id).set(data);
return p.then(function(){return true}).catch(function(e){toast("Couldn’t save attendance ("+((e&&(e.code||e.message))||"error")+")");return false})};
HR.worked=function(rec,now){var t=0;(rec&&rec.sessions||[]).forEach(function(s){t+=(s.out!=null?s.out:now)-s.in});return Math.max(0,t)};
HR.openS=function(rec){var s=rec&&rec.sessions||[];for(var i=s.length-1;i>=0;i--)if(s[i].out==null)return s[i];return null};
HR.setLoc=function(u,d,ts,key,l){HR.mut(u,d,function(x){x.sessions.forEach(function(s){if(s.in==ts)s[key]=l})},["sessions"])};
HR.onLogin=function(){HR.wantIn=true;HR.tryIn()};
HR.tryIn=function(){if(!HR.wantIn||!HR.loaded||!sess||isSuper())return;HR.wantIn=false;var u=sess.u,d=today(),now=Date.now();
Object.keys(HR.a).forEach(function(id){var r=HR.a[id];if(!r||r.user!=u||!HR.openS(r))return;HR.mut(u,r.date,function(x){x.sessions.forEach(function(s){if(s.out==null){s.out=Math.max(s.in,Math.min(x.hb||s.in,now));s.lost=true}})},["sessions"])});
if(HR.worked(HR.a[aid(u,d)],now)>=DAYMS){toast("Today’s 8 hours are already complete, so no new punch-in was recorded.");return}
HR.mut(u,d,function(x){x.sessions.push({in:now,out:null});x.hb=now},["sessions","hb"]).then(function(ok){if(!ok)return;HR.loc().then(function(l){HR.setLoc(u,d,now,"inLoc",l);logAct("Punched in"+(l.lat!=null?" at "+l.lat+", "+l.lng:" (location unavailable)"))})})};
HR.punchOut=function(auto){if(!sess||isSuper())return Promise.resolve();var u=sess.u,d=today(),rec=HR.a[aid(u,d)],s=HR.openS(rec);if(!s)return Promise.resolve();
var now=Date.now(),inTs=s.in,before=HR.worked(rec,now)-(now-s.in),out=auto?Math.min(now,s.in+Math.max(0,DAYMS-before)):now;
HR.mut(u,d,function(x){x.sessions.forEach(function(z){if(z.in==inTs&&z.out==null){z.out=out;if(auto)z.auto=true}});x.hb=out},["sessions","hb"]);
logAct(auto?"Auto punched out after 8 hours":"Punched out");
return HR.loc().then(function(l){HR.setLoc(u,d,inTs,"outLoc",l)})};
HR.onLogout=function(){if(!sess||isSuper())return Promise.resolve();return Promise.race([HR.punchOut(false),new Promise(function(r){setTimeout(r,2500)})])};
var _lo=logout;logout=function(m){if(sess&&!isSuper())HR.punchOut(false);_lo(m)};
/* clock and timer */
HR.tick=function(){var now=Date.now(),c=$("hrClk");
if(c)c.innerHTML='<b>'+new Date(now).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit",second:"2-digit"})+'</b><span>'+new Date(now).toLocaleDateString("en-IN",{weekday:"long",day:"2-digit",month:"long",year:"numeric"})+(HR.tz?" · "+esc(HR.tz):"")+'</span>';
if(!sess||isSuper())return;var rec=HR.a[aid(sess.u,today())],w=HR.worked(rec,now),s=HR.openS(rec),t=$("hrTimer");
if(t){t.textContent=hms(w);var pb=$("hrBar");if(pb)pb.style.width=Math.min(100,w/DAYMS*100)+"%";var rm=$("hrRem");if(rm)rm.textContent=s?"Auto punch-out at "+tmM(now+DAYMS-w):(w>=DAYMS?"8 hours complete for today":"Timer paused until you punch in")}
if(s&&w>=DAYMS&&!HR.auto){HR.auto=true;HR.punchOut(true).then(function(){HR.auto=false;toast("8 hours complete. You were punched out automatically.")})}
if(s&&now-(rec.hb||0)>=60000&&!HR.hbBusy){HR.hbBusy=true;HR.mut(sess.u,today(),function(x){x.hb=now},["hb"]).then(function(){HR.hbBusy=false})}};
setInterval(HR.tick,1000);
/* leave maths */
HR.days=function(f,t){var n=0,a=pd(f),b=pd(t);for(var d=new Date(a);d<=b;d.setDate(d.getDate()+1)){if(d.getDay()!=0&&!HR.hol[ds(d)])n++}return n};
HR.used=function(u,type,sts){var y=String(new Date().getFullYear()),n=0;Object.keys(HR.lv).forEach(function(k){var l=HR.lv[k];if(l.user==u&&l.type==type&&sts.indexOf(l.status)>=0&&String(l.from).slice(0,4)==y)n+=l.days||0});return n};
HR.total=function(u,type){var b=HR.bk[u];return b&&b[type]!=null?+b[type]:LDEF[type]};
HR.free=function(u,type){return HR.total(u,type)-HR.used(u,type,["approved","pending"])};
HR.onLeave=function(u,d){return Object.keys(HR.lv).some(function(k){var l=HR.lv[k];return l.user==u&&l.status=="approved"&&l.from<=d&&d<=l.to})};
HR.pendingLv=function(){return Object.keys(HR.lv).filter(function(k){return HR.lv[k].status=="pending"})};
var _tl=tabList;tabList=function(){var t=_tl();if(isSuper()){var n=HR.pendingLv().length;t.splice(5,0,["att","Attendance"],["lvq","Leave requests"+(n?" ("+n+")":"")],["bkt","Leave buckets"],["hol","Holidays"])}else{t.unshift(["me","My dashboard"]);t.push(["hol","Holidays"])}return t};
/* render */
HR.build=function(){$("content").onclick=HR.click;$("content").onchange=HR.change;HR.fill()};
HR.fill=function(){var c=$("content");if(!c)return;c.onclick=HR.click;c.onchange=HR.change;c.innerHTML=({me:HR.rMe,att:HR.rAtt,lvq:HR.rLvq,bkt:HR.rBkt,hol:HR.rHol})[tab]();HR.tick()};
HR.sessRows=function(rec){var ss=rec&&rec.sessions||[];if(!ss.length)return '<tr><td colspan="5" style="color:var(--muted)">No punches yet.</td></tr>';
return ss.map(function(s,i){return '<tr><td>'+(i+1)+'</td><td>'+tmS(s.in)+'<br>'+mapLink(s.inLoc)+'</td><td>'+(s.out!=null?tmS(s.out)+(s.auto?' <span class="tag w">Auto 8h</span>':'')+(s.lost?' <span class="tag w">Closed after tab left</span>':'')+'<br>'+mapLink(s.outLoc):'<span class="tag">Working</span>')+'</td><td>'+hms((s.out!=null?s.out:Date.now())-s.in)+'</td></tr>'}).join("")};
HR.rMe=function(){var u=sess.u,d=today(),rec=HR.a[aid(u,d)],s=HR.openS(rec),w=HR.worked(rec,Date.now()),h=HR.hol[d];
var il=rec&&rec.sessions&&rec.sessions[0]&&rec.sessions[0].inLoc,locNote=il&&il.err?'<p class="sub">Location could not be captured ('+esc(il.err)+'). Allow location for this page if your browser asks.</p>':"";
var o='<div class="hrgrid"><div class="hrc"><h3>Today</h3>'+(h?'<p><span class="tag">Holiday</span> '+esc(h.name)+'</p>':'')+'<div class="bigt" id="hrTimer">'+hms(w)+'</div><div class="pbar"><i id="hrBar"></i></div><div class="sub"><span id="hrRem"></span> &middot; limit 08:00:00</div>'
+'<p style="margin:12px 0 6px">'+(s?'<span class="tag">Punched in '+tmM(s.in)+'</span>':'<span class="tag w">Not punched in</span>')+' '+(rec&&rec.status?stTag(rec.status):'')+'</p>'
+'<div class="bar" style="margin:8px 0 4px"><span style="align-self:center;color:var(--muted)">Working from</span><button class="chip" data-act="mode" data-v="WFO" aria-pressed="'+(rec&&rec.mode=="WFO")+'">Office (WFO)</button><button class="chip" data-act="mode" data-v="WFH" aria-pressed="'+(rec&&rec.mode=="WFH")+'">Home (WFH)</button></div>'
+(rec&&rec.remark&&rec.status!="pending"?'<p class="sub">Super user remark: '+esc(rec.remark)+'</p>':'')+locNote+'<p class="sub">Logging in punches you in. Logging out punches you out.</p></div>'
+'<div class="hrc"><h3>Today’s punches</h3><div class="wrap" style="margin:0"><table><thead><tr><th>#</th><th>Punch in</th><th>Punch out</th><th>Time</th></tr></thead><tbody>'+HR.sessRows(rec)+'</tbody></table></div></div></div>';
o+='<h3 class="hh">Leave bucket '+new Date().getFullYear()+'</h3><section class="kpis">'+LT.map(function(t){var tot=HR.total(u,t),ap=HR.used(u,t,["approved"]),pe=HR.used(u,t,["pending"]);return '<div class="kpi"><b>'+(tot-ap)+'</b><span>'+t+' left of '+tot+'</span><span>Used '+ap+(pe?' &middot; Pending '+pe:'')+'</span></div>'}).join("")+'<div class="kpi"><b>'+HR.used(u,"Unpaid",["approved"])+'</b><span>Unpaid days taken</span></div></section>';
var my=Object.keys(HR.lv).filter(function(k){return HR.lv[k].user==u}).sort(function(a,b){return (HR.lv[b].created||0)-(HR.lv[a].created||0)});
o+='<div class="bar"><button class="btn primary" data-act="apply">Apply for leave</button></div><div class="wrap"><table><thead><tr><th>Type</th><th>Dates</th><th>Days</th><th>Reason</th><th>Status</th><th></th></tr></thead><tbody>'+(my.length?my.map(function(k){var l=HR.lv[k];return '<tr><td>'+esc(l.type)+'</td><td>'+esc(dfmt(l.from))+(l.to!=l.from?' to '+esc(dfmt(l.to)):'')+'</td><td>'+l.days+'</td><td>'+esc(l.reason||"")+'</td><td>'+stTag(l.status)+(l.remark?'<br><span class="sub">'+esc(l.remark)+'</span>':'')+'</td><td>'+(l.status=="pending"?'<button class="btn sm" data-act="cancel" data-id="'+esc(k)+'">Cancel</button>':'')+'</td></tr>'}).join(""):'<tr><td colspan="6" style="color:var(--muted)">No leave requests yet.</td></tr>')+'</tbody></table></div>';
var hist=Object.keys(HR.a).map(function(k){return HR.a[k]}).filter(function(r){return r.user==u}).sort(function(a,b){return a.date<b.date?1:-1}).slice(0,30);
o+='<h3 class="hh">My attendance</h3><div class="wrap"><table><thead><tr><th>Date</th><th>First in</th><th>Last out</th><th>Worked</th><th>Punches</th><th>Mode</th><th>Status</th></tr></thead><tbody>'+(hist.length?hist.map(function(r){var ss=r.sessions||[],last=ss.length?ss[ss.length-1]:null;return '<tr><td>'+esc(dfmt(r.date))+'</td><td>'+tmM(ss[0]&&ss[0].in)+'</td><td>'+(last&&last.out!=null?tmM(last.out):(last?"Working":"-"))+'</td><td>'+hms(HR.worked(r,Date.now()))+'</td><td>'+ss.length+'</td><td>'+esc(r.mode||"-")+'</td><td>'+stTag(r.status)+'</td></tr>'}).join(""):'<tr><td colspan="7" style="color:var(--muted)">No attendance yet.</td></tr>')+'</tbody></table></div>';
var up=Object.keys(HR.hol).filter(function(k){return k>=d}).sort().slice(0,5);
o+='<h3 class="hh">Upcoming holidays</h3><div class="wrap"><table><tbody>'+(up.length?up.map(function(k){return '<tr><td>'+esc(dfmt(k))+'</td><td>'+esc(HR.hol[k].name)+'</td></tr>'}).join(""):'<tr><td style="color:var(--muted)">No upcoming holidays have been added.</td></tr>')+'</tbody></table></div>';return o};
HR.rAtt=function(){if(!HR.date)HR.date=today();var d=HR.date,kids=actKids(),n={p:0,l:0,o:0,h:0,q:0,x:0};
var rows=kids.map(function(u){var rec=HR.a[aid(u,d)],ss=rec&&rec.sessions||[],lv=HR.onLeave(u,d),last=ss.length?ss[ss.length-1]:null;
if(ss.length)n.p++;else if(lv)n.l++;else n.x++;if(rec&&rec.mode=="WFO")n.o++;if(rec&&rec.mode=="WFH")n.h++;if(rec&&ss.length&&rec.status=="pending")n.q++;
return '<tr><td><b>'+esc(nm(u))+'</b><br><span class="sub">'+esc(u)+'</span></td><td>'+(ss.length?'<span class="tag">Present</span>':lv?'<span class="tag w">On leave</span>':'<span class="tag w">No punch</span>')+'</td><td>'+esc(rec&&rec.mode||"-")+'</td><td>'+tmM(ss[0]&&ss[0].in)+'<br>'+mapLink(ss[0]&&ss[0].inLoc)+'</td><td>'+(last?(last.out!=null?tmM(last.out):'Working'):'-')+'</td><td>'+(ss.length?hms(HR.worked(rec,Date.now())):'-')+'</td><td>'+ss.length+'</td><td>'+(rec?stTag(rec.status):'-')+(rec&&rec.remark?'<br><span class="sub">'+esc(rec.remark)+'</span>':'')+'</td><td class="nw">'+(rec?'<button class="btn sm" data-act="tl" data-u="'+esc(u)+'">Timeline</button> <button class="btn sm" data-act="aok" data-u="'+esc(u)+'">Approve</button> <button class="btn sm" data-act="ano" data-u="'+esc(u)+'">Decline</button>':'')+'</td></tr>'}).join("");
var h=HR.hol[d];
return '<div class="bar"><label for="hrDate" style="align-self:center;color:var(--muted)">Date</label><input type="date" id="hrDate" value="'+esc(d)+'" max="'+esc(today())+'"><button class="chip" data-act="today">Today</button></div>'+(h?'<p><span class="tag">Holiday</span> '+esc(h.name)+'</p>':'')
+'<section class="kpis">'+[[n.p,"Present"],[n.l,"On leave"],[n.x,"No punch"],[n.o,"WFO"],[n.h,"WFH"],[n.q,"Waiting for approval"]].map(function(k){return '<div class="kpi"><b>'+k[0]+'</b><span>'+k[1]+'</span></div>'}).join("")+'</section>'
+'<div class="wrap"><table><thead><tr><th>Child user</th><th>State</th><th>Mode</th><th>First in &amp; location</th><th>Last out</th><th>Worked</th><th>Punches</th><th>Approval</th><th></th></tr></thead><tbody>'+(rows||'<tr><td colspan="9" class="empty">No child users yet.</td></tr>')+'</tbody></table></div><p class="sub">Showing the last 60 days. Open Timeline to see every login and logout of the day with locations.</p>'};
HR.rLvq=function(){var f=HR.lf,ks=Object.keys(HR.lv).filter(function(k){return f=="all"||HR.lv[k].status==f}).sort(function(a,b){return (HR.lv[b].created||0)-(HR.lv[a].created||0)});
return '<div class="bar">'+[["pending","Pending"],["approved","Approved"],["declined","Declined"],["all","All"]].map(function(x){return '<button class="chip" data-act="lvf" data-v="'+x[0]+'" aria-pressed="'+(f==x[0])+'">'+x[1]+'</button>'}).join("")+'</div><div class="wrap"><table><thead><tr><th>User</th><th>Type</th><th>Dates</th><th>Days</th><th>Balance after</th><th>Reason</th><th>Status</th><th></th></tr></thead><tbody>'+(ks.length?ks.map(function(k){var l=HR.lv[k],after=l.type=="Unpaid"?"-":HR.total(l.user,l.type)-HR.used(l.user,l.type,["approved"])-(l.status=="pending"?l.days:0);return '<tr><td>'+esc(nm(l.user))+'</td><td>'+esc(l.type)+'</td><td>'+esc(dfmt(l.from))+(l.to!=l.from?' to '+esc(dfmt(l.to)):'')+'</td><td>'+l.days+'</td><td>'+after+'</td><td>'+esc(l.reason||"")+'</td><td>'+stTag(l.status)+(l.remark?'<br><span class="sub">'+esc(l.remark)+'</span>':'')+'</td><td class="nw">'+(l.status=="pending"?'<button class="btn sm" data-act="lok" data-id="'+esc(k)+'">Approve</button> <button class="btn sm" data-act="lno" data-id="'+esc(k)+'">Decline</button>':'')+'</td></tr>'}).join(""):'<tr><td colspan="8" class="empty">Nothing here.</td></tr>')+'</tbody></table></div>'};
HR.rBkt=function(){var ks=actKids();return '<p class="sub">Yearly leave given to each child user. Used days count approved leave in '+new Date().getFullYear()+'. Sundays and holidays are not counted.</p><div class="wrap"><table><thead><tr><th>Child user</th>'+LT.map(function(t){return '<th>'+t+' (total / used / left)</th>'}).join("")+'<th></th></tr></thead><tbody>'+(ks.length?ks.map(function(u){return '<tr><td>'+esc(nm(u))+'</td>'+LT.map(function(t){var tot=HR.total(u,t),us=HR.used(u,t,["approved"]);return '<td>'+tot+' / '+us+' / '+(tot-us)+'</td>'}).join("")+'<td><button class="btn sm" data-act="bset" data-u="'+esc(u)+'">Set bucket</button></td></tr>'}).join(""):'<tr><td colspan="5" class="empty">No child users yet.</td></tr>')+'</tbody></table></div>'};
HR.monthGrid=function(y,m){var first=new Date(y,m,1),pad=first.getDay(),n=new Date(y,m+1,0).getDate(),t=today();var h='<div class="mg"><h4>'+first.toLocaleString("en",{month:"long"})+'</h4><div class="mgg">'+["S","M","T","W","T","F","S"].map(function(x){return '<i class="dw">'+x+'</i>'}).join("");
for(var i=0;i<pad;i++)h+='<i></i>';for(var d=1;d<=n;d++){var s=y+"-"+p2(m+1)+"-"+p2(d),H=HR.hol[s],cls=(H?"hd":"")+(s==t?" td":"")+(new Date(y,m,d).getDay()==0?" su":"");h+='<i class="'+cls+'"'+(H?' title="'+esc(H.name)+'"':'')+'>'+d+'</i>'}return h+'</div></div>'};
HR.rHol=function(){var y=HR.year,g="";for(var m=0;m<12;m++)g+=HR.monthGrid(y,m);var ks=Object.keys(HR.hol).filter(function(k){return k.slice(0,4)==String(y)}).sort();
return '<div class="bar"><button class="chip" data-act="yr" data-v="-1">&lsaquo; '+(y-1)+'</button><b style="align-self:center;font-size:1.1rem">'+y+'</b><button class="chip" data-act="yr" data-v="1">'+(y+1)+' &rsaquo;</button>'+(isSuper()?'<button class="btn primary" data-act="hadd">Add holiday</button><label class="btn" for="hrFile" style="cursor:pointer">Upload CSV</label><input type="file" id="hrFile" accept=".csv,.txt,text/csv,text/plain" hidden>':'')+'</div>'+(isSuper()?'<p class="sub">CSV format: one holiday per line, <code>2027-01-26,Republic Day</code>. DD-MM-YYYY and DD/MM/YYYY also work. Everyone sees this calendar.</p>':'')
+'<div class="mgs">'+g+'</div><div class="wrap"><table><thead><tr><th>Date</th><th>Holiday</th><th></th></tr></thead><tbody>'+(ks.length?ks.map(function(k){return '<tr><td>'+esc(dfmt(k))+'</td><td>'+esc(HR.hol[k].name)+'</td><td>'+(isSuper()?'<button class="btn sm" data-act="hdel" data-d="'+esc(k)+'">Remove</button>':'')+'</td></tr>'}).join(""):'<tr><td colspan="3" class="empty">No holidays added for '+y+'.</td></tr>')+'</tbody></table></div>'};
/* actions */
HR.click=function(e){var b=e.target.closest("[data-act]");if(!b)return;var a=b.dataset.act,u=b.dataset.u,id=b.dataset.id,v=b.dataset.v;
if(a=="mode"){var d=today();if(!HR.a[aid(sess.u,d)])return toast("Punch in first by logging in.");HR.mut(sess.u,d,function(x){if(x.mode!=v){x.mode=v;x.status="pending";x.remark=""}},["mode","status","remark"]).then(function(ok){if(ok){toast("Marked "+v+". Waiting for the super user to approve.");logAct("Marked today as "+v)}})}
else if(a=="apply")HR.applyModal();
else if(a=="cancel"){HR.col.l.doc(id).update({status:"cancelled"}).then(function(){toast("Request cancelled")}).catch(function(){toast("Couldn’t cancel")})}
else if(a=="today"){HR.date=today();HR.fill()}
else if(a=="tl")HR.timeline(u);
else if(a=="aok")HR.decideAtt(u,"approved","");
else if(a=="ano")modal("Decline attendance",'<div class="fld"><label for="rm">Remark (optional)</label><textarea id="rm" rows="3"></textarea></div>',[{label:"Cancel",fn:function(){}},{label:"Decline",cls:"danger",fn:function(){HR.decideAtt(u,"declined",$("rm").value.trim())}}]);
else if(a=="lvf"){HR.lf=v;HR.fill()}
else if(a=="lok")HR.decideLv(id,"approved","");
else if(a=="lno")modal("Decline leave",'<div class="fld"><label for="rm">Reason for declining</label><textarea id="rm" rows="3"></textarea></div>',[{label:"Cancel",fn:function(){}},{label:"Decline",cls:"danger",fn:function(){var r=$("rm").value.trim();if(r.length<3)return err("Add a short reason.");HR.decideLv(id,"declined",r)}}]);
else if(a=="bset")HR.bucketModal(u);
else if(a=="yr"){HR.year+=+v;HR.fill()}
else if(a=="hadd")HR.holModal();
else if(a=="hdel"){HR.col.h.doc(b.dataset.d).delete().then(function(){toast("Holiday removed");logAct("Removed holiday "+b.dataset.d)}).catch(function(){toast("Couldn’t remove")})}};
HR.change=function(e){var t=e.target;if(t.id=="hrDate"){HR.date=t.value||today();HR.fill()}else if(t.id=="hrFile"&&t.files&&t.files[0]){var f=t.files[0],r=new FileReader();r.onload=function(){HR.importCsv(String(r.result||""))};r.readAsText(f);t.value=""}};
HR.decideAtt=function(u,st,rm){var d=HR.date||today(),id=aid(u,d);HR.col.a.doc(id).update({status:st,remark:rm,decidedBy:sess.u,decidedAt:Date.now()}).then(function(){toast(cap(st)+": "+nm(u));logAct(cap(st)+" attendance of "+u+" for "+d)}).catch(function(){toast("Couldn’t save the decision")})};
HR.decideLv=function(id,st,rm){var l=HR.lv[id];HR.col.l.doc(id).update({status:st,remark:rm,decidedBy:sess.u,decidedAt:Date.now()}).then(function(){toast("Leave "+st);logAct(cap(st)+" leave of "+(l&&l.user)+" ("+(l&&l.from)+" to "+(l&&l.to)+")")}).catch(function(){toast("Couldn’t save the decision")})};
HR.timeline=function(u){var d=HR.date||today(),rec=HR.a[aid(u,d)];modal("Logins and logouts: "+nm(u)+", "+dfmt(d),'<div class="wrap" style="margin:0"><table><thead><tr><th>#</th><th>Punch in</th><th>Punch out</th><th>Time</th></tr></thead><tbody>'+HR.sessRows(rec)+'</tbody></table></div><p class="sub">Total worked: '+hms(HR.worked(rec,Date.now()))+'. Tap a coordinate to open it on the map.</p>',[{label:"Close",fn:function(){}}])};
HR.applyModal=function(){var t=today();modal("Apply for leave",'<div class="fld"><label for="lt">Type</label><select id="lt">'+LT.concat(["Unpaid"]).map(function(x){return '<option>'+x+'</option>'}).join("")+'</select></div><div class="fld"><label for="lf1">From</label><input type="date" id="lf1" value="'+t+'"></div><div class="fld"><label for="lf2">To</label><input type="date" id="lf2" value="'+t+'"></div><div class="fld"><label for="lr">Reason</label><textarea id="lr" rows="3"></textarea></div><p class="sub">Sundays and holidays are not counted.</p>',
[{label:"Cancel",fn:function(){}},{label:"Send request",cls:"primary",fn:async function(){var ty=$("lt").value,f=$("lf1").value,to=$("lf2").value,r=$("lr").value.trim();if(!f||!to||to<f)return err("Pick a valid date range.");if(r.length<3)return err("Add a short reason.");
var n=HR.days(f,to);if(!n)return err("That range has no working days.");
if(Object.keys(HR.lv).some(function(k){var l=HR.lv[k];return l.user==sess.u&&(l.status=="pending"||l.status=="approved")&&l.from<=to&&f<=l.to}))return err("You already have a leave request in these dates.");
if(ty!="Unpaid"&&n>HR.free(sess.u,ty))return err("Not enough "+ty+" leave. You have "+Math.max(0,HR.free(sess.u,ty))+" day(s) free.");
var ok=await wr(HR.col.l.doc().set({user:sess.u,type:ty,from:f,to:to,days:n,reason:r,status:"pending",created:Date.now()}),"Leave request sent");if(!ok)return false;logAct("Applied for "+n+" day(s) "+ty+" leave from "+f)}}])};
HR.bucketModal=function(u){modal("Leave bucket: "+nm(u),LT.map(function(t){return '<div class="fld"><label for="bk_'+t+'">'+t+' days per year</label><input type="number" min="0" max="365" id="bk_'+t+'" value="'+HR.total(u,t)+'"></div>'}).join(""),
[{label:"Cancel",fn:function(){}},{label:"Save",cls:"primary",fn:async function(){var d={year:new Date().getFullYear()};for(var i=0;i<LT.length;i++){var x=Number($("bk_"+LT[i]).value);if(!(x>=0&&x<=365))return err("Enter days between 0 and 365.");d[LT[i]]=x}
var ok=await wr(HR.col.b.doc(u).set(d),"Bucket saved");if(!ok)return false;logAct("Set leave bucket for "+u)}}])};
HR.holModal=function(){modal("Add holiday",'<div class="fld"><label for="hd">Date</label><input type="date" id="hd"></div><div class="fld"><label for="hn">Name</label><input id="hn"></div>',[{label:"Cancel",fn:function(){}},{label:"Add",cls:"primary",fn:async function(){var d=$("hd").value,n=$("hn").value.trim();if(!d||!n)return err("Enter a date and a name.");var ok=await wr(HR.col.h.doc(d).set({date:d,name:n}),"Holiday added");if(!ok)return false;logAct("Added holiday "+n+" on "+d)}}])};
HR.importCsv=function(txt){var ok=[],bad=0;txt.split(/\r?\n/).forEach(function(line){line=line.trim();if(!line)return;var i=line.indexOf(",");if(i<0)i=line.indexOf("\t");if(i<0){bad++;return}var ds0=line.slice(0,i).trim().replace(/^"|"$/g,""),n=line.slice(i+1).trim().replace(/^"|"$/g,"").trim(),m,iso="";
if(m=ds0.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))iso=m[1]+"-"+p2(+m[2])+"-"+p2(+m[3]);else if(m=ds0.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/))iso=m[3]+"-"+p2(+m[2])+"-"+p2(+m[1]);
if(!iso||!n||isNaN(pd(iso).getTime())){if(!/date/i.test(ds0))bad++;return}ok.push({d:iso,n:n})});
if(!ok.length)return toast("No valid rows found. Use lines like 2027-01-26,Republic Day.");
Promise.all(ok.map(function(h){return HR.col.h.doc(h.d).set({date:h.d,name:h.n})})).then(function(){toast(ok.length+" holiday(s) saved"+(bad?", "+bad+" row(s) skipped":""));logAct("Uploaded "+ok.length+" holidays")}).catch(function(){toast("Couldn’t save the holidays")})};
