/** Photos on the scorecard, read from the public GitHub repository in config.js (PHOTOS).
 *  Folders: <district>/<name>_DSD/<name>_ASC/ANICUTS or TANKS/<scheme name>/<category> 01.jpg   (the ASC and ANICUTS/TANKS folders may be left out)
 *  If two schemes of a DSD and ASC share a name, add the ID to the folder name: "Egodawela amuna (ID 54)".
 *  If the ID is the same too, add the first 8 characters of the record's id instead; the scorecard shows which name to use. */
(function () {
  const C = window.GCF_CONFIG.PHOTOS, STORE = 'gcf-photos-v3', FRESH = 10 * 60 * 1000;
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nkey = v => String(v ?? '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');   // keeps Sinhala letters and numbers

  // ---------- categories: [group, title, file names that belong to it]; the first match wins ----------
  const ANICUT = [
    ['Headworks', 'Anicut body / weir', /^anicut\b(?!.*gate)|weir/i],
    ['Headworks', 'Gates & control mechanism', /^gates?\b|control mech/i],
    ['Headworks', 'Stilling basin', /basin/i],
    ['Headworks', 'Flank bunds (U/S & D/S)', /flank|bund/i],
    ['Canals', 'Canal – left bank', /canal.*(left|\blb\b)/i],
    ['Canals', 'Canal – right bank', /canal.*(right|\brb\b)/i],
    ['Canals', 'Canal – center', /canal.*(cent|middle)/i],
    ['Other', 'Other (access, catchment, etc.)', /^other/i]
  ];
  const GROUPS = { a: ['Headworks', 'Sluices', 'Canals', 'Other'], t: ['Bund', 'Spillway', 'Sluices', 'Canals', 'Other'] };
  function category(kind, file) {
    const t = file.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim(), sl = /sluice\s*(\d+)?/i.exec(t);
    if (sl) { const more = /sluice\s*\d+\D+\d+\s*$/i.test(t); return ['Sluices', sl[1] && (more || sl[1].length === 1) ? 'Sluice ' + +sl[1] : 'Sluice']; }   // "Sluice 1 02" = sluice 1, "Sluice 02" = photo 2
    if (kind === 'a') { const c = ANICUT.find(x => x[2].test(t)); if (c) return [c[0], c[1]]; }
    const title = t.replace(/[\s\-–(]*\d+\)?$/, '').trim() || 'Other';
    return [/canal/i.test(t) ? 'Canals' : kind === 't' && /spill/i.test(t) ? 'Spillway' : kind === 't' && /bund/i.test(t) ? 'Bund' : 'Other', title];
  }

  // ---------- list of files: one request for the whole repository, kept for 10 minutes ----------
  let listing = null;
  const saved = () => { try { return JSON.parse(localStorage.getItem(STORE)); } catch { return null; } };
  function files() {
    if (listing && Date.now() - listing.at < FRESH) return listing.p;
    const old = saved(), repo = C.REPO + '@' + C.BRANCH, usable = old && old.repo === repo;
    if (usable && Date.now() - old.at < FRESH) { listing = { at: old.at, p: Promise.resolve(old.paths) }; return listing.p; }
    const p = fetch(`https://api.github.com/repos/${C.REPO}/git/trees/${encodeURIComponent(C.BRANCH)}?recursive=1`)
      .then(r => { if (!r.ok) throw new Error('GitHub answered ' + r.status); return r.json(); })
      .then(j => {
        if (j.truncated) console.warn('GitHub shortened the photo list: some photos are missing.');
        const paths = j.tree.filter(f => f.type === 'blob' && /\.(jpe?g|png|webp|gif)$/i.test(f.path)).map(f => [f.path, f.sha, f.size || 0]);
        try { localStorage.setItem(STORE, JSON.stringify({ repo, at: Date.now(), paths })); } catch { /* storage full or blocked */ }
        return paths;
      })
      .catch(e => { listing = null; if (usable) return old.paths; throw e; });   // offline or over GitHub's hourly limit: use the last list
    listing = { at: Date.now(), p };
    return p;
  }

  // ---------- which folder belongs to which scheme ----------
  // <district>/<DSD>/.../<scheme>/<file>: the folders between the DSD and the scheme may be an ASC and ANICUTS or TANKS
  function place(path) {
    const s = path.split('/'); if (/^district$/i.test(s[0])) s.shift();
    const dirs = s.slice(2, -1), isAsc = x => /[_\s]ASC$/i.test(x), isKind = x => /^(anicuts?|tanks?)$/i.test(x.trim()), i = dirs.findIndex(x => !isAsc(x) && !isKind(x));
    if (i < 0) return null;
    const kind = dirs.slice(0, i).find(isKind), a = dirs.slice(0, i).find(isAsc) || '';
    return { d: s[0], s: s[1].replace(/[_\s]*DSD$/i, ''), a: nkey(a.replace(/[_\s]*ASC$/i, '')), k: kind ? (/^t/i.test(kind.trim()) ? 't' : 'a') : '', folder: dirs[i], dir: s.slice(0, 2 + i + 1).join('/'), file: s.slice(2 + i + 1).join(' ') };
  }
  // An ID in the folder name decides; otherwise the name must fit one scheme only, so no photo is shown on the wrong one
  const RENAMED = Object.fromEntries(Object.entries((C && C.RENAMED) || {}).map(([a, b]) => [nkey(a), b]));
  const words = v => String(v ?? '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
  // a register name in English and Sinhala is also known by either part: "Kadigamuwa Wewa කඩිගමුව වැව" = "Kadigamuwa Wewa" = "කඩිගමුව වැව"
  const parts = n => { const m = /^([^\p{Script=Sinhala}]*[a-z][^\p{Script=Sinhala}]*)(\p{Script=Sinhala}.*)$/iu.exec(n) || /^([^a-z]*\p{Script=Sinhala}[^a-z]*)([a-z].*)$/iu.exec(n); return m ? [nkey(m[1]), nkey(m[2])] : []; };
  // every photo is given to its scheme once, for all schemes together; kept until the list of files changes
  let sorted = null;
  function sortAll(list, rows, dkey) {
    if (sorted && sorted.list === list && sorted.rows === rows) return sorted.by;
    const by = new Map(rows.map(x => [x, { found: [], shared: false, copies: new Set() }])), seen = {}, area = (d, s) => nkey(d) + '|' + dkey(s), inArea = {};
    rows.forEach(x => { const k = area(x.d, x.s); (inArea[k] = inArea[k] || []).push(x); });
    const owner = p => {
      const name = RENAMED[nkey(p.folder)] || p.folder, f = nkey(name), all = (inArea[area(p.d, p.s)] || []).filter(x => !p.k || x.k === p.k);
      const narrow = (l, ok) => { const n = l.filter(ok); return n.length ? n : l; }, pick = l => narrow(l, x => nkey(x.a) === p.a || nkey(x.asc) === p.a);
      const rec = all.filter(x => f === nkey(x.n) + nkey(x.id.slice(0, 8))); if (rec.length) return rec;
      const id = all.filter(x => f === nkey(x.n) + 'id' + nkey(x.no)); if (id.length) return pick(id);
      const same = narrow(pick(all.filter(x => f === nkey(x.n))), x => words(x.n) === words(name)); if (same.length === 1) return same;   // "Amuna hena" and "Amunahena" are two schemes
      const no = pick(all.filter(x => f === nkey(x.n) + nkey(x.no) || f === nkey(x.no) + nkey(x.n))); if (no.length || same.length) return no.length ? no : same;
      const part = all.filter(x => parts(x.n).includes(f)); if (part.length) return pick(part);
      return pick(all.filter(x => parts(x.n).some(h => f === h + 'id' + nkey(x.no) || f === h + nkey(x.no))));
    };
    list.forEach(([path, sha, size]) => {
      const p = place(path); if (!p) return;
      const o = seen[p.dir + p.k + p.a] = seen[p.dir + p.k + p.a] || owner(p);
      if (o.length > 1) { o.forEach(x => { by.get(x).shared = true; }); return; }
      const e = o.length && by.get(o[0]); if (!e || (sha && e.copies.has(sha))) return; e.copies.add(sha);   // the same photo uploaded twice is shown once
      e.found.push({ path, file: p.file, size: size || 0 });
    });
    by.forEach(e => e.found.sort((x, y) => x.path.localeCompare(y.path, undefined, { numeric: true })));
    sorted = { list, rows, by }; return by;
  }
  function match(r, list, rows, dkey) {
    const { found, shared } = sortAll(list, rows, dkey).get(r);
    const twin = rows.some(x => x !== r && x.d === r.d && x.s === r.s && x.k === r.k && nkey(x.n) === nkey(r.n) && nkey(x.no) === nkey(r.no));
    return { folder: twin ? `${r.n} ${r.id.slice(0, 8)}` : `${r.n} (ID ${r.no})`, found, shared };
  }
  // number of photos of each scheme that has any, by record id: for the camera icon in the list and on the map
  async function counts(rows, dkey) {
    const m = new Map(); if (!C || !C.REPO) return m;
    sortAll(await files(), rows, dkey).forEach((e, r) => { if (e.found.length) m.set(r.id, e.found.length); });
    return m;
  }

  // photos of every scheme, by record id: for downloads
  async function all(rows, dkey) {
    const m = new Map(); if (!C || !C.REPO) return m;
    sortAll(await files(), rows, dkey).forEach((e, r) => { if (e.found.length) m.set(r.id, e.found.map(f => ({ url: url(f.path), file: f.file, size: f.size }))); });
    return m;
  }

  // ---------- section on the scorecard ----------
  const url = p => `https://raw.githubusercontent.com/${C.REPO}/${encodeURIComponent(C.BRANCH)}/${p.split('/').map(encodeURIComponent).join('/')}`;
  async function show(box, r, rows, dkey) {
    if (!C || !C.REPO) return;
    const head = n => `<h3>Photos <small>${n}</small></h3>`;
    box.innerHTML = head('Loading…');
    let m;
    try { m = match(r, await files(), rows, dkey); }
    catch (e) {
      console.warn('Photos:', e);
      box.innerHTML = head('') + '<p class="hint">The photo list could not be loaded from GitHub. Check the connection or try again later.</p><button type="button" class="button">Try again</button>';
      box.querySelector('button').onclick = () => show(box, r, rows, dkey); return;
    }
    if (m.shared && !m.found.length) { box.innerHTML = head('') + `<p class="hint">There is a photo folder with this name, but more than one scheme here is called that. To show its photos here, rename the folder to <b>${esc(m.folder)}</b></p>`; return; }
    if (!m.found.length) { box.innerHTML = head('No photos yet'); return; }

    const slots = r.k === 'a' ? ANICUT.map(c => ({ g: c[0], t: c[1], p: [] })) : [];
    if (r.k === 'a') { const n = Math.min(+r.sl || 0, 10); slots.splice(4, 0, ...Array.from({ length: n }, (_, i) => ({ g: 'Sluices', t: 'Sluice ' + (i + 1), p: [] }))); }
    m.found.forEach(({ path: p, file }) => {
      const [g, t] = category(r.k, file); let s = slots.find(x => x.g === g && x.t.toLowerCase() === t.toLowerCase());
      if (!s) slots.push(s = { g, t, p: [] }); s.p.push(p);
    });
    const order = GROUPS[r.k]; slots.sort((x, y) => order.indexOf(x.g) - order.indexOf(y.g));
    const count = g => slots.filter(s => !g || s.g === g).reduce((n, s) => n + s.p.length, 0);
    const tabs = ['', ...order.filter(g => slots.some(s => s.g === g))];
    box.innerHTML = head(m.found.length) + `<div class="ph-tabs" role="group" aria-label="Photo category">${tabs.map(g => `<button type="button" data-g="${g}">${g || 'All'}${count(g) ? ` (${count(g)})` : ''}</button>`).join('')}</div><div class="ph-slots"></div>`;
    let view = [];
    const draw = g => {
      box.querySelectorAll('.ph-tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.g === g));
      const l = slots.filter(s => !g || s.g === g), full = l.filter(s => s.p.length), none = l.filter(s => !s.p.length); view = [];
      box.querySelector('.ph-slots').innerHTML = full.map(s => `<div class="ph-slot"><h4>${esc(s.t)} <small>${s.p.length}</small></h4><div class="ph-grid">${s.p.map((p, i) => { view.push({ p, t: `${s.t}, photo ${i + 1} of ${s.p.length}` }); return `<button type="button" data-i="${view.length - 1}"><img loading="lazy" decoding="async" src="${esc(url(p))}" alt="${esc(s.t)}, photo ${i + 1}"></button>`; }).join('')}</div></div>`).join('') +
        (none.length ? `<p class="hint">No photos yet: ${esc(none.map(s => s.t).join('; '))}</p>` : '');
    };
    box.querySelector('.ph-tabs').onclick = e => { const b = e.target.closest('button'); if (b) draw(b.dataset.g); };
    box.querySelector('.ph-slots').onclick = e => { const b = e.target.closest('button'); if (b) open(view, +b.dataset.i, r.n); };
    draw('');
  }

  // ---------- popup thumbnail, and the grid on the full page ----------
  async function first(box, r, rows, dkey) {
    try { const f = match(r, await files(), rows, dkey).found[0]; if (f) { const im = new Image(); im.alt = `Photo of ${r.n}`; im.src = url(f.path); im.onerror = () => { box.hidden = true; }; box.append(im); } } catch { box.hidden = true; }
  }
  async function gallery(box, r, rows, dkey) {
    let found;
    try { found = match(r, await files(), rows, dkey).found; } catch (e) { box.innerHTML = '<p class="hint">The photo list could not be loaded from GitHub. Try again later.</p>'; return; }
    const all = found.map(f => ({ p: f.path, t: category(r.k, f.file)[1] })), cats = [...new Set(all.map(x => x.t))]; let view = all;
    box.innerHTML = `<div class="ph-tabs" role="group" aria-label="Photo category">${['', ...cats].map(c => `<button type="button" data-c="${esc(c)}">${esc(c || 'All')} (${c ? all.filter(x => x.t === c).length : all.length})</button>`).join('')}</div><div class="gal"></div>`;
    const draw = c => {
      view = all.filter(x => !c || x.t === c); box.querySelectorAll('[data-c]').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === c));
      box.querySelector('.gal').innerHTML = view.map((x, i) => `<button type="button" data-i="${i}"><img loading="lazy" decoding="async" src="${esc(url(x.p))}" alt="${esc(x.t)}, photo ${i + 1}"><em>${esc(x.t)}</em></button>`).join('');
    };
    box.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.i) open(view, +b.dataset.i, r.n); else draw(b.dataset.c); };
    draw('');
  }

  // ---------- large view ----------
  let dlg;
  function open(list, i, name) {
    if (!dlg) {
      dlg = document.createElement('dialog'); dlg.className = 'ph-view'; dlg.setAttribute('aria-label', 'Photo');
      dlg.innerHTML = '<img alt=""><div class="ph-bar"><span role="status"></span><button type="button" class="button" data-go="-1">Previous</button><button type="button" class="button" data-go="1">Next</button><button type="button" class="button" data-go="0">Close</button></div>';
      document.body.append(dlg);
    }
    const go = d => {
      i = (i + d + list.length) % list.length; const im = dlg.querySelector('img');
      im.removeAttribute('src'); im.src = url(list[i].p); im.alt = list[i].t; dlg.querySelector('span').textContent = `${name} · ${list[i].t}`;
    };
    dlg.querySelectorAll('[data-go]').forEach(b => { if (b.dataset.go !== '0') b.hidden = list.length < 2; });
    dlg.onclick = e => { const b = e.target.closest('[data-go]'); if (e.target === dlg || (b && b.dataset.go === '0')) dlg.close(); else if (b) go(+b.dataset.go); };
    dlg.onkeydown = e => { if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1); };
    go(0); dlg.showModal();
  }

  window.GCF_PHOTOS = { show, match, counts, first, gallery, all };
})();
