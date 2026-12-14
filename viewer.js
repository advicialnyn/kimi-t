/* Nyx Study Vault — public viewer */
let curFolder = null;      // null = home
let allMode   = false;     // "All in X" aggregate mode
let tab       = 'home';

const $view = () => document.getElementById('view');

/* ---------- boot ---------- */
window.addEventListener('DOMContentLoaded', async () => {
  const params = new URLSearchParams(location.search);
  const f = params.get('f');
  if(f && DB.folders[f]){ curFolder = f; tab = f.startsWith('year-') ? f : 'home'; }

  document.querySelectorAll('#tabs button').forEach(b => {
    if(b.dataset.tab === tab || (tab==='home' && b.dataset.tab==='home')) b.classList.add('active');
    b.onclick = () => {
      tab = b.dataset.tab; curFolder = null; allMode = false;
      document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('active', x === b));
      render();
    };
  });

  const merged = await syncFromCloud();
  render();
  renderUsage();
  if(merged === 'merged') toast('Synced latest data from GitHub');
});

/* ---------- main render ---------- */
function render(){
  const v = $view();
  if(tab === 'home' && !curFolder) return renderHome(v);
  if(tab === 'entirely' && !curFolder) return renderEntirely(v);
  if(!curFolder) curFolder = tab;         // a year tab
  renderFolder(v, curFolder);
}

function renderHome(v){
  const t = DB.trending && DB.folders[DB.trending];
  let html = `
    <div class="welcome-hero">
      <h1>Your study vault.</h1>
      <p>Definitions, short questions and full answers — organised like a file manager, searchable by year.</p>
      <a class="btn" href="?tab=entirely" onclick="return goTab(event,'entirely')">Browse everything →</a>
    </div>`;
  if(t){
    const count = allItemsUnder(t.id).length;
    html += `
    <div class="trending" style="--fc:${t.color}">
      <div class="trend-tag">Trending now</div>
      <h2 onclick="openFolder('${t.id}')">${esc(t.name)}</h2>
      <div class="trend-path">${esc(folderPath(t.id).join(' / '))}</div>
      <span class="trend-count">${count} item${count===1?'':'s'} inside</span>
    </div>`;
  }
  html += `<div class="sec-title">Pick a year</div>
    <div class="folder-grid">` + YEAR_IDS.map(id => {
      const y = DB.folders[id];
      const sub = children(id).length, it = allItemsUnder(id).length;
      return folderCard(y, sub + ' folder' + (sub===1?'':'s') + ' · ' + it + ' items');
    }).join('') + `</div>`;
  v.innerHTML = html;
}

function goTab(e, name){
  e.preventDefault();
  document.querySelector(`#tabs button[data-tab="${name}"]`).click();
  return false;
}

function renderEntirely(v){
  const items = Object.values(DB.items).sort((a,b) => strip(a.q).toLowerCase().localeCompare(strip(b.q).toLowerCase()));
  v.innerHTML = crumbHTML(null, 'Entirely') +
    `<div class="sec-title">Entire vault — ${items.length} item${items.length===1?'':'s'} (A→Z)</div>` +
    (items.length ? `<div class="qa-list">${items.map(qaCard).join('')}</div>` : emptyState('Nothing here yet'));
}

/* ---------- folder rendering ---------- */
function renderFolder(v, id){
  const f = DB.folders[id]; if(!f){ curFolder = null; return renderHome(v); }
  const subs = children(id);
  const its  = itemsIn(id);
  const all  = allItemsUnder(id);

  let html = crumbHTML(id) + `
    <div class="chip-row">
      <button class="chip ${!allMode?'active':''}" onclick="setAll(false)">This folder (${its.length})</button>
      <button class="chip ${allMode?'active':''}" onclick="setAll(true)">All in ${esc(f.name)} (${all.length})</button>
      <span style="flex:1"></span>
      <button class="chip" onclick="copyFolder('${id}',${allMode})" title="Copy as text">⧉ Copy</button>
      <button class="chip" onclick="pdfFolder('${id}',${allMode})" title="Download PDF">⬇ PDF</button>
      <button class="chip" onclick="shareFolder('${id}')">↗ Share</button>
    </div>`;

  if(!allMode && subs.length){
    html += `<div class="sec-title">Folders</div>
      <div class="folder-grid">${subs.map(s => folderCard(s,
        children(s.id).length + ' folders · ' + itemsIn(s.id).length + ' items')).join('')}</div>`;
  }

  const list = allMode ? all : its;
  html += `<div class="sec-title">${allMode ? 'All in ' + esc(f.name) : esc(f.name)} — questions A→Z</div>`;
  html += list.length
    ? `<div class="qa-list">${list.map(qaCard).join('')}</div>`
    : emptyState(allMode ? 'No items anywhere under this folder yet' : 'No items in this folder yet');
  v.innerHTML = html;
  v.scrollIntoView({behavior:'smooth', block:'start'});
}

function crumbHTML(id, extra){
  let h = `<div class="crumb">`;
  if(id){
    const chain = [];
    let cur = DB.folders[id], guard = 0;
    while(cur && guard++ < 50){ chain.unshift(cur); cur = DB.folders[cur.parent]; }
    chain.forEach((c, i) => {
      if(i === chain.length - 1) h += `<span class="path-sep">/</span><span class="cur">${esc(c.name)}</span>`;
      else h += `<span class="path-sep">/</span><a href="#" onclick="openFolder('${c.id}');return false">${esc(c.name)}</a>`;
    });
  } else if(extra){
    h += `<span class="cur">${esc(extra)}</span>`;
  }
  return h + `</div>`;
}

function folderCard(f, meta){
  return `<div class="folder-card" style="--fc:${f.color||'#6c8cff'}" onclick="openFolder('${f.id}')">
    <div class="fname"><span class="folder-ic">▸</span>${esc(f.name)}</div>
    <div class="fmeta">${meta}</div>
    ${f.label && f.label !== 'year' ? `<div><span class="flabel">${esc(f.label)}</span></div>` : ''}
  </div>`;
}

function qaCard(it, i){
  let a = it.a || '';
  let lessBtn = '';
  if(it.showLess){
    const txt = strip(a);
    if(txt.length > 220){
      a = esc(txt.slice(0, 220)) + '…';
      lessBtn = `<button class="see-more" onclick="seeMore(this)">See more ▾</button>`;
    }
  } else {
    // answers are stored as sanitized HTML (rich text / images supported)
    a = a || '';
  }
  const superTag = it.super ? `<span class="super-badge">★ SUPER</span>` : '';
  return `<article class="qa-card" data-full="${esc(it.a||'')}" data-less="${it.showLess?1:0}">
    <div class="qa-q"><span class="qn">${String((i??0)+1).padStart(2,'0')}</span><span>${esc(it.q)}${superTag}</span></div>
    <div class="qa-a">${a}</div>
    ${lessBtn}
    <div class="qa-meta">
      ${it.folder && DB.folders[it.folder] ? `<span class="tag">📁 ${esc(folderPath(it.folder).join(' / '))}</span>` : ''}
      <span class="tag">＋ Added ${fmtDate(it.created)}</span>
      ${it.edited && it.edited !== it.created ? `<span class="tag">✎ Edited ${fmtDate(it.edited)}</span>` : ''}
    </div>
  </article>`;
}

function seeMore(btn){
  const card = btn.closest('.qa-card');
  card.querySelector('.qa-a').innerHTML = card.dataset.full;
  btn.remove();
}

/* ---------- actions ---------- */
function openFolder(id){ curFolder = id; allMode = false; render(); }
function setAll(v){ allMode = v; render(); }

async function copyFolder(id, allMode){
  const f = DB.folders[id];
  const items = (allMode ? allItemsUnder(id) : itemsIn(id));
  if(!items.length) return toast('Nothing to copy');
  let out = folderPath(id).join(' / ') + '\n' + '='.repeat(40) + '\n\n';
  items.forEach((it, i) => {
    out += `Q${i+1}. ${strip(it.q)}\nA: ${strip(it.a)}\n\n`;
  });
  try{ await navigator.clipboard.writeText(out); toast('Copied ' + items.length + ' Q&A as text'); }
  catch(e){ toast('Copy failed — clipboard blocked'); }
}

function pdfFolder(id, allMode){
  const f = DB.folders[id];
  const items = (allMode ? allItemsUnder(id) : itemsIn(id));
  if(!items.length) return toast('Nothing to export');
  if(!(window.jspdf && window.jspdf.jsPDF)) return printFallback(items, f);
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({unit:'pt', format:'a4'});
  const W = doc.internal.pageSize.getWidth(), M = 50;
  let y = 0;
  const newPageIf = h => { if(y + h > 780){ doc.addPage(); y = 60; } };
  doc.setFont('helvetica','bold'); doc.setFontSize(17);
  doc.text(folderPath(id).join('  /  '), M, y = 70);
  doc.setDrawColor(180); doc.line(M, y+8, W-M, y+8); y += 32;
  items.forEach((it, idx) => {
    doc.setFont('helvetica','bold'); doc.setFontSize(11.5);
    const qlines = doc.splitTextToSize(`Q${idx+1}.  ${strip(it.q)}`, W - 2*M);
    newPageIf(qlines.length*15 + 10);
    doc.text(qlines, M, y); y += qlines.length * 15 + 4;
    doc.setFont('helvetica','normal'); doc.setFontSize(10.5);
    const alines = doc.splitTextToSize(strip(it.a), W - 2*M - 14);
    newPageIf(alines.length*14 + 16);
    doc.setTextColor(90);
    doc.text(alines, M + 14, y); y += alines.length * 14 + 18;
    doc.setTextColor(0);
    doc.setDrawColor(230); doc.line(M, y-9, W-M, y-9);
  });
  doc.save(folderPath(id).join('-').replace(/[^\w\- ]+/g,'').trim() + '.pdf');
  toast('PDF downloaded');
}

function printFallback(items, f){
  const w = window.open('', '_blank');
  w.document.write('<html><head><title>' + esc(folderPath(curFolder).join(' / ')) + '</title></head><body style="font-family:sans-serif;padding:30px">' +
    items.map((it,i) => '<h3>Q'+(i+1)+'. '+esc(strip(it.q))+'</h3><p style="white-space:pre-wrap">'+esc(strip(it.a))+'</p><hr>').join('') +
    '</body></html>');
  w.document.close(); w.print();
}

async function shareFolder(id){
  const url = location.origin + location.pathname + '?f=' + id;
  try{ await navigator.clipboard.writeText(url); toast('Link copied — share it anywhere'); }
  catch(e){ prompt('Copy this link:', url); }
}

function emptyState(msg){ return `<div class="empty"><div class="big">🗂️</div>${esc(msg)}</div>`; }

let toastTimer;
function toast(msg){
  let t = document.querySelector('.toast');
  if(!t){ t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}
