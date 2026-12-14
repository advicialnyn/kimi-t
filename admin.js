/* Nyx Study Vault — /nyn admin panel */
let selFolder = null;      // folder currently selected in tree
let editingId = null;    // item being edited

window.addEventListener('DOMContentLoaded', async () => {
  selFolder = localStorage.getItem('nyx_last_folder') || 'year-1';
  if(!DB.folders[selFolder]) selFolder = 'year-1';
  const merged = await syncFromCloud();
  renderTree(); renderEditor(); renderItems(); renderUsage(); loadGhForm();
  if(merged === 'merged') toast('Synced latest data from GitHub');
});

/* ================= FOLDER TREE ================= */
function renderTree(){
  const el = document.getElementById('tree');
  const build = id => {
    const subs = children(id);
    const f = DB.folders[id];
    const isYear = YEAR_IDS.includes(id);
    const row = `
      <div class="tree-row ${selFolder===id?'sel':''}" onclick="pickFolder('${id}')">
        <span class="dotc" style="background:${f.color||'#6c8cff'}"></span>
        <span>${esc(f.name)}</span>
        ${DB.trending===id ? '<span style="color:var(--warn);font-size:11px">★ trending</span>' : ''}
        <span class="tree-acts" onclick="event.stopPropagation()">
          ${!isYear ? `<button class="icon-btn" title="Rename / color / label" onclick="editFolder('${id}')">✎</button>` : ''}
          <button class="icon-btn" title="New subfolder" onclick="newFolder('${id}')">＋</button>
          ${!isYear ? `<button class="icon-btn" title="Delete folder" onclick="delFolder('${id}')">🗑</button>` : ''}
          <button class="icon-btn" title="Set as trending" onclick="setTrending('${id}')">★</button>
        </span>
      </div>`;
    if(!subs.length) return row;
    return `<details open>${row.replace('class="tree-row','class="tree-row has-kids')}<div style="margin-left:16px">${subs.map(build).join('')}</div></details>`;
  };
  el.innerHTML = YEAR_IDS.map(build).join('');
}

function pickFolder(id){ selFolder = id; localStorage.setItem('nyx_last_folder', id); renderTree(); renderEditor(); renderItems(); }

function newFolder(parentId){
  const name = prompt('New folder name (e.g. "practical", "definitions", "short questions"):');
  if(!name || !name.trim()) return;
  const color = prompt('Color (hex like #6c8cff) — or leave empty for auto:', '') || '#6c8cff';
  const label = prompt('Label (optional tag, e.g. "lab", "theory"):', '') || '';
  const id = uid();
  DB.folders[id] = {id, parent:parentId, name:name.trim(), color, label:label.trim(), created:Date.now(), updated:Date.now()};
  DB.folders[parentId].updated = Date.now();
  saveAll(); pickFolder(id); toast('Folder created');
}

function editFolder(id){
  const f = DB.folders[id];
  const name = prompt('Folder name:', f.name); if(name===null) return;
  const color = prompt('Color (hex):', f.color); if(color===null) return;
  const label = prompt('Label:', f.label || ''); if(label===null) return;
  f.name = name.trim() || f.name;
  f.color = color.trim() || f.color;
  f.label = label.trim();
  f.updated = Date.now();
  saveAll(); renderTree(); renderEditor(); toast('Folder updated');
}

function delFolder(id){
  const n = allItemsUnder(id).length;
  if(!confirm(`Delete folder "${DB.folders[id].name}" and everything inside (${n} items, all subfolders)?`)) return;
  descendants(id).concat([DB.folders[id]]).forEach(f => {
    delete DB.folders[f.id];
    Object.values(DB.items).forEach(it => { if(it.folder === f.id) delete DB.items[it.id]; });
  });
  if(DB.trending === id || !DB.folders[DB.trending]) DB.trending = null;
  if(selFolder === id || !DB.folders[selFolder]) selFolder = 'year-1';
  saveAll(); renderTree(); renderEditor(); renderItems(); toast('Folder deleted');
}

function setTrending(id){
  DB.trending = (DB.trending === id) ? null : id;
  saveAll(); renderTree(); toast(DB.trending ? '★ Set as trending' : 'Trending cleared');
}

/* ================= EDITOR ================= */
function renderEditor(){
  const f = DB.folders[selFolder];
  document.getElementById('editor-target').innerHTML =
    `Saving into: <b style="color:${f.color}">📁 ${esc(folderPath(selFolder).join(' / '))}</b>` +
    (editingId ? ` <span style="color:var(--warn);font-size:12px">— editing existing question</span>` : '');
}

function cmd(c, v){ document.execCommand(c, false, v || null); document.getElementById('rte').focus(); }
function setFontSize(px){
  document.execCommand('styleWithCSS', false, true);
  document.execCommand('fontSize', false, '7');
  document.querySelectorAll('#rte font[size="7"]').forEach(el => { el.removeAttribute('size'); el.style.fontSize = px + 'px'; });
  document.getElementById('rte').focus();
}
function align(a){ cmd({L:'justifyLeft',C:'justifyCenter',R:'justifyRight',J:'justifyFull'}[a]); }

let pickedImage = null;
function insertImage(){
  const inp = document.getElementById('img-input');
  inp.value = ''; inp.click();
}
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('img-input').addEventListener('change', e => {
    const file = e.target.files[0]; if(!file) return;
    if(file.size > 700 * 1024){ toast('Image over 700 KB — it will bloat the repo. Resize it first.'); }
    const r = new FileReader();
    r.onload = () => {
      document.getElementById('rte').focus();
      document.execCommand('insertImage', false, r.result);
      toast('Image inserted where the cursor was ✔');
    };
    r.readAsDataURL(file);
  });
});

function sanitize(html){
  const doc = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html');
  const root = doc.body.firstChild;
  root.querySelectorAll('script,style,iframe,object,embed,link,meta').forEach(n => n.remove());
  const walk = n => {
    [...n.attributes].forEach(a => {
      if(/^on/i.test(a.name)) n.removeAttribute(a.name);
      if((a.name === 'href' || a.name === 'src') && /^\s*javascript:/i.test(a.value)) n.removeAttribute(a.name);
    });
    [...n.children].forEach(walk);
  };
  walk(root);
  return root.innerHTML;
}

function saveItem(){
  const q = document.getElementById('q-input').value.trim();
  const aHTML = sanitize(document.getElementById('rte').innerHTML);
  const plain = strip(aHTML);
  if(!q) return toast('Write the question first');
  if(!plain) return toast('Write the answer first');
  const showLess = document.getElementById('show-less').checked;
  const isSuper  = document.getElementById('is-super').checked;
  const now = Date.now();
  if(editingId){
    const it = DB.items[editingId];
    it.q = q; it.a = aHTML; it.showLess = showLess; it.super = isSuper; it.edited = now;
    toast('Question updated ✔');
  } else {
    const id = uid();
    DB.items[id] = {id, folder:selFolder, q, a:aHTML, showLess, super:isSuper, created:now, edited:now};
    toast('Question saved ✔');
  }
  DB.folders[selFolder].updated = now;
  saveAll();
  clearEditor(); renderItems();
}

function clearEditor(){
  editingId = null;
  document.getElementById('q-input').value = '';
  document.getElementById('rte').innerHTML = '';
  document.getElementById('show-less').checked = false;
  document.getElementById('is-super').checked = false;
  document.getElementById('btn-save').textContent = '💾 Save question';
  document.getElementById('btn-cancel').style.display = 'none';
  renderEditor();
}

function editItem(id){
  const it = DB.items[id]; if(!it) return;
  editingId = id;
  selFolder = it.folder; localStorage.setItem('nyx_last_folder', selFolder);
  document.getElementById('q-input').value = it.q;
  document.getElementById('rte').innerHTML = it.a;
  document.getElementById('show-less').checked = !!it.showLess;
  document.getElementById('is-super').checked = !!it.super;
  document.getElementById('btn-save').textContent = '✔ Update question';
  document.getElementById('btn-cancel').style.display = '';
  renderTree(); renderEditor(); renderItems();
  window.scrollTo({top:0, behavior:'smooth'});
}

function delItem(id){
  if(!confirm('Delete this question permanently?')) return;
  delete DB.items[id];
  if(editingId === id) clearEditor();
  saveAll(); renderItems(); toast('Deleted');
}

function moveItem(id, folderId){
  DB.items[id].folder = folderId;
  DB.items[id].edited = Date.now();
  DB.folders[folderId].updated = Date.now();
  saveAll(); renderItems(); toast('Moved ✔');
}

/* ================= ITEMS LIST ================= */
function folderOptions(cur){
  const opts = [];
  const walk = (id, depth) => {
    const f = DB.folders[id];
    if(!YEAR_IDS.includes(id)) opts.push(`<option value="${id}" ${id===cur?'selected':''}>${'— '.repeat(depth)}${esc(f.name)}</option>`);
    children(id).forEach(c => walk(c.id, depth + (YEAR_IDS.includes(id)?0:1)));
  };
  YEAR_IDS.forEach(y => walk(y, 0));
  return opts.join('');
}

function renderItems(){
  const list = itemsIn(selFolder);
  const el = document.getElementById('items-list');
  document.getElementById('items-count').textContent = list.length + ' item' + (list.length===1?'':'s') + ' (A→Z)';
  el.innerHTML = list.map(it => `
    <div class="admin-item">
      <div class="ai-q"><span style="color:var(--acc)">Q.</span> ${esc(it.q)}
        ${it.super ? '<span class="super-badge">★ SUPER</span>' : ''}
        ${it.showLess ? '<span class="tag" style="font-size:10px;background:var(--card2);padding:2px 8px;border-radius:99px;color:var(--warn)">viewers see less</span>' : ''}
      </div>
      <div class="ai-a">${it.a.slice(0, 300)}${it.a.length>300?'…':''}</div>
      <div class="ai-m">＋ ${fmtDate(it.created)} &nbsp;·&nbsp; ✎ ${fmtDate(it.edited)}</div>
      <div style="display:flex;gap:7px;margin-top:10px;flex-wrap:wrap;align-items:center">
        <button class="btn small ghost" onclick="editItem('${it.id}')">✎ Edit</button>
        <button class="btn small danger" onclick="delItem('${it.id}')">🗑 Delete</button>
        <select onchange="moveItem('${it.id}', this.value)" style="background:var(--bg2);border:1px solid var(--line);color:var(--txt);padding:6px 9px;border-radius:8px;font-size:12px">
          ${folderOptions(it.folder)}
        </select>
      </div>
    </div>`).join('') || '<div class="empty" style="padding:30px">No questions in this folder yet.</div>';
}

/* ================= BULK ADD ================= */
function parseBulk(text){
  text = text.replace(/\\n/g, '\n');                      // pasted literal \n
  const blocks = text.split(/^\/\/\s*/m).filter(b => b.trim());
  return blocks.map(b => {
    const lines = b.split('\n');
    const q = lines[0].trim();
    const a = lines.slice(1).join('\n').trim();
    return {q, a};
  }).filter(x => x.q && x.a);
}

function previewBulk(){
  const parsed = parseBulk(document.getElementById('bulk-input').value);
  const out = document.getElementById('bulk-out');
  out.style.display = parsed.length ? 'block' : 'none';
  out.textContent = parsed.map((p,i) => `✔ ${i+1}. ${p.q}  —  (${p.a.length} chars)`).join('\n') || '';
  document.getElementById('bulk-count').textContent = parsed.length ? `— ${parsed.length} found` : '';
}

function saveBulk(){
  const parsed = parseBulk(document.getElementById('bulk-input').value);
  if(!parsed.length) return toast('Nothing found. Format:\n// question\nanswer\n// next question\nanswer');
  const now = Date.now();
  parsed.forEach(p => {
    const id = uid();
    const safe = esc(p.a).replace(/\n/g, '<br>');
    DB.items[id] = {id, folder:selFolder, q:p.q, a:'<p>' + safe + '</p>', showLess:false, super:false, created:now, edited:now};
  });
  DB.folders[selFolder].updated = now;
  saveAll();
  document.getElementById('bulk-input').value = '';
  previewBulk(); renderItems();
  toast(parsed.length + ' questions added ✔');
}

/* ================= GITHUB SETTINGS ================= */
function loadGhForm(){
  const s = ghGet();
  document.getElementById('gh-owner').value  = s.owner || '';
  document.getElementById('gh-repo').value   = s.repo  || '';
  document.getElementById('gh-path').value   = s.path  || 'data.json';
  document.getElementById('gh-branch').value = s.branch|| 'main';
  document.getElementById('gh-token').value  = s.token || '';
}
function openGhModal(){ loadGhForm(); document.getElementById('gh-modal').classList.add('open'); }
function closeGhModal(){ document.getElementById('gh-modal').classList.remove('open'); }
function saveGh(){
  const s = {
    owner:  document.getElementById('gh-owner').value.trim(),
    repo:   document.getElementById('gh-repo').value.trim(),
    path:   document.getElementById('gh-path').value.trim() || 'data.json',
    branch: document.getElementById('gh-branch').value.trim() || 'main',
    token:  document.getElementById('gh-token').value.trim()
  };
  if(!s.token){ if(!confirm('No token entered — save with cloud sync disabled?')) return; }
  ghSet(s);
  closeGhModal(); saveAll(); renderUsage(); toast('Settings saved — syncing…');
}

/* ================= MISC ================= */
let toastTimer;
function toast(msg){
  let t = document.querySelector('.toast');
  if(!t){ t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}
