/* Queue and Log Academy. Course content is in one JSON file per course, listed in ORDER.
   Saved data is one document per item, day and exam in data/users/<viewer id>. */
{
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const app=$('#app'),FL={},BANK={},C={},ITEM={},ORDER=['linux','mq','mqcert','kafka','docker','k8s','terraform'];
const SUB=new RegExp(`^(${ORDER.join('|')})-(exam|interview|commands|reference|plan)$`);
const pad=n=>String(n).padStart(2,'0');
const dkey=(d=new Date())=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const parseDay=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const fmtDay=d=>d.toLocaleDateString(undefined,{day:'numeric',month:'short'});
const hm=s=>{const m=Math.round(s/60);return m<60?`${m} min`:`${Math.floor(m/60)} h ${m%60?pad(m%60)+' min':''}`.trim()};
const pct=(a,b)=>b?Math.round(a/b*100):0;
const plural=(n,w)=>`${n} ${w}${n===1?'':'s'}`;

const HOSTED=!window.claude?.use; /* true on a normal web server, false inside Claude */

/* ---------- store ---------- */
const LS='qla-docs';
const S={docs:{},ready:false,mode:'wait',col:null,queue:[],timers:{},busy:{},dirty:new Set()};
const canon=o=>JSON.stringify(o,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:1)):v);
const clone=o=>JSON.parse(JSON.stringify(o));
function say(t){$('#save').hidden=!t;$('#save .in').textContent=t||''}
function status(){
  if(S.mode==='wait')return say('Loading your saved progress');
  if(S.mode==='slow')return say('Your saved progress cannot be reached yet. You can go on studying, and it will be saved when the connection returns.');
  if(S.mode==='local')return say(HOSTED?(Object.keys(S.docs).length?'':'Your progress is saved in this browser. Use Save backup in Progress to move it to another device.'):'Progress is saved in this browser only. Sign in to Claude and open the site there to keep it on all your devices.');
  if(S.mode==='error')return say('Saving failed. Your latest changes are not stored. Check your connection.');
  say('');
}
function patch(id,fn){
  const d=clone(S.docs[id]||{});fn(d);S.docs[id]=d;
  if(!S.ready){S.queue.push([id,fn]);return}
  save(id);
}
function save(id,wait=700){S.dirty.add(id);clearTimeout(S.timers[id]);S.timers[id]=setTimeout(()=>flush(id),wait)}
async function flush(id){
  if(!S.dirty.has(id))return;
  if(S.mode==='local'||!S.col){S.dirty.delete(id);try{localStorage.setItem(LS,JSON.stringify(S.docs))}catch(e){S.mode='error';status()}return}
  if(S.busy[id])return;
  S.busy[id]=true;S.dirty.delete(id);
  try{S.docs[id]?await S.col.doc(id).set(clone(S.docs[id])):await S.col.doc(id).delete();if(S.mode==='error'){S.mode='db';status()}}
  catch(e){
    S.dirty.add(id);
    if(e&&e.code==='invalid_argument'){S.mode='local';S.col=null;status()}else{S.mode='error';status();S.timers[id]=setTimeout(()=>flush(id),8000+Math.random()*4000);S.busy[id]=false;return}
  }
  S.busy[id]=false;if(S.dirty.has(id))flush(id);
}
function replay(){S.ready=true;const q=S.queue;S.queue=[];for(const[id,fn]of q){const d=clone(S.docs[id]||{});fn(d);S.docs[id]=d;save(id)}}
function goLocal(){let o={};try{o=JSON.parse(localStorage.getItem(LS)||'{}')}catch(e){}S.docs=o;S.mode='local';replay();status();refresh()}
async function connect(){
  if(!window.claude?.use)return goLocal();
  let db=null,id=null;
  try{const[a,b]=await Promise.all([claude.use('db'),claude.use('user')]);db=a;id=b?await b.id():null}catch(e){}
  if(!db||!id)return goLocal();
  S.col=db.collection('data/users/'+id);
  const slow=setTimeout(()=>{if(!S.ready){S.mode='slow';status()}},10000);
  S.col.onSnapshot(snap=>{
    if(snap.metadata.fromCache&&!S.ready)return;
    let changed=!S.ready;const seen=new Set();
    for(const x of snap.docs){seen.add(x.id);if(S.dirty.has(x.id)||S.busy[x.id])continue;const v=x.data();if(!S.docs[x.id]||canon(S.docs[x.id])!==canon(v)){S.docs[x.id]=clone(v);changed=true}}
    if(!S.ready){clearTimeout(slow);for(const k in S.docs)if(!seen.has(k))delete S.docs[k];S.mode='db';replay();status()}
    else if(!snap.metadata.fromCache)for(const k in S.docs)if(!seen.has(k)&&!S.dirty.has(k)&&!S.busy[k]){delete S.docs[k];changed=true}
    if(changed)refresh();
  },e=>{clearTimeout(slow);if(!S.ready)goLocal();else{S.mode='error';status()}});
}
const it=id=>S.docs['i-'+id]||{};
const done=id=>!!it(id).done;
const event=(k,id,x)=>{const n=new Date();patch('d-'+dkey(n),d=>{d.t='day';d.secs=d.secs||0;d.ev=(d.ev||[]).concat([{h:pad(n.getHours())+':'+pad(n.getMinutes()),k,id,...(x!=null?{x}:{})}]).slice(-80)})};
function finish(id){if(done(id))return;patch('i-'+id,d=>{d.t='item';d.done=Date.now();d.at=Date.now()});event('done',id)}
const settings=()=>({goal:60,...(S.docs.settings||{})});
const days=()=>Object.keys(S.docs).filter(k=>k.startsWith('d-')).sort().map(k=>({k:k.slice(2),...S.docs[k]}));
const secsOn=k=>S.docs['d-'+k]?.secs||0;
const active=k=>{const d=S.docs['d-'+k];return !!d&&((d.secs||0)>=60||(d.ev||[]).length>0)};
function streak(){let n=0,d=new Date();if(!active(dkey(d)))d=addDays(d,-1);while(active(dkey(d))){n++;d=addDays(d,-1)}return n}

/* ---------- study clock ---------- */
let route='home',lastMove=Date.now(),acc=0,accId=null;
for(const e of['pointerdown','keydown','scroll','touchstart'])addEventListener(e,()=>{lastMove=Date.now()},{passive:true,capture:true});
const studying=()=>ITEM[route]||/-(exam|interview|commands|reference)$|^practice-|-flow-/.test(route);
function bank(){
  if(acc<5){acc=0;return}
  const s=acc,id=accId;acc=0;
  patch('d-'+dkey(),d=>{d.t='day';d.secs=(d.secs||0)+s});
  if(ITEM[id])patch('i-'+id,d=>{d.t='item';d.secs=(d.secs||0)+s;d.at=Date.now()});
}
setInterval(()=>{if(document.visibilityState==='visible'&&studying()&&Date.now()-lastMove<240000){acc+=5;accId=route}if(acc>=60)bank()},5000);
addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){bank();for(const id of[...S.dirty]){clearTimeout(S.timers[id]);flush(id)}}});

/* ---------- small markdown ---------- */
const inl=s=>esc(s).replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>').replace(/\[([^\]]+)\]\((#[a-z0-9-]+)\)/g,'<a href="$2">$1</a>');
const codeBox=(t,l)=>`<div class="cb"><span>${esc(l||'text')}</span><button data-copy>Copy</button><pre><code style="background:none;padding:0">${esc(t)}</code></pre></div>`;
function md(src){
  const L=src.split('\n');let o='',i=0;
  while(i<L.length){
    const s=L[i];
    if(s.startsWith('```')){const l=s.slice(3).trim(),b=[];i++;while(i<L.length&&!L[i].startsWith('```'))b.push(L[i++]);i++;o+=codeBox(b.join('\n'),l);continue}
    if(s.startsWith('### ')){o+=`<h3>${inl(s.slice(4))}</h3>`;i++;continue}
    if(s.startsWith('> ')){o+=`<blockquote>${inl(s.slice(2))}</blockquote>`;i++;continue}
    if(/^- /.test(s)){o+='<ul>';while(i<L.length&&/^- /.test(L[i]))o+=`<li>${inl(L[i++].slice(2))}</li>`;o+='</ul>';continue}
    if(/^\d+\. /.test(s)){o+='<ol>';while(i<L.length&&/^\d+\. /.test(L[i]))o+=`<li>${inl(L[i++].replace(/^\d+\. /,''))}</li>`;o+='</ol>';continue}
    if(s.startsWith('|')){const r=[];while(i<L.length&&L[i].startsWith('|'))r.push(L[i++].replace(/^\|\s?|\s?\|$/g,'').split(' | ').map(x=>x.trim()));
      const h=r.shift().map(x=>x.replace(/^\|\s*/,''));o+=`<table class="${h.length>2?'stack':''}"><thead><tr>${h.map(c=>`<th>${inl(c)}</th>`).join('')}</tr></thead><tbody>${r.map(x=>`<tr>${x.map((c,j)=>`<td data-l="${esc(h[j]||'')}">${inl(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;continue}
    if(!s.trim()){i++;continue}
    const p=[];while(i<L.length&&L[i].trim()&&!/^(```|### |> |- |\d+\. |\|)/.test(L[i]))p.push(L[i++]);
    o+=`<p>${inl(p.join(' '))}</p>`;
  }
  return o;
}

/* ---------- course helpers ---------- */
const items=c=>C[c].modules.flatMap(m=>m.items);
const prog=c=>{const l=items(c);return{n:l.filter(x=>done(x.id)).length,all:l.length,left:l.filter(x=>!done(x.id)).reduce((a,x)=>a+x.mins,0)}};
const nextItem=c=>items(c).find(x=>!done(x.id));
const lastId=()=>{const a=Object.keys(S.docs).filter(k=>k.startsWith('i-')&&S.docs[k].at&&ITEM[k.slice(2)]).sort((x,y)=>S.docs[y].at-S.docs[x].at)[0];return a?a.slice(2):null};
function resume(){const l=lastId();if(!l)return null;if(!done(l))return ITEM[l];const c=ITEM[l].c;return nextItem(c)?ITEM[nextItem(c).id]:null}
const exams=c=>Object.keys(S.docs).filter(k=>k.startsWith('x-')&&(!c||S.docs[k].c===c)).map(k=>S.docs[k]).sort((a,b)=>b.at-a.at);
const kind={lesson:'Lesson',lab:'Lab',quiz:'Check',list:'Checklist'};
const state=id=>done(id)?'done':it(id).at?'started':'';
const row=(x,cur)=>`<li><a href="#${x.id}" ${cur===x.id?'aria-current="page"':''}><i class="dot ${state(x.id)}" role="img" aria-label="${({done:'Done',started:'Started'})[state(x.id)]||'Not started'}"></i><span class="t">${x.type==='lab'?'<b>Lab.</b> ':''}${esc(x.title)}</span><span class="sm">${x.type==='quiz'&&it(x.id).best!=null?it(x.id).best+'%':x.mins+' min'}</span></a></li>`;
const bar=(n,l)=>`<div class="bar" role="progressbar" aria-valuenow="${n}" aria-valuemin="0" aria-valuemax="100" aria-label="${esc(l)}"><i style="width:${n}%"></i></div>`;
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};

/* ---------- home ---------- */
const demo={put:3,off:1};
function drawDemo(){
  const q=$('#dq');if(!q)return;
  const wait=[];for(let i=demo.off;i<demo.put;i++)wait.push(i);
  q.innerHTML=Array.from({length:8},(_,i)=>i<wait.length?`<b>${wait[i]}</b>`:'<b class="e"></b>').join('');
  $('#dl').innerHTML=Array.from({length:8},(_,i)=>i<demo.put?`<b class="${i<demo.off?'rd':''}">${i}</b>`:'<b class="e"></b>').join('');
  const at=Math.min(demo.off,7);$('#dp').innerHTML=`<span style="${at>4?`right:${(7-at)*12.5}%`:`left:${at*12.5}%`}">next read: offset ${demo.off}</span>`;
  $('#dqn').textContent=`depth ${demo.put-demo.off}`;$('#dln').textContent=`${plural(demo.put,'record')} kept, lag ${demo.put-demo.off}`;
  $('#dput').disabled=demo.put>=8;$('#dget').disabled=demo.off>=demo.put;$('#dre').disabled=!demo.off;
}
function home(){
  const r=resume(),g=settings().goal,t=secsOn(dkey());
  const n=r||ITEM[ORDER.map(c=>nextItem(c)?.id).find(Boolean)];
  const total=days().reduce((a,d)=>a+(d.secs||0),0);
  app.innerHTML=`<section class="hero"><div class="in band"><div><h1>Learn Linux, MQ, Kafka, Docker, Kubernetes and Terraform</h1>
  <p style="margin-top:16px">Six courses and an IBM MQ exam plan for middleware and DevOps engineers, from first install to production incidents. Every lesson, lab step and score is tracked for you.</p>
  ${n?`<div class="next"><span class="sm mut">${r?'Continue where you stopped':'Start here'}: ${esc(C[n.c].short)}, module ${n.m.n}</span><h3>${esc(n.type==='quiz'?'Module check: '+n.m.title:n.title)}</h3><a class="btn pri" href="#${n.id}">${r?'Continue':'Start'}, ${n.mins} min</a></div>`:'<div class="next"><h3>You have finished all courses</h3><a class="btn pri" href="#progress">See your record</a></div>'}</div>
  <div class="demo" aria-label="Queue and log compared"><h3>MQ queue <span id="dqn"></span></h3><div class="lane q" id="dq"></div><p class="sm mut">A read takes the message away.</p>
  <h3 style="margin-top:20px">Kafka log <span id="dln"></span></h3><div class="lane l" id="dl"></div><div class="ptr" id="dp"></div><p class="sm mut">A read only moves your offset.</p>
  <div class="row"><button id="dput">Write</button><button id="dget">Read</button><button id="dre">Reset</button></div></div></div></section>
  <section class="in band"><div class="stats"><div><b>${hm(t)}</b><span>today, goal ${g} min</span></div><div><b>${plural(streak(),'day')}</b><span>study streak</span></div><div><b>${hm(total)}</b><span>total study time</span></div><div><b>${Object.keys(ITEM).filter(done).length} of ${Object.keys(ITEM).length}</b><span>items finished</span></div></div></section>
  ${examCard()}<section class="in" style="padding-bottom:40px"><h2>New to MQ or Kafka? Start with the pictures</h2><p class="mut" style="margin:8px 0 14px">Short flow charts in plain words, each with an answer for your interview.</p><div class="row"><a class="btn" href="#mq-flows">IBM MQ flow charts</a><a class="btn" href="#kafka-flows">Kafka flow charts</a></div></section><section class="in" style="padding-bottom:56px">${cards()}</section>`;
  drawDemo();
  $('#dput').onclick=()=>{demo.put++;drawDemo()};$('#dget').onclick=()=>{demo.off++;drawDemo()};$('#dre').onclick=()=>{demo.put=3;demo.off=0;drawDemo()};
}
function courses(){app.innerHTML=`<div class="in band"><h1>Courses</h1><p style="margin:16px 0 28px">Take them in any order. Linux is the base for all the others. For a DevOps role, go on with Docker, then Kubernetes, then Terraform. MQ and Kafka stand on their own. For the IBM certificate, open the MQ exam plan, which uses the IBM MQ course as well.</p>${cards()}<h2 style="margin:44px 0 10px">Interview commands</h2><p>Short tasks with the exact command, for a quick drill before an interview.</p><div class="row">${ORDER.map(c=>`<a class="btn" href="#${c}-commands">${esc(C[c].short)}, ${C[c].commands.length}</a>`).join('')}</div></div>`}
const cards=()=>`<div class="two">${ORDER.map(c=>{const x=C[c],p=prog(c),l=items(c);return`<div class="trk ${c}"><h2>${esc(x.name)}</h2><p>${esc(x.tag)}</p><p class="sm">${l.filter(i=>i.type==='lesson').length} lessons, ${l.filter(i=>i.type==='lab').length||x.modules.length} ${x.path?'checklists':'labs'}, ${plural(x.modules.length,'module')}, about ${Math.round(l.reduce((a,i)=>a+i.mins,0)/60)} hours. Prepares for ${esc(x.exam.code)}.</p>${bar(pct(p.n,p.all),x.short+' progress')}<p class="sm">${p.n} of ${p.all} finished</p><a class="btn" href="#${c}">Open course</a></div>`}).join('')}</div>`;

/* ---------- course page ---------- */
function course(c){
  const x=C[c],p=prog(c),n=nextItem(c),best=Math.max(0,...exams(c).map(e=>e.score));
  app.innerHTML=`<div class="in band"><h1>${esc(x.name)}</h1><p class="mut" style="margin:14px 0 20px">${esc(x.tag)} The topics follow the ${esc(x.exam.code)} exam (${esc(x.exam.title)}).</p>
  <div style="max-width:640px">${bar(pct(p.n,p.all),'Course progress')}<p class="sm mut" style="margin:8px 0 18px">${p.n} of ${p.all} finished, ${hm(p.left*60)} of content left</p></div>
  <div class="row">${n?`<a class="btn pri" href="#${n.id}">${p.n?'Continue':'Start the course'}</a>`:''}<a class="btn" href="#${c}-exam">Mock exam</a>${SETS.some(s=>s.id===c)?`<a class="btn" href="#practice-${c}">Practice questions</a>`:''}${x.path?`<a class="btn" href="#${c}-plan">Day plan</a>`:''}${FL[c]||x.also&&FL[x.also]?`<a class="btn" href="#${FL[c]?c:x.also}-flows">Flow charts</a>`:''}${x.interview.length?`<a class="btn" href="#${c}-interview">Interview questions</a>`:''}<a class="btn" href="#${c}-commands">${x.path?'Commands to know':'Interview commands'}</a><a class="btn" href="#${c}-reference">${x.path?'Quick facts':'Command reference'}</a></div>
  ${!n?`<div class="next" style="background:var(--pale);max-width:640px"><h3>${best>=x.exam.passp?'Course complete':'All modules finished'}</h3><p>${best>=x.exam.passp?`Every lesson, lab and check is done, and your best mock exam is ${best}%. This is your own study record, not a vendor certificate.`:`Reach ${x.exam.passp}% in the mock exam to complete the course.`}</p></div>`:''}
  <div style="margin-top:36px">${x.modules.map(m=>`<section class="mod" id="${x.p}-m${m.n}"><div><h2>${m.n}. ${esc(m.title)}</h2><p>${esc(m.blurb)}</p><span class="sm">Exam topic: ${esc(m.domain)}</span></div><ul class="its">${m.items.map(i=>row(i)).join('')}</ul></section>`).join('')}</div></div>`;
}

/* ---------- lesson, lab, module check ---------- */
let run=null;
function player(id){
  const x=ITEM[id],m=x.m,all=items(x.c),i=all.findIndex(y=>y.id===id),prev=all[i-1],next=all[i+1],d=it(id);
  const head=`<p class="sm mut" style="margin-bottom:8px"><a href="#${x.c}">${esc(C[x.c].short)}</a>, module ${m.n}: ${esc(m.title)}</p><h1 style="font-size:clamp(30px,4.4vw,44px)">${esc(x.type==='quiz'?'Module check: '+m.title:x.title)}</h1><p class="sm mut" style="margin:12px 0 26px">${kind[x.type]}, about ${x.mins} minutes <span id="st"></span></p>`;
  let body='';
  if(x.type==='lesson')body=`<div class="md">${md(x.md)}</div>`;
  if(x.type==='lab'||x.type==='list'){const[intro,...st]=x.md.split(/^#\. /m);x.steps=st.length;body=`<div class="md">${md(intro)}${st.map((s,k)=>`<div class="step ${d.steps?.[k]?'ok':''}"><input type="checkbox" id="step-${k}" data-step="${k}" ${d.steps?.[k]?'checked':''} aria-label="Step ${k+1} done"><div>${md(s)}</div></div>`).join('')}</div>`}
  if(x.type==='quiz')body='<div id="quiz"></div>';
  app.innerHTML=`<div class="in band less"><nav class="side" aria-label="Module ${m.n}"><h3>${m.n}. ${esc(m.title)}</h3><ul class="its">${m.items.map(y=>row(y,id)).join('')}</ul></nav><article>${head}${body}
  <div class="end"><div class="row">${x.type==='quiz'?'':`<button class="pri" id="fin"></button>`}${next?`<a class="btn" id="nx" href="#${next.id}">Next: ${esc(next.type==='quiz'?'Module check':next.title)}</a>`:`<a class="btn" href="#${x.c}-exam">Take the mock exam</a>`}<button id="mark"></button></div>
  <label for="note" style="display:block;margin:28px 0 8px;font-weight:600">My notes</label><textarea id="note" rows="5" style="max-width:760px" placeholder="Commands that worked, errors you saw, questions to look up">${esc(d.note||'')}</textarea>
  ${prev?`<p style="margin-top:18px"><a href="#${prev.id}">Previous: ${esc(prev.type==='quiz'?'Module check':prev.title)}</a></p>`:''}</div></article></div>`;
  const paint=()=>{const v=it(id);$('#st').textContent=(v.secs?`, ${hm(v.secs)} spent`:'')+(v.done?`, finished ${fmtDay(new Date(v.done))}`:'');$('#mark').textContent=v.mark?'Remove bookmark':'Bookmark';if($('#fin')){$('#fin').textContent=v.done?'Mark as not finished':x.type!=='lesson'?`Mark ${x.type==='lab'?'lab':'checklist'} as finished`:'Mark finished and continue';$('#fin').classList.toggle('pri',!v.done)}$$('.side .dot').forEach((e,k)=>{e.className='dot '+state(m.items[k].id)})};
  paint();
  if($('#fin'))$('#fin').onclick=()=>{if(done(id)){patch('i-'+id,v=>{delete v.done});paint();return}finish(id);if(x.type==='lesson'&&next)location.hash=next.id;else paint()};
  $('#mark').onclick=()=>{patch('i-'+id,v=>{v.t='item';v.mark=!v.mark});paint()};
  $('#note').oninput=e=>{const t=e.target.value;patch('i-'+id,v=>{v.t='item';v.note=t})};
  $$('[data-step]').forEach(b=>b.onchange=()=>{const k=b.dataset.step;patch('i-'+id,v=>{v.t='item';v.at=Date.now();v.steps={...(v.steps||{})};v.steps[k]=b.checked});b.closest('.step').classList.toggle('ok',b.checked);if($$('[data-step]').every(y=>y.checked))finish(id);paint()});
  if(x.type==='quiz')quiz(id,paint);
  if(S.ready&&!d.at)patch('i-'+id,v=>{v.t='item';v.at=Date.now()});
}
const deal=(m,k,c)=>({m,k,c,o:shuffle([0,1,2,3]),a:null,f:false});
function quiz(id,paint){
  const x=ITEM[id],box=$('#quiz'),bank=k=>x.m.quiz[k];
  if(!run||run.id!==id)run={id,q:shuffle(x.m.quiz.map((_,k)=>k)).map(k=>deal(x.m.n,k))};
  const draw=()=>{
    const left=run.q.filter(q=>q.a==null).length,ok=run.q.filter(q=>q.a===0).length,sc=pct(ok,run.q.length),v=it(id);
    box.innerHTML=`<p class="mut">${plural(run.q.length,'question')}. You need 70% to finish the module.${v.best!=null?` Your best so far is ${v.best}% in ${plural(v.tries||1,'try').replace('trys','tries')}.`:''}</p>`+run.q.map((q,n)=>{const b=bank(q.k),a=q.a!=null;return`<div class="qz"><h3>${n+1}. ${esc(b.q)}</h3>${q.o.map(o=>`<button class="op ${a&&o===0?'good':a&&o===q.a?'bad':''}" id="q${n}o${o}" data-q="${n}" data-o="${o}" ${a?'disabled':''}>${esc(b.a[o])}</button>`).join('')}${a?`<p class="ex"><b>${q.a===0?'Correct.':'Not right.'}</b> ${esc(b.e)}</p>`:''}</div>`}).join('')+(left?`<p class="mut">${plural(left,'question')} left</p>`:`<div class="qz" id="res"><div class="big">${sc}%</div><p style="margin-top:10px">${sc>=70?'Passed. This module is finished.':'Not passed yet. Read the explanations, look at the lessons again, then try once more.'}</p><button id="again">Try again with a new order</button></div>`);
    $$('.op',box).forEach(b=>b.onclick=()=>{const q=run.q[b.dataset.q];if(q.a!=null)return;q.a=+b.dataset.o;
      if(run.q.every(y=>y.a!=null)){const s=pct(run.q.filter(y=>y.a===0).length,run.q.length);patch('i-'+id,w=>{w.t='item';w.at=Date.now();w.tries=(w.tries||0)+1;w.last=s;w.best=Math.max(w.best||0,s)});event('quiz',id,s);if(s>=70)finish(id);paint()}
      draw()});
    if($('#again'))$('#again').onclick=()=>{run=null;quiz(id,paint);scrollTo(0,0)};
  };
  draw();
}

/* ---------- mock exam ---------- */
let tick=null;
const keepRun=()=>{try{run?sessionStorage.setItem('qla-run',JSON.stringify(run)):sessionStorage.removeItem('qla-run')}catch(e){}};
function build(c){
  const x=C[c],pool={};[c,x.also].filter(Boolean).forEach(o=>C[o].modules.forEach(m=>m.quiz.forEach((_,k)=>(pool[m.domain]=pool[m.domain]||[]).push(deal(m.n,k,o)))));(BANK[c]||[]).forEach((b,k)=>(pool[b.d]=pool[b.d]||[]).push(deal(0,k,c)));
  let out=[],rest=[];for(const d in x.exam.weights){const s=shuffle(pool[d]||[]),n=Math.floor(x.exam.weights[d]/100*x.exam.n);out.push(...s.slice(0,n));rest.push(...s.slice(n))}
  return shuffle(out.concat(shuffle(rest).slice(0,x.exam.n-out.length)));
}
function exam(c){
  clearInterval(tick);const x=C[c],id=c+'-exam',M=q=>q.m?C[q.c||c].modules[q.m-1]:x.modules.find(m=>m.domain===BANK[c][q.k].d),B=q=>q.m?M(q).quiz[q.k]:BANK[c][q.k];
  if(run?.id===id&&!run.over)return sit();
  if(run?.id===id&&run.over)return result();
  const h=exams(c);
  app.innerHTML=`<div class="in band"><h1>${esc(x.short)} mock exam</h1><p style="margin:16px 0">${x.exam.n} questions in ${x.exam.mins} minutes, mixed by the topic weights below. The pass line is ${x.exam.passp}%. You see answers and weak topics at the end.</p><p class="mut">Real exam ${esc(x.exam.code)}: ${esc(x.exam.real)}. Questions come from the module checks and the practice questions${x.also?` here and in the ${esc(C[x.also].short)} course, and each mock draws a new set`:''}, so finish those first for a fair result. They are written for this site and are not real exam questions.</p>
  <button class="pri" id="go">Start the exam</button>
  <div class="cols" style="margin-top:40px"><section><h2>Topic weights</h2><div style="margin-top:14px">${Object.entries(x.exam.weights).map(([d,w])=>`<div class="hb"><span>${esc(d)}</span><div class="bar"><i style="width:${w/Math.max(...Object.values(x.exam.weights))*100}%"></i></div><span>${w}%</span></div>`).join('')}</div></section>
  <section><h2>Your attempts</h2>${h.length?h.map(e=>`<div class="hb"><span>${fmtDay(new Date(e.at))}, ${hm(e.secs)}</span>${bar(e.score,'Score')}<span>${e.score}%</span></div>`).join(''):'<p class="mut" style="margin-top:14px">No attempts yet. Your scores will be listed here.</p>'}</section></div></div>`;
  $('#go').onclick=()=>{run={id,q:build(c),at:0,start:Date.now(),end:Date.now()+x.exam.mins*60000};keepRun();sit();scrollTo(0,0)};
  function sit(){
    const q=run.q[run.at],b=B(q),n=run.q.filter(y=>y.a!=null).length;
    app.innerHTML=`<div class="in band"><div class="row sp"><b>Question ${run.at+1} of ${run.q.length}</b><b id="clk" role="timer"></b></div><div style="margin:12px 0">${bar(pct(n,run.q.length),'Answered')}</div>
    <div class="qz" style="border:0"><h2 style="font-size:24px;margin-bottom:16px">${esc(b.q)}</h2>${q.o.map(o=>`<button class="op ${q.a===o?'sel':''}" data-o="${o}" aria-pressed="${q.a===o}">${esc(b.a[o])}</button>`).join('')}</div>
    <div class="row"><button id="pv" ${run.at?'':'disabled'}>Back</button><button id="nt" class="pri" ${run.at<run.q.length-1?'':'disabled'}>Next</button><button id="fl">${q.f?'Remove flag':'Flag for review'}</button></div>
    <div class="nums">${run.q.map((y,k)=>`<button data-n="${k}" class="${y.a!=null?'an':''} ${y.f?'fl':''}" ${k===run.at?'aria-current="true"':''} aria-label="Question ${k+1}${y.a!=null?', answered':''}${y.f?', flagged':''}">${k+1}</button>`).join('')}</div>
    <div id="endb"><button id="fn">Finish exam</button></div></div>`;
    const go=k=>{run.at=k;keepRun();sit()};
    $$('.op').forEach(e=>e.onclick=()=>{q.a=+e.dataset.o;keepRun();sit()});$$('[data-n]').forEach(e=>e.onclick=()=>go(+e.dataset.n));
    $('#pv').onclick=()=>go(run.at-1);$('#nt').onclick=()=>go(run.at+1);$('#fl').onclick=()=>{q.f=!q.f;keepRun();sit()};
    $('#fn').onclick=()=>{$('#endb').innerHTML=`<p>${plural(run.q.length-n,'question')} not answered. Finish now?</p><div class="row"><button class="pri" id="yes">Yes, show my result</button><button id="no">Go back</button></div>`;$('#yes').onclick=close;$('#no').onclick=sit};
    const t=()=>{const s=Math.max(0,Math.round((run.end-Date.now())/1000));if($('#clk'))$('#clk').textContent=`${Math.floor(s/60)}:${pad(s%60)} left`;if(!s)close()};
    clearInterval(tick);tick=setInterval(t,1000);t();
  }
  function close(){
    clearInterval(tick);if(run.over)return;run.over=true;
    const dom={};for(const q of run.q){const d=q.m?M(q).domain:B(q).d;dom[d]=dom[d]||[0,0];dom[d][1]++;if(q.a===0)dom[d][0]++}
    run.dom=dom;run.score=pct(run.q.filter(q=>q.a===0).length,run.q.length);
    const now=Date.now(),secs=Math.round((Math.min(now,run.end)-run.start)/1000);patch('x-'+now,d=>Object.assign(d,{t:'exam',c,at:now,score:run.score,secs,dom}));event('exam',id,run.score);keepRun();result();scrollTo(0,0);
  }
  function result(){
    const pass=run.score>=x.exam.passp,wrong=run.q.filter(q=>q.a!==0);
    app.innerHTML=`<div class="in band"><h1>${pass?'You passed the mock exam':'Not at the pass line yet'}</h1><div class="big" style="margin:20px 0">${run.score}%</div><p>The pass line here is ${x.exam.passp}%. ${pass?'Aim for the same result twice, on different days, before you book the real one.':'Start with the lowest topics below.'}</p>
    <div style="max-width:760px;margin:26px 0">${Object.entries(run.dom).sort((a,b)=>a[1][0]/a[1][1]-b[1][0]/b[1][1]).map(([d,[a,n]])=>`<div class="hb"><span>${esc(d)}</span>${bar(pct(a,n),d)}<span>${a} of ${n}</span></div>`).join('')}</div>
    <div class="row"><button class="pri" id="new">New exam</button><a class="btn" href="#${c}">Back to the course</a></div>
    ${wrong.length?`<h2 style="margin-top:40px">Review ${plural(wrong.length,'question')}</h2>${wrong.map(q=>{const b=B(q),m=M(q);return`<div class="qz"><h3>${esc(b.q)}</h3><p>${q.a==null?'You did not answer.':'You answered: '+esc(b.a[q.a])}</p><p><b>Correct: ${esc(b.a[0])}</b></p><p class="ex">${esc(b.e)}</p><p class="sm" style="margin-top:8px"><a href="#${m.items[0].id}">Go to ${m.items[0].c===c?'':esc(C[m.items[0].c].short)+' '}module ${m.n}, ${esc(m.title)}</a></p></div>`}).join('')}`:''}</div>`;
    $('#new').onclick=()=>{run=null;keepRun();exam(c);scrollTo(0,0)};
  }
}

/* ---------- flow charts ----------
   Ready charts are saved in i-<course>-fl as {known:{chartId:true}}. */
const flowOf=h=>{const m=/^([a-z0-9]+)-flow-([a-z]+)$/.exec(h),k=m&&FL[m[1]]?.findIndex(x=>x.id===m[2]);return m&&k>=0?[m[1],k]:null};
const ready=c=>S.docs['i-'+c+'-fl']?.known||{};
function flows(only){
  const list=FL[only]?[only]:Object.keys(FL).sort((a,b)=>ORDER.indexOf(a)-ORDER.indexOf(b));
  app.innerHTML=`<div class="in band"><h1>${FL[only]?esc(C[only].short)+' flow charts':'Flow charts'}</h1><p style="margin:16px 0">Each chart explains one thing in plain words, with an everyday comparison and a short answer to say in an interview. Do them in order, one or two a day.</p>
  ${list.map(c=>{const L=FL[c],k=ready(c),n=L.filter(x=>k[x.id]).length,nx=L.find(x=>!k[x.id]);return`<section style="margin-top:32px;max-width:900px"><div class="row sp"><h2>${esc(C[c].short)}</h2>${nx?`<a class="btn pri" href="#${c}-flow-${nx.id}">${n?'Next chart':'Start'}</a>`:''}</div><p class="sm mut" style="margin:10px 0 8px">${n} of ${L.length} you can explain</p>${bar(pct(n,L.length),C[c].short+' charts you can explain')}
  ${[...new Set(L.map(x=>x.g))].map(g=>`<h3 style="margin:26px 0 4px">${esc(g)}</h3><ul class="its">${L.filter(x=>x.g===g).map(x=>`<li><a href="#${c}-flow-${x.id}"><span class="dot ${k[x.id]?'done':''}"></span><span class="t">${esc(x.t)}</span><span class="sm">${k[x.id]?'Ready':x.n.length+' steps'}</span></a></li>`).join('')}</ul>`).join('')}<p class="sm" style="margin-top:14px"><a href="#${c}-interview">All ${esc(C[c].short)} interview questions</a></p></section>`}).join('')}</div>`;
}
function flow(c,k){
  const L=FL[c],x=L[k],N=x.n.length,key='i-'+c+'-fl';let upto=N,mode='all',miss=false;
  const node=(n,i)=>`<li class="fn ${n.k} ${mode==='walk'&&i===upto-1?'now':''}"><div class="fb"><b>${esc(n.t)}</b>${n.d?`<span>${esc(n.d)}</span>`:''}</div>${n.k==='ask'?`<div class="fs"><i>${esc(n.side)}</i><span>${esc(n.out)}</span></div>`:''}${i<N-1?`<div class="fa">${n.k==='ask'?`<i>${esc(n.main)}</i>`:''}</div>`:''}</li>`;
  app.innerHTML=`<div class="in band"><p class="sm mut" style="margin:0 0 10px"><a href="#${c}-flows">${esc(C[c].short)} flow charts</a>, ${k+1} of ${L.length}</p><h1>${esc(x.t)}</h1>
  <p class="like"><b>Think of it like this.</b> ${esc(x.like)}</p>
  <div class="row" id="fm" role="group" aria-label="Ways to learn this chart"><button data-m="all">Whole chart</button><button data-m="walk">One step at a time</button><button data-m="order">Test me</button></div>
  <div id="fc"></div>
  <p class="key"><b>Remember:</b> ${esc(x.key)}</p>
  <section style="max-width:760px"><h2 style="margin:36px 0 8px">Say it in the interview</h2><p class="mut">Say it out loud in your own words first. Then open the answer and compare.</p>
  <details class="ivc"><summary>Show a 30-second answer</summary><p>${esc(x.say)}</p></details>
  <h3 style="margin:24px 0 4px">They may ask next</h3>${x.f.map(([q,a])=>`<details class="ivc"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}
  <label class="fk" for="fk"><input type="checkbox" id="fk" ${ready(c)[x.id]?'checked':''}> I can explain this without looking</label></section>
  <div class="row end sp">${k?`<a class="btn" href="#${c}-flow-${L[k-1].id}">Previous</a>`:`<a class="btn" href="#${c}-flows">All charts</a>`}${k<L.length-1?`<a class="btn pri" href="#${c}-flow-${L[k+1].id}">Next: ${esc(L[k+1].t)}</a>`:`<a class="btn pri" href="#${c}-interview">Interview questions</a>`}</div></div>`;
  const box=$('#fc');let mix=[],got=0;
  const paint=()=>{
    $$('[data-m]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m===mode));
    if(mode==='order'){
      box.innerHTML=`<p style="margin:20px 0 10px"><b>${got<N?`Tap step ${got+1} of ${N}.`:'All steps are in the right order.'}</b> <span role="status">${miss?'Not that one yet. Try again.':''}</span></p>${got?`<ol class="fl">${x.n.slice(0,got).map(node).join('')}</ol>`:''}<div style="max-width:560px">${mix.filter(i=>i>=got).map(i=>`<button class="op" data-i="${i}">${esc(x.n[i].t)}</button>`).join('')}</div>${got===N?'<button id="ag">Test me again</button>':''}`;
      $$('[data-i]',box).forEach(b=>b.onclick=()=>{miss=+b.dataset.i!==got;if(!miss)got++;paint()});
      if($('#ag'))$('#ag').onclick=()=>go('order');
    }else{
      box.innerHTML=`<ol class="fl">${x.n.slice(0,upto).map(node).join('')}</ol>${mode==='walk'?`<div class="row" style="margin-bottom:20px"><button class="pri" id="fn">${upto<N?`Next step, ${upto} of ${N}`:'Start again'}</button></div>`:''}`;
      if($('#fn'))$('#fn').onclick=()=>{upto=upto<N?upto+1:1;paint();$('#fn').focus({preventScroll:true});$('#fn').scrollIntoView({block:'nearest'})};
    }
  };
  const go=m=>{mode=m;miss=false;got=0;upto=m==='walk'?1:N;mix=shuffle(x.n.map((_,i)=>i));paint()};
  $$('[data-m]').forEach(b=>b.onclick=()=>go(b.dataset.m));go('all');
  $('#fk').onchange=e=>patch(key,d=>{d.t='iv';d.known={...(d.known||{})};d.known[x.id]=e.target.checked});
}

/* ---------- practice questions ----------
   A set is every module-check question of its courses plus its part of bank.json.
   Results are kept per question in i-<set>-pq as {r:{hash:[times seen, times right, last result]}}. */
const SETS=[
  {id:'mqcert',name:'IBM MQ, C1000-200',from:['mqcert','mq'],note:'IBM Certified MQ v9.4 Administrator, Professional.'},
  {id:'mqbase',name:'IBM MQ foundations',from:[],note:"Associate level, for a first step before C1000-200. This is this site's own set. IBM's catalogue had no associate exam for MQ on 28 December 2026.",start:['mq-1-1','mq-1-2','mq-1-3','mq-2-3','mq-3-1','mq-3-2','mq-4-1','mq-4-3','mq-6-3','mq-10-2']},
  {id:'kafka',name:'Kafka, CCAAK',from:['kafka'],note:'Confluent Certified Administrator for Apache Kafka.'},
  {id:'docker',name:'Docker, DCA',from:['docker'],note:'Docker Certified Associate.'},
  {id:'k8s',name:'Kubernetes, CKA',from:['k8s'],note:'The real CKA is hands-on, so use these for knowledge and do the labs too.'},
  {id:'terraform',name:'Terraform Associate 004',from:['terraform'],note:'HashiCorp Certified: Terraform Associate.'},
  {id:'linux',name:'Linux, RHCSA EX200',from:['linux'],note:'The real RHCSA is hands-on, so use these for knowledge and do the labs too.'}];
const hash=s=>{let h=5381;for(let i=0;i<s.length;i++)h=(h*33^s.charCodeAt(i))>>>0;return'q'+h.toString(36)};
const poolOf={};
function questions(id){
  if(poolOf[id])return poolOf[id];const s=SETS.find(x=>x.id===id);
  return poolOf[id]=[...s.from.flatMap(c=>C[c].modules.flatMap(m=>m.quiz.map(b=>({...b,d:m.domain,go:m.items[0].id})))),
    ...(BANK[id]||[]).map(b=>({...b,go:s.from[0]?C[s.from[0]].modules.find(m=>m.domain===b.d)?.items[0].id:null}))].map(b=>({...b,h:hash(b.q)}));
}
const seen=id=>S.docs['i-'+id+'-pq']?.r||{};
const missed=id=>{const r=seen(id);return questions(id).filter(q=>r[q.h]&&!r[q.h][2])};
const tally=(id,l)=>{const r=seen(id),t=l.filter(q=>r[q.h]);return{n:l.length,seen:t.length,ok:t.filter(q=>r[q.h][2]).length}};
let pr=null;
function practice(){
  app.innerHTML=`<div class="in band"><h1>Practice questions</h1><p style="margin:16px 0">Pick an exam and answer as many questions as you like. You see the answer and the reason at once, and questions you miss come back until you get them right.</p>
  <p class="mut">All questions are written for this site from public exam topics. There are no exam dumps here. Copied exam questions break the vendors' exam rules and can cost you the certificate, and many of their answers are wrong.</p>
  <div style="max-width:900px;margin-top:28px">${SETS.map(s=>{const t=tally(s.id,questions(s.id)),m=missed(s.id).length;return`<section class="mod"><div><h2>${esc(s.name)}</h2><p>${esc(s.note)}</p></div><div>${bar(pct(t.ok,t.n),s.name+' questions right')}<p class="sm" style="margin:8px 0 14px">${t.n} questions. ${t.seen?`${t.seen} tried, ${t.ok} right the last time${m?`, ${m} to repeat`:''}.`:'None tried yet.'}</p><div class="row"><a class="btn" href="#practice-${s.id}">Practise</a>${s.from[0]?`<a class="btn" href="#${s.id}-exam">Timed mock exam</a>`:''}</div></div></section>`}).join('')}</div></div>`;
}
function begin(id,l,what){pr={id,what,at:0,q:l.map(b=>({b,o:shuffle([0,1,2,3]),a:null})),logged:false};drill(id);scrollTo(0,0)}
function drill(id){
  const s=SETS.find(x=>x.id===id),all=questions(id),r=seen(id);
  if(pr&&pr.id===id)return ask();
  const T=[...new Set(all.map(q=>q.d))],m=missed(id),fresh=all.filter(q=>!r[q.h]);
  /* new questions first, then those missed, then the rest */
  const mixed=(l,n)=>{const w=q=>!r[q.h]?0:r[q.h][2]?2:1;return shuffle(l).sort((a,b)=>w(a)-w(b)).slice(0,n)};
  app.innerHTML=`<div class="in band"><h1>${esc(s.name)} practice</h1><p style="margin:16px 0">${esc(s.note)}</p><p><b>${all.length} questions, ${fresh.length} new, ${m.length} to repeat</b></p>
  <div class="row"><button class="pri" data-go="10">Start 10</button><button data-go="25">Start 25</button><button data-go="${all.length}">All ${all.length}</button><button id="ms" ${m.length?'':'disabled'}>Repeat ${m.length} missed</button></div>
  ${s.start?`<h2 style="margin:40px 0 10px">Read first</h2><ul class="its" style="max-width:820px">${s.start.map(i=>row(ITEM[i])).join('')}</ul>`:''}
  <h2 style="margin:40px 0 10px">By topic</h2><div style="max-width:820px">${T.map((d,k)=>{const l=all.filter(q=>q.d===d),t=tally(id,l);return`<div class="tp"><div><b>${esc(d)}</b><br><span class="sm mut">${t.n} questions${t.seen?`, ${t.ok} of ${t.seen} tried are right`:''}</span></div><button data-t2="${k}">Practise</button></div>`}).join('')}</div>
  <p style="margin-top:28px"><a href="#practice">All exams</a>${s.from[0]?`, <a href="#${id}-exam">timed mock exam</a>`:''}</p></div>`;
  $$('[data-go]').forEach(b=>b.onclick=()=>begin(id,mixed(all,+b.dataset.go),'Mixed'));
  $('#ms').onclick=()=>begin(id,shuffle(m),'Missed questions');
  $$('[data-t2]').forEach(b=>b.onclick=()=>{const d=T[b.dataset.t2];begin(id,mixed(all.filter(q=>q.d===d),1e3),d)});
  function ask(){
    const n=pr.q.length,did=pr.q.filter(q=>q.a!=null),ok=did.filter(q=>q.a===0).length;
    if(pr.at>=n||pr.end)return done2();
    const q=pr.q[pr.at],b=q.b,a=q.a!=null;
    app.innerHTML=`<div class="in band"><div class="row sp"><b>Question ${pr.at+1} of ${n}</b><span class="mut">${ok} of ${did.length} right</span></div><div style="margin:12px 0">${bar(pct(did.length,n),'Answered')}</div>
    <div class="qz" style="border:0"><p class="sm mut" style="margin:0 0 8px">${esc(b.d)}</p><h2 style="font-size:24px;margin-bottom:16px">${esc(b.q)}</h2>${q.o.map(o=>`<button class="op ${a&&o===0?'good':a&&o===q.a?'bad':''}" data-o="${o}" ${a?'disabled':''}>${esc(b.a[o])}</button>`).join('')}
    <div role="status">${a?`<p class="ex"><b>${q.a===0?'Correct.':'Not right.'}</b> ${esc(b.e)}</p>`:''}</div></div>
    <div class="row">${a?`<button class="pri" id="pn">${pr.at<n-1?'Next question':'See result'}</button>`:''}<button id="pe">${did.length?'Stop and see result':'Back'}</button></div></div>`;
    $$('.op').forEach(e=>e.onclick=()=>{if(q.a!=null)return;q.a=+e.dataset.o;const good=q.a===0;
      patch('i-'+id+'-pq',d=>{d.t='pq';d.at=Date.now();d.r={...(d.r||{})};const p=d.r[b.h]||[0,0,0];d.r[b.h]=[p[0]+1,p[1]+(good?1:0),good?1:0]});ask();$('#pn').focus({preventScroll:true});$('#pn').scrollIntoView({block:'nearest'})});
    if(a)$('#pn').onclick=()=>{pr.at++;ask();scrollTo(0,0)};
    $('#pe').onclick=()=>{if(!did.length){pr=null;drill(id)}else{pr.end=true;ask()}scrollTo(0,0)};
  }
  function done2(){
    const did=pr.q.filter(q=>q.a!=null),ok=did.filter(q=>q.a===0).length,sc=pct(ok,did.length),bad=did.filter(q=>q.a!==0),by={};
    for(const q of did){const d=by[q.b.d]=by[q.b.d]||[0,0];d[1]++;if(q.a===0)d[0]++}
    if(!pr.logged){pr.logged=true;event('prac','practice-'+id,sc)}
    app.innerHTML=`<div class="in band"><h1>${esc(s.name)} practice result</h1><div class="big" style="margin:20px 0">${sc}%</div><p>${ok} of ${plural(did.length,'question')} right. ${bad.length?'The ones you missed are saved for repeating.':'Nothing to repeat from this round.'}</p>
    <div style="max-width:760px;margin:26px 0">${Object.entries(by).sort((a,b)=>a[1][0]/a[1][1]-b[1][0]/b[1][1]).map(([d,[x,n]])=>`<div class="hb"><span>${esc(d)}</span>${bar(pct(x,n),d)}<span>${x} of ${n}</span></div>`).join('')}</div>
    <div class="row">${bad.length?'<button class="pri" id="rp">Repeat the missed ones</button>':''}<button id="nw" class="${bad.length?'':'pri'}">New round</button></div>
    ${bad.length?`<h2 style="margin-top:40px">Look at these again</h2>${bad.map(({b,a})=>`<div class="qz"><h3>${esc(b.q)}</h3><p>You answered: ${esc(b.a[a])}</p><p><b>Correct: ${esc(b.a[0])}</b></p><p class="ex">${esc(b.e)}</p>${b.go?`<p class="sm" style="margin-top:8px"><a href="#${b.go}">Read the lesson: ${esc(ITEM[b.go].title)}</a></p>`:''}</div>`).join('')}`:''}</div>`;
    if($('#rp'))$('#rp').onclick=()=>begin(id,shuffle(bad.map(q=>q.b)),'Missed questions');
    $('#nw').onclick=()=>{pr=null;drill(id);scrollTo(0,0)};
  }
}

/* ---------- interview and reference ---------- */
function interview(c){
  const x=C[c],key='i-'+c+'-iv',known=()=>S.docs[key]?.known||{};
  const head=()=>`${x.interview.filter((_,k)=>known()[k]).length} of ${x.interview.length} ready`;
  app.innerHTML=`<div class="in band"><h1>${esc(x.short)} interview questions</h1><p style="margin:16px 0">Say your answer out loud first, then open the card and compare. Tick it when you can explain it without notes.${FL[c]?` New to this? Start with the <a href="#${c}-flows">flow charts</a>.`:''}</p><p><b id="ivn">${head()}</b></p><div style="max-width:820px">${x.interview.map(([q,a],k)=>`<details class="ivc"><summary>${esc(q)}</summary><p>${esc(a)}</p><label for="iv${k}"><input type="checkbox" id="iv${k}" data-k="${k}" ${known()[k]?'checked':''}> I can explain this</label></details>`).join('')}</div><p style="margin-top:24px"><a href="#${c}">Back to the course</a></p></div>`;
  $$('[data-k]').forEach(b=>b.onchange=()=>{patch(key,d=>{d.t='iv';d.known={...(d.known||{})};d.known[b.dataset.k]=b.checked});$('#ivn').textContent=head()});
}
let mix=null;
function commands(c){
  const x=C[c],key='i-'+c+'-cm',known=()=>S.docs[key]?.known||{},all=x.commands.map((_,k)=>k);
  const list=mix?.c===c?mix.k:all,head=()=>`${all.filter(k=>known()[k]).length} of ${all.length} known`;
  app.innerHTML=`<div class="in band"><h1>${esc(x.short)} interview commands</h1><p style="margin:16px 0">Read the task and type or say the command from memory. Then open the card and compare. Tick it when you know it without help.</p><p><b id="cmn">${head()}</b></p>
  <div class="row"><button id="dr" class="pri">Drill 10 that I do not know</button>${mix?.c===c?'<button id="al">Show all</button>':''}</div>
  <div style="max-width:820px;margin-top:20px">${list.map(k=>{const[q,m,e]=x.commands[k];return`<details class="ivc"><summary>${esc(q)}</summary>${codeBox(m,'command')}<p>${esc(e)}</p><label for="cm${k}"><input type="checkbox" id="cm${k}" data-k="${k}" ${known()[k]?'checked':''}> I know this command</label></details>`}).join('')}</div>
  <div style="margin-top:28px"><b>Other courses:</b> ${ORDER.filter(o=>o!==c).map(o=>`<a href="#${o}-commands" style="display:inline-block;padding:8px 10px">${esc(C[o].short)}</a>`).join('')}</div><p style="margin-top:12px"><a href="#${c}">Back to the course</a></p></div>`;
  $$('[data-k]').forEach(b=>b.onchange=()=>{patch(key,d=>{d.t='iv';d.known={...(d.known||{})};d.known[b.dataset.k]=b.checked});$('#cmn').textContent=head()});
  $('#dr').onclick=()=>{const l=all.filter(k=>!known()[k]);mix={c,k:shuffle(l.length?l:all).slice(0,10)};commands(c)};
  if($('#al'))$('#al').onclick=()=>{mix=null;commands(c)};
}
function reference(c){
  const x=C[c];
  app.innerHTML=`<div class="in band"><h1>${esc(x.short)} ${x.path?'quick facts':'command reference'}</h1><p style="margin:16px 0">${inl(x.refnote)}</p><label for="rf" class="sm"><b>Filter</b></label><input id="rf" type="search" style="max-width:480px;display:block;margin:6px 0 20px" placeholder="Type a word or a command"><div id="rl"></div><p style="margin-top:24px"><a href="#${c}">Back to the course</a></p></div>`;
  const draw=()=>{const f=$('#rf').value.toLowerCase();$('#rl').innerHTML=x.reference.map(g=>{const r=g.rows.filter(y=>(y.join(' ')+' '+g.h).toLowerCase().includes(f));return r.length?`<h2 style="margin:26px 0 10px">${esc(g.h)}</h2>${r.map(([a,b])=>`<div class="rf"><code>${esc(a)}</code><span class="sm">${esc(b)}</span><button data-t="${esc(a)}">Copy</button></div>`).join('')}`:''}).join('')||'<p>No command matches. Try a shorter word.</p>'};
  $('#rf').oninput=draw;draw();
}

/* ---------- files ---------- */
async function give(filename,data){
  const tell=t=>{if($('#msg'))$('#msg').textContent=t};
  if(HOSTED){const u=URL.createObjectURL(new Blob([data])),l=document.createElement('a');l.href=u;l.download=filename;document.body.append(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(u),5000);tell('Saved to your downloads as '+filename);return}
  try{const d=await claude.use('downloads');if(!d)throw 0;await d.save({filename,data})}catch(e){try{await navigator.clipboard.writeText(data);tell('The download was not possible here, so the text was copied. Paste it into a file named '+filename)}catch(_){tell('The file could not be saved in this view.')}}
}
/* Merge a backup: finished items, best scores and longer times win, nothing is removed. */
function restore(b){
  if(b?.app!=='queue-and-log-academy'||!b.docs||typeof b.docs!=='object')throw 0;
  let n=0;const num=v=>{const x=Number(v);return Number.isFinite(x)?x:0},NUM=['done','at','secs','best','last','tries','score'];
  for(const[k,v]of Object.entries(b.docs)){
    if(!/^([idx]-[A-Za-z0-9-]{1,60}|settings)$/.test(k)||!v||typeof v!=='object'||Array.isArray(v))continue;
    const s=clone(v);for(const f of NUM)if(f in s)s[f]=num(s[f]);
    if(k==='settings')s.goal=Math.min(720,Math.max(10,num(s.goal)||60));
    if(k.startsWith('x-')&&!ORDER.includes(s.c))continue;
    if(canon(S.docs[k]||{})===canon(s))continue;
    patch(k,d=>{const o=clone(d);Object.assign(d,s,o);
      for(const f of ['secs','best','tries'])if(f in s||f in o)d[f]=Math.max(o[f]||0,s[f]||0);
      if(s.done||o.done)d.done=Math.min(...[s.done,o.done].filter(Boolean));
      if(s.at||o.at)d.at=Math.max(o.at||0,s.at||0);
      if(s.r||o.r){d.r={...s.r};for(const q in o.r||{})if(!d.r[q]||o.r[q][0]>=d.r[q][0])d.r[q]=o.r[q]}
      for(const g of ['steps','known'])if(s[g]||o[g]){d[g]={...s[g]};for(const q in o[g]||{})d[g][q]=d[g][q]||o[g][q]}
      if(s.note&&o.note&&!o.note.includes(s.note))d.note=o.note+'\n\n'+s.note;
      if(Array.isArray(s.ev)||o.ev){const m=new Map();for(const e of[...(s.ev||[]),...(o.ev||[])])if(e&&e.id)m.set([e.h,e.k,e.id].join(),e);d.ev=[...m.values()].sort((p,q)=>p.h<q.h?-1:1).slice(-80)}
    });n++;
  }
  return n;
}

/* ---------- exam day plan ----------
   Unfinished items are spread again over the days that are left, so the plan stays right after a missed day.
   The last four days before the exam are kept for mocks and revision. */
function schedule(c){
  const x=C[c],date=parseDay(settings()['target_'+c]||x.examdate),now=parseDay(dkey()),gap=d=>Math.round((d-now)/864e5),togo=gap(date);
  const all=x.path.flatMap((l,k)=>l.map(id=>({x:ITEM[id],s:k+1}))),today=d=>d&&dkey(new Date(d))===dkey();
  const todo=all.filter(({x})=>!done(x.id)||today(it(x.id).done)),n=Math.max(1,togo-4),tot=todo.reduce((a,y)=>a+y.x.mins,0),days=Array.from({length:n},()=>[]);
  let a=0;for(const y of todo){days[Math.min(n-1,Math.floor((a+y.x.mins/2)/tot*n))].push(y);a+=y.x.mins}
  return{date,togo,days,all,left:all.filter(({x})=>!done(x.id)).reduce((s,y)=>s+y.x.mins,0),n};
}
const wday=d=>d.toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short'});
const mins=l=>l.reduce((a,y)=>a+y.x.mins,0);
function dayPlan(c){
  const x=C[c];if(!x.path)return course(c);
  const v=schedule(c),key='i-'+c+'-ms',ms=()=>S.docs[key]?.known||{},fin=v.all.filter(y=>done(y.x.id)).length,per=Math.ceil(v.left/Math.max(1,v.n)/5)*5;
  const mdate=o=>{const d=addDays(v.date,o),t=parseDay(dkey());return d<t&&o<0?t:d};
  const day=(l,k)=>`<details class="ivc" ${k===0?'open':''}><summary>${k?wday(addDays(new Date(),k)):'Today, '+wday(new Date())}: ${l.length?`section ${[...new Set(l.map(y=>y.s))].join(' and ')}, ${hm(mins(l)*60)}`:'free, or read weak topics again'}</summary><ul class="its" style="padding-bottom:12px">${l.map(y=>row(y.x)).join('')}</ul></details>`;
  app.innerHTML=`<div class="in band"><h1>Plan for exam ${esc(x.exam.code)}</h1>
  <p style="margin:16px 0">${v.togo<0?'The exam date has passed. Choose a new one below.':`${v.togo?plural(v.togo,'day')+' to go':'The exam is today'}. ${v.left?`${hm(v.left*60)} of study left, about ${hm(per*60)} a day until ${wday(addDays(new Date(),v.n-1))}. ${per>300?'That is too much for one day, so choose a later date.':'Then mock exams and revision.'}`:'All study items are finished. Keep going with mock exams.'}`} The plan is worked out again each day, so a missed day is spread over the others.</p>
  <div style="max-width:640px">${bar(pct(fin,v.all.length),'Plan progress')}<p class="sm mut" style="margin:8px 0 18px">${fin} of ${v.all.length} finished, including lessons and labs from the IBM MQ course</p></div>
  <div class="set" style="max-width:260px"><label for="ed">Exam date<input id="ed" type="date" value="${dkey(v.date)}"></label></div>
  <h2 style="margin:40px 0 8px">Steps with a date</h2><div style="max-width:820px">${x.miles.map(([k,o,t,u])=>`<div class="step ${ms()[k]?'ok':''}"><input type="checkbox" id="ms-${k}" data-ms="${k}" ${ms()[k]?'checked':''} aria-label="${esc(t)}"><div><b>${o<-90?'Now':wday(mdate(o))}</b><br>${esc(t)}. <a href="${u}" ${u[0]==='#'?'':'target="_blank" rel="noopener"'}>Open</a></div></div>`).join('')}</div>
  <h2 style="margin:40px 0 8px">Study days</h2><div style="max-width:820px">${v.left||mins(v.days[0])?v.days.map(day).join(''):'<p class="mut">Nothing left to study.</p>'}</div>
  <p style="margin-top:24px"><a href="#${c}">Back to the course</a></p></div>`;
  $('#ed').onchange=e=>{const d=e.target.value;patch('settings',s=>{s.t='set';if(d)s['target_'+c]=d;else delete s['target_'+c]});dayPlan(c)};
  $$('[data-ms]').forEach(b=>b.onchange=()=>{patch(key,d=>{d.t='iv';d.known={...(d.known||{})};d.known[b.dataset.ms]=b.checked});b.closest('.step').classList.toggle('ok',b.checked)});
}
function examCard(){
  const c=ORDER.find(o=>C[o].path);if(!c)return'';const v=schedule(c);if(v.togo<0)return'';
  const l=v.days[0].filter(y=>!done(y.x.id));
  return`<section class="in" style="padding-bottom:40px"><h2>${v.togo?`${plural(v.togo,'day')} to exam ${esc(C[c].exam.code)}`:`Exam ${esc(C[c].exam.code)} is today`}</h2><p class="mut" style="margin:8px 0 6px">${v.togo>4&&l.length?`Today, ${hm(mins(l)*60)}`:'Today: the plan has your next step'}</p>${v.togo>4&&l.length?`<ul class="its" style="max-width:820px">${l.map(y=>row(y.x)).join('')}</ul>`:''}<div class="row" style="margin-top:16px"><a class="btn" href="#${c}-plan">Open the day plan</a><a class="btn" href="#${c}">Exam course</a></div></section>`;
}

/* ---------- progress ---------- */
function plan(c){
  if(C[c].path){const v=schedule(c);return v.togo<0?'The exam date has passed.':`${plural(v.togo,'day')} to the exam on ${fmtDay(v.date)}, ${hm(v.left*60)} of study left. <a href="#${c}-plan">Open the day plan</a>`}
  const s=settings(),p=prog(c),t=s['target_'+c];if(!p.left)return'Finished';
  if(!t){const d=Math.ceil(p.left/s.goal);return`At ${s.goal} minutes a day, all of it on this course, you finish around ${fmtDay(addDays(new Date(),d))}.`}
  const n=Math.round((parseDay(t)-parseDay(dkey()))/864e5)+1;if(n<1)return`The target date has passed, with ${hm(p.left*60)} left. Choose a new date.`;
  return`${plural(n,'day')} left, so plan ${Math.ceil(p.left/n)} minutes a day.`;
}
function weekly(c){
  if(C[c].path)return'';const t=settings()['target_'+c],left=items(c).filter(x=>!done(x.id));if(!t||!left.length)return'';
  const n=Math.round((parseDay(t)-parseDay(dkey()))/864e5)+1;if(n<1)return'';
  const w=Math.ceil(n/7),tot=left.reduce((a,x)=>a+x.mins,0),out=Array.from({length:w},()=>[]);let acc2=0;
  for(const x of left){const day=(acc2+x.mins/2)/tot*n;out[Math.min(w-1,Math.floor(day/7))].push(x);acc2+=x.mins}
  return`<details class="ivc"><summary>${esc(C[c].short)} plan by week</summary>${out.map((l,k)=>`<p><b>${fmtDay(addDays(new Date(),k*7))} to ${fmtDay(addDays(new Date(),Math.min(n-1,k*7+6)))}, ${hm(l.reduce((a,x)=>a+x.mins,0)*60)}</b><br>${l.map(x=>`<a href="#${x.id}">${esc(x.type==='quiz'?`Check ${ITEM[x.id].m.n}`:(x.type==='lab'?'Lab: ':'')+x.title)}</a>`).join(', ')||'Revision and mock exams'}</p>`).join('')}</details>`;
}
const verb={done:'Finished',quiz:'Module check',exam:'Mock exam',prac:'Practice'};
const name=id=>ITEM[id]?`${C[ITEM[id].c].short}: ${ITEM[id].type==='quiz'?ITEM[id].m.title:ITEM[id].title}`:SETS.find(s=>'practice-'+s.id===id)?.name||C[id.replace(/-exam$/,'')]?.short||id;
function progress(){
  const s=settings(),D=days(),total=D.reduce((a,d)=>a+(d.secs||0),0),now=new Date();
  const qs=Object.values(ITEM).filter(x=>x.type==='quiz'&&it(x.id).best!=null),avg=qs.length?Math.round(qs.reduce((a,x)=>a+it(x.id).best,0)/qs.length):null;
  const start=addDays(now,-((now.getDay()+6)%7)-77),cells=Array.from({length:84},(_,i)=>{const d=addDays(start,i),k=dkey(d),m=secsOn(k)/60,f=k>dkey(now);return`<i class="${f?'f':m>=s.goal?'c':m>=s.goal/2?'b':active(k)?'a':''}" title="${fmtDay(d)}: ${Math.round(m)} min"></i>`}).join('');
  const last=Array.from({length:7},(_,i)=>addDays(now,i-6)),mx=Math.max(s.goal*60,...last.map(d=>secsOn(dkey(d))));
  const log=D.slice(-14).reverse().flatMap(d=>[...(d.ev||[])].reverse().map(e=>({...e,d:d.k}))).slice(0,25);
  const weak=qs.filter(x=>it(x.id).best<85).sort((a,b)=>it(a.id).best-it(b.id).best).slice(0,5),notes=Object.values(ITEM).filter(x=>it(x.id).note?.trim()||it(x.id).mark),ex=exams();
  app.innerHTML=`<div class="in band"><h1>My progress</h1><div class="stats" style="margin-top:24px"><div><b>${hm(total)}</b><span>study time</span></div><div><b>${plural(streak(),'day')}</b><span>streak</span></div><div><b>${avg==null?'None yet':avg+'%'}</b><span>average best check</span></div><div><b>${ex.length?Math.max(...ex.map(e=>e.score))+'%':'None yet'}</b><span>best mock exam</span></div></div>
  <div class="cols" style="margin-top:40px"><section><h2>Last 7 days</h2><div style="margin-top:12px">${last.map(d=>`<div class="hb"><span>${d.toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short'})}</span><div class="bar"><i style="width:${secsOn(dkey(d))/mx*100}%"></i></div><span>${Math.round(secsOn(dkey(d))/60)} min</span></div>`).join('')}</div></section>
  <section><h2>Last 12 weeks</h2><p class="sm mut" style="margin:10px 0">Each square is a day. Red means the daily goal was met.</p><div class="map" role="img" aria-label="Study days in the last 12 weeks: ${D.filter(d=>active(d.k)&&d.k>=dkey(start)).length}">${cells}</div></section></div>
  <h2 style="margin:48px 0 14px">Goal and target dates</h2><div class="set"><label for="goal">Minutes a day<input id="goal" type="number" min="10" max="720" step="5" value="${esc(s.goal)}"></label>${ORDER.map(c=>`<label for="target_${c}">${C[c].path?'Take the':'Finish'} ${esc(C[c].short)} ${C[c].path?'on':'by'}<input id="target_${c}" type="date" value="${esc(s['target_'+c]||C[c].examdate||'')}"></label>`).join('')}</div>
  <div style="margin-top:16px">${ORDER.map(c=>`<p style="margin-bottom:.4em"><b>${esc(C[c].short)}:</b> ${plan(c)}</p>`).join('')}${ORDER.map(weekly).join('')}</div>
  <h2 style="margin:48px 0 8px">Progress by course</h2><div style="max-width:820px">${ORDER.map(c=>{const p=prog(c);return`<details class="ivc" ${p.n?'open':''}><summary>${esc(C[c].short)}: ${p.n} of ${p.all} finished, ${pct(p.n,p.all)}%</summary><div style="padding:0 0 14px">${C[c].modules.map(m=>{const n=m.items.filter(x=>done(x.id)).length;return`<div class="hb"><a href="#${(m.items.find(x=>!done(x.id))||m.items[0]).id}">${esc(m.title)}</a>${bar(pct(n,m.items.length),m.title)}<span>${n} of ${m.items.length}</span></div>`}).join('')}</div></details>`}).join('')}</div>
  <div class="cols" style="margin-top:48px"><section><h2>Activity log</h2>${log.length?log.map((e,i)=>`${!i||log[i-1].d!==e.d?`<p style="margin:14px 0 2px"><b>${fmtDay(parseDay(e.d))}</b></p>`:''}<div class="row" style="flex-wrap:nowrap;padding:5px 0;font-size:15px"><span class="mut">${esc(e.h)}</span><span>${verb[e.k]||''} <a href="#${esc(e.id)}">${esc(name(e.id))}</a>${e.x!=null?`, ${esc(e.x)}%`:''}</span></div>`).join(''):'<p class="mut" style="margin-top:12px">Nothing yet. Finish a lesson and it will appear here with the time.</p>'}</section>
  <section><h2>Read again</h2>${weak.length?weak.map(x=>`<div class="hb"><a href="#${x.id}">${esc(x.m.title)}</a>${bar(it(x.id).best,x.m.title)}<span>${it(x.id).best}%</span></div>`).join(''):`<p class="mut" style="margin-top:12px">${qs.length?'All your checks are at 85% or more.':'Modules with a check below 85% will be listed here.'}</p>`}
  <h2 style="margin-top:36px">Notes and bookmarks</h2>${notes.length?notes.map(x=>`<p style="margin:14px 0 0"><a href="#${x.id}">${esc(name(x.id))}</a>${it(x.id).mark?', bookmarked':''}${it(x.id).note?.trim()?`<br><span class="sm" style="white-space:pre-wrap">${esc(it(x.id).note.slice(0,280))}</span>`:''}</p>`).join(''):'<p class="mut" style="margin-top:12px">Notes that you write under a lesson are collected here.</p>'}</section></div>
  <h2 style="margin:48px 0 14px">Your data</h2><p class="mut">${HOSTED?'Your progress is stored only in this browser and is not sent anywhere. Clearing the browser data deletes it, so save a backup now and then. To continue on another device, save a backup here and load it there.':'Only you can see your progress. Someone you share this site with gets a separate, empty record.'}</p><div class="row"><button id="bak">Save backup</button><button id="res">Load backup</button><input type="file" id="resf" accept=".json,application/json" hidden><button id="csv">Download as CSV</button><span id="rs"><button id="reset">Reset all progress</button></span></div><p id="msg" role="status" class="sm" style="margin-top:10px"></p></div>`;
  $('#goal').onchange=e=>{const v=Math.min(720,Math.max(10,+e.target.value||60));patch('settings',d=>{d.t='set';d.goal=v});progress()};
  ORDER.forEach(c=>$('#target_'+c).onchange=e=>{const v=e.target.value;patch('settings',d=>{d.t='set';if(v)d['target_'+c]=v;else delete d['target_'+c]});progress()});
  $('#csv').onclick=async()=>{const q=v=>{let t=String(v??'');if(/^[=+\-@]/.test(t))t="'"+t;return'"'+t.replace(/"/g,'""')+'"'};
    const csv=[['Course','Module','Item','Type','Finished on','Minutes spent','Best score','Notes'],...Object.values(ITEM).map(x=>{const v=it(x.id);return[C[x.c].short,x.m.title,x.title,x.type,v.done?dkey(new Date(v.done)):'',Math.round((v.secs||0)/60),v.best??'',v.note||'']})].map(r=>r.map(q).join(',')).join('\r\n');
    give('study-progress.csv',csv)};
  $('#bak').onclick=()=>give('academy-backup-'+dkey()+'.json',JSON.stringify({app:'queue-and-log-academy',saved:Date.now(),docs:S.docs}));
  $('#res').onclick=()=>$('#resf').click();
  $('#resf').onchange=async e=>{const f=e.target.files[0];if(!f)return;let n;try{n=restore(JSON.parse(await f.text()))}catch(_){$('#msg').textContent='This file is not a backup of this site. Nothing was changed.';return}progress();$('#msg').textContent=`Backup loaded, ${plural(n,'record')} added or updated.`};
  $('#reset').onclick=()=>{$('#rs').innerHTML='<span>Delete all progress, notes and scores? This cannot be undone. </span><button class="pri" id="ry">Delete everything</button> <button id="rn">Keep it</button>';$('#rn').onclick=progress;$('#ry').onclick=()=>{if(!S.ready){$('#msg').textContent='Your progress is still loading. Try again in a moment.';return}const k=Object.keys(S.docs);acc=0;run=null;pr=null;keepRun();for(const id of k){delete S.docs[id];save(id,0)}progress()}};
}

/* ---------- search ---------- */
let term='';
function find(){
  app.innerHTML=`<div class="in band"><h1>Search the courses</h1><label for="fq" class="sm" style="display:block;margin:20px 0 6px"><b>Word, command or error code</b></label><input id="fq" type="search" style="max-width:560px" placeholder="For example 2035, lag or CrashLoopBackOff" value="${esc(term)}"><div id="fr" style="max-width:820px;margin-top:20px"></div></div>`;
  const go=()=>{term=$('#fq').value;const w=term.trim().toLowerCase();if(w.length<2){$('#fr').innerHTML='<p class="mut">Type at least two characters.</p>';return}
    const hit=[];for(const x of Object.values(ITEM)){const t=x.title.toLowerCase().includes(w)&&x.type!=='quiz',k=x.md.toLowerCase().indexOf(w);if(t||k>=0)hit.push([t?0:1,x,k])}
    hit.sort((a,b)=>a[0]-b[0]);const cm=ORDER.flatMap(c=>C[c].commands.filter(y=>y.join(' ').toLowerCase().includes(w)).map(y=>[c,y])).slice(0,12);
    $('#fr').innerHTML=(cm.length?`<h2 style="margin-bottom:8px">Commands</h2>${cm.map(([c,[q,m]])=>`<div style="border-top:1px solid var(--line);padding:10px 0"><a href="#${c}-commands">${esc(q)}</a> <span class="sm mut">${esc(C[c].short)}</span><pre style="margin:4px 0 0"><code>${esc(m)}</code></pre></div>`).join('')}<h2 style="margin:28px 0 8px">Lessons and labs</h2>`:'')+(hit.length?`<p class="mut">${plural(hit.length,'result')}</p>`+hit.slice(0,40).map(([,x,k])=>`<div style="border-top:1px solid var(--line);padding:12px 0"><a href="#${x.id}"><b>${esc(x.title)}</b></a> <span class="sm mut">${esc(C[x.c].short)}, module ${x.m.n}</span>${k>=0?`<div class="sm" style="overflow-wrap:anywhere">${esc((k>50?'… ':'')+x.md.slice(Math.max(0,k-50),k+130).replace(/[`*#|]/g,' ').replace(/\s+/g,' '))} …</div>`:''}</div>`).join(''):cm.length?'<p class="mut">No lesson matches.</p>':'<p>Nothing found. Try a shorter word or the error number alone.</p>')};
  $('#fq').oninput=go;go();
}

/* ---------- routing ---------- */
function render(){
  clearInterval(tick);const h=route,m=h.match(SUB);
  if(ITEM[h])player(h);else if(m)({exam,interview,commands,reference,plan:dayPlan})[m[2]](m[1]);else if(C[h])course(h);else if(h==='flows'||FL[h.replace(/-flows$/,'')])flows(h.split('-')[0]);else if(flowOf(h))flow(...flowOf(h));else if(h==='practice')practice();else if(SETS.some(s=>'practice-'+s.id===h))drill(h.slice(9));else if(h==='progress')progress();else if(h==='find')find();else if(h==='courses')courses();else home();
  const sec=ITEM[h]||m||C[h]?'courses':h.startsWith('practice')?'practice':/^flows$|-flows?(-|$)/.test(h)?'flows':h;$$('nav.top a').forEach(a=>a.getAttribute('href')==='#'+sec?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
}
function refresh(){if(!ORDER.every(c=>C[c]))return;if(document.activeElement?.matches('input,textarea,select'))return;if(/-flow-/.test(route)||run&&run.id===route||pr&&'practice-'+pr.id===route)return;const y=scrollY,open=$$('details').map(d=>d.open);render();$$('details').forEach((d,i)=>{d.open=!!open[i]});scrollTo(0,y)}
addEventListener('hashchange',()=>{bank();if(pr&&pr.logged)pr=null;route=location.hash.slice(1)||'home';render();scrollTo(0,0)});
document.addEventListener('click',async e=>{const b=e.target.closest('[data-copy],[data-t]');if(!b)return;const t=b.dataset.t??$('pre',b.parentNode).textContent;try{await navigator.clipboard.writeText(t);b.textContent='Copied'}catch(_){b.textContent='Select and copy'}setTimeout(()=>{b.textContent='Copy'},1600)});

async function start(hot){
  try{run=hot?.run||JSON.parse(sessionStorage.getItem('qla-run')||'null')}catch(e){}
  try{
    const fj=await fetch('flows.json');if(!fj.ok)throw new Error(fj.status);Object.assign(FL,await fj.json());
    const bk=await fetch('bank.json');if(!bk.ok)throw new Error(bk.status);for(const b of await bk.json())(BANK[b.s]=BANK[b.s]||[]).push(b);
    const f=await Promise.all(ORDER.map(async c=>{const r=await fetch(c+'.json');if(!r.ok)throw new Error(r.status);return[c,await r.json()]}));
    for(const[c,rows]of f){C[c]={...rows[0],modules:rows.filter(r=>r.kind==='module'),interview:rows.find(r=>r.kind==='interview').cards,commands:rows.find(r=>r.kind==='commands').cards,reference:rows.find(r=>r.kind==='reference').groups};for(const m of C[c].modules)for(const x of m.items)ITEM[x.id]=Object.assign(x,{c,m})}
  }catch(e){app.innerHTML='<div class="in band"><h1>The courses did not load</h1><p style="margin-top:16px">Check your connection, then open the site again.</p></div>';return}
  $('#flinks').innerHTML=ORDER.map(c=>`<div><h3>${esc(C[c].short)} official sources</h3>${C[c].links.map(([t,u])=>`<a href="${u}">${esc(t)}</a><br>`).join('')}</div>`).join('');
  route=location.hash.slice(1)||'home';render();connect();
}
const hot=window.claude?.hot;
hot?.snapshot?.(()=>({run}));
hot?.ready?hot.ready(start):start(hot?.data);
}
