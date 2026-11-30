/* Local-only stand-in for the claude.ai artifact runtime (window.claude).
   Data lives in this browser's localStorage. For evaluation/demo only:
   no sharing between users or devices, and the AI assistant is unavailable. */
(function(){
var KEY="wakabaos_db",store={};try{store=JSON.parse(localStorage.getItem(KEY)||"{}")}catch(e){}
try{if(!Object.keys(store).length&&/[?&]demo=1/.test(location.search)&&window.WAKABA_SAMPLE)store=JSON.parse(JSON.stringify(window.WAKABA_SAMPLE))}catch(e){}
var subs=[],uid=0;
function save(){try{localStorage.setItem(KEY,JSON.stringify(store))}catch(e){}}
function C(n){return store[n]||(store[n]={})}
function clone(x){return x==null?x:JSON.parse(JSON.stringify(x))}
function notify(n){setTimeout(function(){subs.slice().forEach(function(s){if(s.col==n)s.fire()})},0)}
function docRef(col,id){
 function snap(){var d=C(col)[id];return{id:id,exists:d!==undefined,fromCache:false,data:function(){return clone(d)}}}
 return{id:id,
 get:function(){return Promise.resolve(snap())},
 set:function(d){C(col)[id]=clone(d);save();notify(col);return Promise.resolve()},
 update:function(d){var o=C(col)[id];if(!o)return Promise.reject({code:"not-found"});Object.keys(d).forEach(function(k){o[k]=clone(d[k])});save();notify(col);return Promise.resolve()},
 delete:function(){delete C(col)[id];save();notify(col);return Promise.resolve()},
 onSnapshot:function(cb){var s={col:col,fire:function(){cb(snap())}};subs.push(s);setTimeout(s.fire,0);return function(){}}}}
function query(col,w,o,l){
 function run(){var docs=Object.keys(C(col)).map(function(id){return{id:id,exists:true,data:function(){return clone(C(col)[id])}}});
  w.forEach(function(c){docs=docs.filter(function(d){var v=d.data()[c[0]];switch(c[1]){case"==":case"eq":return v==c[2];case">=":return v>=c[2];case"<=":return v<=c[2];case">":return v>c[2];case"<":return v<c[2];default:return true}})});
  if(o)docs.sort(function(a,b){var x=a.data()[o[0]],y=b.data()[o[0]];return(x<y?-1:x>y?1:0)*(o[1]=="desc"?-1:1)});
  if(l)docs=docs.slice(0,l);return{docs:docs,fromCache:false,size:docs.length}}
 return{where:function(f,op,v){return query(col,w.concat([[f,op,v]]),o,l)},orderBy:function(f,d){return query(col,w,[f,d||"asc"],l)},limit:function(n){return query(col,w,o,n)},
 doc:function(id){return docRef(col,id||("a"+(++uid)+Math.random().toString(36).slice(2,8)))},
 onSnapshot:function(cb){var s={col:col,fire:function(){cb(run())}};subs.push(s);setTimeout(s.fire,0);return function(){}},get:function(){return Promise.resolve(run())}}}
var db={collection:function(n){return query(n,[],null,0)},doc:function(p){var a=p.split("/");return docRef(a[0],a[1])}};
window.claude={use:function(n){
 if(n=="db")return Promise.resolve(db);
 if(n=="user")return Promise.resolve({isOwner:function(){return Promise.resolve(true)},canEdit:function(){return Promise.resolve(true)}});
 return Promise.resolve(null)}};
})();
