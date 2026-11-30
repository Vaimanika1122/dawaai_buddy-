/* CareCall – session tabs: Patient Dashboard · Guardian Dashboard · Senior Voice · Split Demo
   Loaded after mint.js. Reuses the shared state `S` so all sessions stay in sync.
   The existing patient UI (app.js / extras.js / mint.js / style.css / mint.css) is untouched. */
(function(){
const VIEWS=[['patient','Patient Dashboard'],['guardian','Guardian Dashboard'],['voice','Senior Voice'],['split','Split Demo']];
const SUB=[['dash','🏠','Dashboard'],['meds','💊','Medicines'],['calls','📞','AI Calls'],['alerts','🚨','Alerts'],['refill','📦','Refill'],['ana','📈','Analytics'],['fam','👪','Family'],['safe','🛡','Safety'],['set','⚙️','Settings']];
const STACK={meds:['schedule','tracker'],calls:['calls'],alerts:['alerts','health'],refill:['refill','verify'],ana:['analytics','report'],fam:['family'],safe:['safety'],set:['settings']};
const ST=['Pending','Responded','Assigned','Completed'];
const LC={Hindi:'hi-IN',Kannada:'kn-IN',Telugu:'te-IN',Hinglish:'hi-IN',English:'en-IN'};
const PROMPT={Hindi:'अम्मा, दवाई ले ली?',Kannada:'ಅಮ್ಮ, ಔಷಧಿ ತೆಗೆದುಕೊಂಡಿರಾ?',Telugu:'అమ్మా, మందు వేసుకున్నారా?',Hinglish:'Amma, dawai le li?',English:'Amma, did you take your medicine?'};
const SS={sub:'dash',tf:'Pending',n:1040,tasks:[
 {key:'s1',src:'📝 Report',what:'Daily report sent to family',to:'Anita Rao',due:'Yesterday',st:'Completed'},
 {key:'s2',src:'👩‍⚕️ Doctor',what:'BP follow-up call with Dr. Meena K.',to:'Dr. Meena K.',due:'Thu, 3 Dec',st:'Assigned'},
 {key:'s3',src:'🔔 Reminder',what:'Confirm Amma’s evening dose',to:'Suresh Rao',due:'Today, 9:00 PM',st:'Responded'}]};
SS.tasks.forEach(t=>t.no=SS.n++);

const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const dl=m=>Math.floor(m.stock/m.pd);
const prim=()=>S.fam.find(f=>f.pc)||S.fam[0];
const phys=()=>S.fam.find(f=>/Physician/i.test(f.r))||S.fam[S.fam.length-1];
const addT=t=>{t.no=SS.n++;SS.tasks.push(t)};

/* ---------- derive guardian tasks from the shared state ---------- */
function sync(){
 const has=k=>SS.tasks.find(t=>t.key==k);
 S.alerts.forEach(a=>{const k='a'+a.id,t=has(k);
  if(!t)addT({key:k,src:a.sv=='crit'?'🚨 Alert':'⚠️ Alert',what:a.m.replace(/^🚨\s*/,''),to:prim().n,due:a.sv=='crit'?'Immediate':'Today',st:a.ack?'Completed':'Pending'});
  else if(a.ack&&t.st!='Completed')t.st='Completed'});
 S.meds.forEach(m=>{
  const mk='m'+m.id,rk='r'+m.id,mt=has(mk),rt=has(rk);
  if(m.st=='missed'&&!mt)addT({key:mk,src:'💊 Missed dose',what:m.n+' missed at '+fmt(m.t)+' – call Amma',to:prim().n,due:'Today',st:'Pending'});
  if(mt&&m.st!='missed'&&mt.st!='Completed')mt.st='Completed';
  if(dl(m)<=7&&!rt)addT({key:rk,src:'📦 Refill',what:m.n+' – '+dl(m)+' days left',to:'Suresh Rao',due:'Within 2 days',st:'Pending'});
  if(rt&&dl(m)>7&&rt.st!='Completed')rt.st='Completed'});
}

/* ---------- small building blocks ---------- */
function gauge(p){const L=Math.PI*62;return`<svg viewBox="0 0 170 100" role="img" aria-label="${p}% adherence"><defs><linearGradient id="gg" x1="0" x2="1"><stop offset="0" stop-color="#7BE0AE"/><stop offset="1" stop-color="#12A06B"/></linearGradient></defs><path d="M23 88A62 62 0 0 1 147 88" fill="none" stroke="var(--line)" stroke-width="13" stroke-linecap="round"/><path d="M23 88A62 62 0 0 1 147 88" fill="none" stroke="url(#gg)" stroke-width="13" stroke-linecap="round" stroke-dasharray="${L*p/100} ${L}"/><text x="85" y="86" text-anchor="middle" font-size="30" font-weight="800" fill="currentColor">${p}%</text></svg>`}
function nextMed(){const now=new Date(),cur=now.getHours()*60+now.getMinutes(),
 p=S.meds.filter(m=>m.st=='pending').map(m=>({m,dm:+m.t.slice(0,2)*60+ +m.t.slice(3,5)-cur})).sort((a,b)=>a.dm-b.dm);
 const f=p.find(x=>x.dm>=0)||p[0];return f?{...f.m,dm:f.dm}:null}
const left=d=>d<=0?'Due now':Math.floor(d/60)+'h '+(d%60)+'m';
function dosesCard(){const wt=7*S.meds.length,wk=Math.round(S.adh.reduce((a,b)=>a+b,0)/100*S.meds.length);
 return`<div class="card g-doses"><div class="ic">💊</div><b>${wk}/${wt}</b><small>${pct(wk,wt)}%</small><small style="font-weight:600">Doses this week</small></div>`}
function gaugeCard(){return`<div class="card g-gauge"><h3>Medication Adherence</h3><p>Today’s medicine compliance rate.</p>${gauge(ad())}</div>`}
function stockCard(){const ls=S.meds.reduce((a,b)=>a.stock/a.pd<b.stock/b.pd?a:b),d=dl(ls);
 return`<div class="card stock g-stock"><h3>📦 Medicine Stock <button class="vw" onclick="CC.sub('refill')">Details</button></h3><div class="split"><div><span class="big">${d}</span> <b>Days Left</b><br><small>for ${esc(ls.n)}</small></div><img src="img/pills.png" alt=""></div><div style="margin-top:10px">${d<=7?`<button class="rs" onclick="CC.order(${ls.id})">Refill Soon</button>`:pill('ok','Stock healthy')}</div></div>`}
function alertCard(){const o=S.alerts.filter(a=>!a.ack),c=o.filter(a=>a.sv=='crit'),f=c[0];
 return`<div class="card g-alert ${f?'':'good'}"><h3>${f?'⚠️':'✅'} Health Alerts</h3><div class="split"><div style="display:flex;align-items:center">${f?`<span class="num">${c.length}</span>`:''}<div><b style="color:${f?'var(--red)':'var(--pri)'}">${f?'Urgent Alert':'No urgent alerts'}</b><br><small>${f?esc(f.m.replace(/^🚨\s*/,'')):'Everything looks fine'}</small></div></div><button class="vd" onclick="CC.sub('alerts')">${f?'View Details →':'View alerts →'}</button></div></div>`}

/* ---------- Guardian: dashboard (layout follows the reference design) ---------- */
function tasksCard(){sync();
 const c=s=>SS.tasks.filter(t=>t.st==s).length,rows=SS.tasks.filter(t=>t.st==SS.tf);
 return`<div class="card"><div class="g-tt"><h3>📋 Care Tasks</h3><span class="g-cnt">${SS.tasks.length}</span><div class="g-tabs">${ST.map(s=>`<button class="${SS.tf==s?'on':''}" onclick="CC.tf('${s}')">${s} ${c(s)}</button>`).join('')}</div></div>
 <table class="g-table"><tr><th>Task ID</th><th>Assigned to</th><th>Source</th><th>Action needed</th><th>Due</th><th style="text-align:right">Status</th></tr>
 ${rows.map(t=>`<tr class="rw"><td>#T-${t.no}</td><td>${esc(t.to)}</td><td>${t.src}</td><td>${esc(t.what)}</td><td>${esc(t.due)}</td><td><button class="st ${t.st}" onclick="CC.adv('${t.key}')" title="Click to move to the next status">${t.st}</button></td></tr><tr class="sp"><td colspan="6"></td></tr>`).join('')||`<tr><td colspan="6" class="g-empty">Nothing ${SS.tf.toLowerCase()} 🎉</td></tr>`}</table></div>`}
function circleCard(){const ok=S.calls.filter(c=>c.ok).length,np=S.fam.filter(f=>f.pc).length;
 return`<div class="card g-circle"><h3>👪 Care Circle <button class="vw" onclick="CC.sub('fam')">Manage</button></h3>
 ${S.fam.map(f=>`<div class="row"><div style="display:flex;gap:12px;align-items:center"><span class="g-ci">${esc(f.n[0])}</span><div><b>${esc(f.n)}</b> ${f.pc?pill('ok','Primary'):''}<br><small>${esc(f.r)} · ${esc(f.n1)}</small></div></div><a class="btn g s" href="tel:${f.p.replace(/\s/g,'')}" style="text-decoration:none">📞 Call</a></div>`).join('')}
 <div class="g-foot"><div><small>Alerts sent (7d)</small><b>${14+Math.max(0,S.alerts.length-3)}</b></div><div><small>Calls answered</small><b>${pct(ok,S.calls.length)}%</b></div><div class="lg"><i style="background:#7C5CE6"></i>${np} Primary<br><i style="background:#F2A93B"></i>${S.fam.length-np} Others</div></div></div>`}
function gdash(){
 const lc=S.calls[0],nm=nextMed(),a=ad(),ph=phys(),live=document.body.dataset.v&&document.body.dataset.v!='Waiting',
 s30=typeof m30!='undefined'?m30:S.adh,avg=Math.round(s30.reduce((x,y)=>x+y,0)/s30.length);
 return`<div class="g-grid"><div class="g-col">
 <div class="card"><div class="g-pid"><div><small>Patient ID</small><b>#LA-68041</b></div><span class="g-status vst ${live?'live':''}">${live?'Call · '+document.body.dataset.v:'Connected'}</span></div>
  <div class="g-meta"><span>${cnt('taken')}/${tot()} doses</span><span>${nm?'Next in '+left(nm.dm):'All done'}</span><span>${nm?fmt(nm.t):'✔'}</span></div>
  <div class="g-prog"><i style="width:${a}%"></i><em style="left:${a}%"></em></div>
  <div class="g-route"><div><span></span>Last call: ${esc(lc.t)} · ${esc(lc.lang)}</div><div><span></span>${nm?'Next reminder: '+esc(nm.n)+' · '+fmt(nm.t):'No more reminders today'}</div></div></div>
 <div class="card"><h3>Total Performance <small>last 30 days</small></h3><div class="g-perf"><div class="g-bars">${s30.map((v,i)=>`<i class="${i==s30.length-1?'hi':''}" style="height:${Math.max(14,Math.min(100,(v-60)*2.5))}%" title="${v}%"></i>`).join('')}</div><div class="g-pct">${avg}%</div></div></div>
 <div class="card g-contact"><span class="ci">${esc(ph.n.replace(/^Dr\.\s*/,'')[0])}</span><div><b>${esc(ph.n)}</b><br><small>Physician</small></div><div class="acts"><a href="tel:${ph.p.replace(/\s/g,'')}" aria-label="Call">📞</a><button onclick="toast('Message sent to ${esc(ph.n)}')" aria-label="Message">✉️</button></div></div>
 </div>
 <div class="g-hero" onmousemove="const r=this.getBoundingClientRect();this.style.setProperty('--mx',(event.clientX-r.left)/r.width-.5);this.style.setProperty('--my',(event.clientY-r.top)/r.height-.5)"><div class="glow"></div><img class="himg" src="img/hero-guardian.png" alt="Lakshmi Amma with her caregiver"></div>
 <div class="g-col"><div class="g-duo">${dosesCard()}${gaugeCard()}</div>${stockCard()}${alertCard()}</div></div>
 <div class="g-bottom">${circleCard()}${tasksCard()}</div>`}

/* ---------- Guardian: shell with sub-navigation ---------- */
function guardian(){
 const n=S.alerts.filter(a=>!a.ack).length;
 const body=SS.sub=='dash'?gdash():SS.sub in STACK?STACK[SS.sub].map(k=>`<h2 class="g-sec">${T[k]}</h2>${R[k]()}`).join(''):'';
 return`<div class="g-top"><div class="g-brand"><img src="img/logo.png" alt="">Dawaai-Buddy</div>
 <nav class="g-nav" aria-label="Guardian sections">${SUB.map(s=>`<button class="${SS.sub==s[0]?'on':''}" onclick="CC.sub('${s[0]}')"><span>${s[1]}</span>${s[2]}</button>`).join('')}</nav>
 <div class="g-user"><button class="bell" onclick="CC.sub('alerts')" aria-label="Alerts">🔔<em style="${n?'':'display:none'}">${n}</em></button><div class="usr"><img class="avt" src="img/user.jpg" alt=""><div><b>Vaimanika S Rao</b><small>Guardian</small></div></div></div></div>${body}`}

/* ---------- Senior voice ---------- */
function seniorBody(compact){
 const nm=nextMed(),L=S.set.lang,lc=S.calls[0];
 return`<div class="sv"><div class="hi"><img src="img/lakshmi.jpg" alt=""><h2>Namaste, Lakshmi Amma 🙏</h2></div>
 <div class="ask">${PROMPT[L]}</div><div class="nx">${nm?`Next medicine: <b>${esc(nm.n)} ${esc(nm.d)}</b> at ${fmt(nm.t)}`:'All of today’s medicines are done 🎉'}</div>
 <button class="mic" onclick="CC.talk()" aria-label="Tap to talk">🎙</button><div class="vstate vtxt">Tap to talk</div>
 <div class="svq"><button class="y" onclick="CC.say('Haan, dawai le li')">✅ Haan, le li</button><button class="n" onclick="CC.say('Nahi, abhi nahi li')">❌ Nahi, abhi nahi</button><button class="s" onclick="CC.say('Mujhe chakkar aa raha hai')">⚠️ Chakkar aa raha hai</button></div>
 ${compact?'':`<div class="lg">${['Hindi','Kannada','Telugu','Hinglish','English'].map(l=>`<button class="${L==l?'on':''}" onclick="CC.lang('${l}')">${l}</button>`).join('')}</div>`}
 <div class="card"><h3>What I heard</h3><div class="bub">“${esc(lc.tx)}” <small>· ${esc(lc.lang)} · ${esc(lc.it)}</small></div></div>
 <div class="card"><h3>Today’s medicines</h3>${S.meds.map(m=>`<div class="md"><span class="tk">${m.st=='taken'?'✅':m.st=='missed'?'❌':'⏰'}</span><b>${esc(m.n)} <small>${esc(m.d)}</small></b><span>${fmt(m.t)}</span></div>`).join('')}</div>
 <a class="emg" href="tel:108">🚑 Emergency – Call 108</a></div>`}
const voiceView=()=>seniorBody(false);

/* ---------- Split demo: senior phone ⇄ guardian live view ---------- */
function split(){
 const feed=[...S.alerts.slice(0,3).map(a=>`<div class="ro"><span>${a.sv=='crit'?'🚨':'⚠️'} ${esc(a.m.replace(/^🚨\s*/,''))}</span><small>${esc(a.w)}</small></div>`),
  ...S.calls.slice(0,4).map(c=>`<div class="ro"><span>📞 ${esc(c.it)} · ${esc(c.lang)}</span><small>${esc(c.t)}</small></div>`)].join('');
 return`<div class="sp"><div><div class="lbl">Senior’s phone</div><div class="phone"><div class="scr"><div class="notch"></div>${seniorBody(true)}</div></div></div>
 <div><div class="lbl">Guardian live view</div>
 <div class="acts"><button class="btn" onclick="simCall()">📞 Start Voice Call</button><button class="btn r" onclick="noAnswer()">📵 No answer</button><button class="btn g" onclick="CC.say('मुझे सीने में दर्द है')">🚨 Chest-pain scenario</button></div>
 <div class="g-duo" style="margin-bottom:16px">${dosesCard()}${gaugeCard()}</div>
 <div style="margin-bottom:16px">${alertCard()}</div><div style="margin-bottom:16px">${stockCard()}</div>
 <div class="card feed"><h3>🔔 Live notifications</h3>${feed}</div></div></div>`}

/* ---------- voice processing shared by senior screens ---------- */
function reply(t){
 t=String(t).replace(/[<>]/g,'');
 let it=detect(t),c=+(.6+Math.random()*.38).toFixed(2);if(it=='UNCLEAR')c=.4;S.fails=0;
 if(c<S.eng.th)toast('🤔 Low confidence ('+Math.round(c*100)+'%) – asking again');
 S.calls.unshift({t:'Just now',tx:t,lang:lang(t),it,c,dur:'0:'+(20+Math.floor(Math.random()*30)),ok:1});
 if(it=='TAKEN'){const m=S.meds.find(x=>x.st=='pending');m?confirmDose(m.id):toast('⚠ All doses already confirmed – duplicate blocked')}
 if(it=='SYMPTOM'){S.alerts.unshift({id:Date.now(),sv:'crit',m:'🚨 Urgent symptom reported: “'+t+'”',w:'Just now',ack:0});toast('🚨 Emergency escalation – family notified')}
 if(it=='NOT TAKEN')toast('Family notified: dose not taken');
 voice('Waiting');render()}
const busy=()=>document.body.dataset.v&&document.body.dataset.v!='Waiting';
function speak(t,L){try{const u=new SpeechSynthesisUtterance(t);u.lang=LC[L];u.rate=+S.set.speed;u.volume=S.set.vol/100;speechSynthesis.cancel();speechSynthesis.speak(u)}catch(e){}}
function talk(){
 if(busy())return;
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!SR)return simCall();
 const L=S.set.lang;voice('Speaking');speak(PROMPT[L],L);
 setTimeout(()=>{let got=0;const r=new SR();r.lang=LC[L];r.interimResults=false;r.maxAlternatives=1;voice('Listening');
  r.onresult=e=>{got=1;voice('Processing');const t=e.results[0][0].transcript;setTimeout(()=>reply(t),600)};
  r.onerror=e=>{got=1;voice('Waiting');if(e.error=='no-speech'||e.error=='aborted')noAnswer();else{toast('Mic not available – using a simulated reply');simCall()}};
  r.onend=()=>{if(!got){voice('Waiting');noAnswer()}};
  try{r.start()}catch(_){voice('Waiting');simCall()}},2600)}
function say(t){if(busy())return;voice('Processing');setTimeout(()=>reply(t),500)}

/* ---------- public handlers used by inline onclick ---------- */
window.CC={
 view:v=>{if(location.hash=='#'+v){S.view=v;render()}else location.hash=v;scrollTo(0,0)},
 sub:k=>{SS.sub=k;if(S.view!='guardian'){CC.view('guardian')}else{render();scrollTo(0,0)}},
 tf:s=>{SS.tf=s;render()},
 adv:key=>{const t=SS.tasks.find(x=>x.key==key);if(!t)return;
  const nx=ST[Math.min(ST.indexOf(t.st)+1,ST.length-1)];if(nx==t.st)return toast('Task already completed');t.st=nx;
  if(nx=='Responded')toast(t.to+' notified');
  if(nx=='Assigned')toast('Assigned to '+t.to);
  if(nx=='Completed'){toast('Task completed');
   if(key[0]=='a'){const a=S.alerts.find(x=>'a'+x.id==key);if(a)a.ack=1}
   if(key[0]=='r'){const m=S.meds.find(x=>'r'+x.id==key);if(m){m.stock+=30;toast('Refill delivered – '+m.n+' restocked')}}}
  render()},
 order:id=>{sync();const t=SS.tasks.find(x=>x.key=='r'+id);if(!t)return;
  if(t.st=='Pending'||t.st=='Responded'){t.st='Assigned';toast('📦 Refill order placed – assigned to '+t.to)}else toast('Refill already ordered');render()},
 talk,say,lang:l=>{S.set.lang=l;toast('Language: '+l);render()}
};

/* ---------- wiring ---------- */
function fromHash(){const h=location.hash.slice(1);if(VIEWS.some(v=>v[0]==h))S.view=h;else if(!S.view)S.view='patient'}
function updV(){const e=document.querySelector('#voice span');if(!e)return;const s=e.textContent;document.body.dataset.v=s;
 document.querySelectorAll('.vtxt').forEach(x=>x.textContent=s=='Waiting'?'Tap to talk':s=='Speaking'?'🔊 Speaking…':s=='Listening'?'👂 Listening…':'⏳ Understanding…');
 document.querySelectorAll('.vst').forEach(x=>{x.textContent=s=='Waiting'?'Connected':'Call · '+s;x.classList.toggle('live',s!='Waiting')})}
function paint(){
 const main=document.querySelector('main');if(!main)return;
 let s=document.getElementById('sess');if(!s){s=document.createElement('div');s.id='sess';main.prepend(s)}
 s.innerHTML=VIEWS.map(v=>`<button class="${S.view==v[0]?'on':''}" onclick="CC.view('${v[0]}')">${v[1]}</button>`).join('')+'<span class="proto">Prototype · shared session</span>';
 let g=document.getElementById('gv');if(!g){g=document.createElement('section');g.id='gv';main.append(g)}
 const y=scrollY;
 g.innerHTML=S.view=='guardian'?guardian():S.view=='voice'?voiceView():S.view=='split'?split():'';
 document.body.dataset.view=S.view;updV();scrollTo(0,y)}
const _r=render;
render=function(){_r();paint()};
addEventListener('hashchange',()=>{fromHash();render()});
const vEl=document.getElementById('voice');if(vEl)new MutationObserver(updV).observe(vEl,{childList:true,subtree:true,characterData:true});
fromHash();document.body.dataset.view=S.view||'patient';render();
})();

