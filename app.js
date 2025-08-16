// Minimal complete app focusing on: openable + all buttons work
const $ = (q, el=document)=>el.querySelector(q);
const $$ = (q, el=document)=>Array.from(el.querySelectorAll(q));

// ---- Login ----
const cover = $("#loginCover");
$("#startBtn").addEventListener("click", ()=>{
  const team = $("#loginTeam").value.trim() || "team-a";
  const member = $("#loginMember").value.trim() || "member01";
  window.teamId = team; window.memberId = member;
  $("#teamLabel").textContent = team;
  $("#memberLabel").textContent = member;
  cover.classList.add("hidden"); // remove overlay to make buttons clickable
  initApp();
});

// ---- Tabs ----
$$(".tab").forEach(b=>b.addEventListener("click", ()=>{
  $$(".tab").forEach(x=>x.classList.remove("active"));
  b.classList.add("active");
  $$(".tabpane").forEach(p=>p.classList.remove("active"));
  $("#"+b.dataset.tab).classList.add("active");
}));

// ---- Helpers ----
const STORAGE = "AthLog.v1";
const WDS = ["日","月","火","水","木","金","土"];
function ymd(d){ return d.toISOString().slice(0,10);}
function startOfWeek(d){ const x=new Date(d); const day=(x.getDay()+6)%7; x.setDate(x.getDate()-day); x.setHours(0,0,0,0); return x; }
function addDays(d,n){ const x=new Date(d); x.setDate(x.getDate()+n); return x; }
function loadRec(team,member,date){
  const key = `${STORAGE}.${team}.${member}.${ymd(date)}`;
  try { return JSON.parse(localStorage.getItem(key)||"{}"); } catch { return {}; }
}
function saveRec(team,member,date,patch){
  const key = `${STORAGE}.${team}.${member}.${ymd(date)}`;
  const cur = loadRec(team,member,date);
  localStorage.setItem(key, JSON.stringify(Object.assign({}, cur, patch)));
}

// ---- App State ----
let selDate = new Date();
let ctx, canvas, imgEl;
let brush = { lvl:1, erase:false };
let strokes = []; // [{lvl, erase, pts:[]}]

// ---- Init ----
function initApp(){
  // diary
  canvas = $("#paint");
  imgEl = $("#humanImg");
  const fit = ()=>{
    const dpr = devicePixelRatio||1;
    const r = $(".canvasWrap").getBoundingClientRect();
    canvas.width = Math.floor(r.width*dpr);
    canvas.height= Math.floor(r.height*dpr);
    canvas.style.width = r.width+"px";
    canvas.style.height= r.height+"px";
    ctx = canvas.getContext("2d");
    ctx.setTransform(dpr,0,0,dpr,0,0);
    renderPaint();
  };
  new ResizeObserver(fit).observe($(".canvasWrap"));
  imgEl.addEventListener("load", fit);
  fit();

  // fatigue buttons
  $$(".fatigue").forEach(btn=>btn.addEventListener("click", ()=>{
    brush.lvl = Number(btn.dataset.level);
    brush.erase = false;
    $$(".fatigue").forEach(x=>x.classList.toggle("active", x===btn));
  }));
  $("#eraserBtn").addEventListener("click", ()=>{ brush.erase=true; $$(".fatigue").forEach(x=>x.classList.remove("active")); });
  $("#undoBtn").addEventListener("click", ()=>{ strokes.pop(); renderPaint(); saveDay(); });

  // paint events
  const pos = (ev)=>{
    const r = canvas.getBoundingClientRect();
    const t = ev.touches? ev.touches[0]: ev;
    return {x: t.clientX - r.left, y: t.clientY - r.top};
  };
  let painting=false, cur=null;
  canvas.addEventListener("mousedown", e=>{ painting=true; cur={lvl:brush.lvl, erase:brush.erase, pts:[pos(e)]}; });
  window.addEventListener("mousemove", e=>{
    if(!painting) return;
    cur.pts.push(pos(e)); renderPaint(cur);
  });
  window.addEventListener("mouseup", ()=>{
    if(!painting) return; painting=false;
    strokes.push(cur); cur=null; renderPaint(); saveDay();
  });
  canvas.addEventListener("touchstart", e=>{ e.preventDefault(); painting=true; cur={lvl:brush.lvl, erase:brush.erase, pts:[pos(e)]}; }, {passive:false});
  window.addEventListener("touchmove", e=>{ if(!painting) return; e.preventDefault(); cur.pts.push(pos(e)); renderPaint(cur); }, {passive:false});
  window.addEventListener("touchend", ()=>{ if(!painting) return; painting=false; strokes.push(cur); cur=null; renderPaint(); saveDay(); });

  // quick tags (max 2)
  $$(".qbtn").forEach(btn=>btn.addEventListener("click", ()=>{
    const tag = btn.dataset.tag;
    const rec = getRec();
    rec.tags = rec.tags||[];
    const i = rec.tags.indexOf(tag);
    if(i>=0) rec.tags.splice(i,1);
    else { if(rec.tags.length>=2) rec.tags.shift(); rec.tags.push(tag); }
    saveRec(window.teamId, window.memberId, selDate, { tags: rec.tags });
    syncQuickUI(rec.tags);
    renderWeek();
  }));

  // week nav
  $("#prevWeek").addEventListener("click", ()=>{ selDate = addDays(selDate,-7); renderWeek(); loadDay(); });
  $("#nextWeek").addEventListener("click", ()=>{ selDate = addDays(selDate, 7); renderWeek(); loadDay(); });
  $("#todayBtn").addEventListener("click", ()=>{ selDate = new Date(); renderWeek(); loadDay(); });

  // form save
  $("#saveBtn").addEventListener("click", ()=>{
    saveDay();
    renderWeek();
  });

  // month list init
  initMonth();
  renderWeek();
  loadDay();
}

function getRec(){ return loadRec(window.teamId, window.memberId, selDate); }
function saveDay(){
  const dist = Number($("#distance").value||0);
  const workout = $("#workout").value||"";
  const note = $("#note").value||"";
  saveRec(window.teamId, window.memberId, selDate, { dist, workout, note, strokes });
  $("#weekSum").textContent = weekKm().toFixed(1);
}

function loadDay(){
  const rec = getRec();
  $("#distance").value = rec.dist || "";
  $("#workout").value = rec.workout || "";
  $("#note").value = rec.note || "";
  strokes = rec.strokes || [];
  $("#weekSum").textContent = weekKm().toFixed(1);
  syncQuickUI(rec.tags||[]);
  renderPaint();
}

function weekKm(){
  const s = startOfWeek(selDate);
  let km=0;
  for(let i=0;i<7;i++){
    const d = addDays(s,i);
    const r = loadRec(window.teamId, window.memberId, d);
    km += Number(r.dist||0);
  }
  return km;
}

function renderWeek(){
  const box = $("#weekDates"); box.innerHTML="";
  const s = startOfWeek(selDate);
  const map = {"ジョグ":"var(--jog)", "ポイント":"var(--point)", "補強":"var(--sup)", "オフ":"var(--off)", "その他":"var(--other)"};
  for(let i=0;i<7;i++){
    const d = addDays(s,i);
    const rec = loadRec(window.teamId, window.memberId, d);
    const b = document.createElement("button");
    b.className = "chip"+(ymd(d)===ymd(selDate)?" active":"");
    const tags = rec.tags||[];
    let bg = "";
    if(tags.length===1) bg = `linear-gradient(90deg, ${map[tags[0]]}55, ${map[tags[0]]}55)`;
    if(tags.length===2) bg = `linear-gradient(90deg, ${map[tags[0]]}55 50%, ${map[tags[1]]}55 50%)`;
    if(bg) b.style.background = bg;
    b.innerHTML = `<div>${WDS[d.getDay()]} ${d.getDate()}</div><div class="km">${rec.dist||0}km</div>`;
    b.addEventListener("click", ()=>{ selDate=d; renderWeek(); loadDay(); });
    box.appendChild(b);
  }
}

function syncQuickUI(tags){
  $$(".qbtn").forEach(btn=>btn.classList.toggle("on", tags.includes(btn.dataset.tag)));
}

function renderPaint(live){
  if(!ctx) return;
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0,0,w,h);
  const draw = (s)=>{
    ctx.globalCompositeOperation = s.erase ? "destination-out" : "source-over";
    ctx.strokeStyle = s.erase ? "rgba(0,0,0,1)" : (s.lvl==1?"rgba(255,211,77,0.6)": s.lvl==2?"rgba(255,138,77,0.6)":"rgba(255,77,98,0.6)");
    ctx.lineWidth = 18; ctx.lineCap="round";
    ctx.beginPath();
    s.pts.forEach((p,i)=>{ if(i==0) ctx.moveTo(p.x,p.y); else ctx.lineTo(p.x,p.y); });
    ctx.stroke();
  };
  (strokes||[]).forEach(draw);
  if(live) draw(live);
}

// ---- Month list (read-only, minimal) ----
function initMonth(){
  const m = $("#monthPick");
  const now = new Date();
  m.value = now.toISOString().slice(0,7);
  $("#mPrev").addEventListener("click", ()=>{ const d=new Date(m.value+"-01"); d.setMonth(d.getMonth()-1); m.value=d.toISOString().slice(0,7); renderMonth(); });
  $("#mNext").addEventListener("click", ()=>{ const d=new Date(m.value+"-01"); d.setMonth(d.getMonth()+1); m.value=d.toISOString().slice(0,7); renderMonth(); });
  m.addEventListener("change", renderMonth);
  renderMonth();
}

function renderMonth(){
  const box = $("#monthList"); box.innerHTML="";
  const mval = $("#monthPick").value; // yyyy-mm
  const y = Number(mval.split("-")[0]); const mo = Number(mval.split("-")[1])-1;
  const first = new Date(y,mo,1);
  const curTeam = window.teamId||"team-a"; const curMember = window.memberId||"member01";
  let d = new Date(first);
  let sum = 0;
  while(d.getMonth()===mo){
    const rec = loadRec(curTeam,curMember,d);
    const row = document.createElement("div"); row.className="row";
    const tags = rec.tags||[];
    const tagsHtml = tags.map(t=>`<span class="tag ${({'ジョグ':'jog','ポイント':'point','補強':'sup','オフ':'off','その他':'other'})[t]||''}"></span>`).join("");
    row.innerHTML = `<div>${d.getDate()}(${WDS[d.getDay()]})</div><div class="tags">${tagsHtml}</div><div class="km">${rec.dist||0} km</div>`;
    box.appendChild(row);
    sum += Number(rec.dist||0);
    d.setDate(d.getDate()+1);
  }
  $("#monthSum").textContent = sum.toFixed(1);
}

// Auto-focus login Team
$("#loginTeam").focus();
