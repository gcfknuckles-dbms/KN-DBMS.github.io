/** Photos on the scorecard, read from the public GitHub repository in config.js (PHOTOS).
 *  Folders: DISTRICT/<name>_DSD/<name>_ASC/<scheme name>/<category> 01.jpg
 *  If two schemes of a DSD and ASC share a name, add the ID to the folder name: "Egodawela amuna 54".
 *  If the ID is the same too, add the first 8 characters of the record's id instead; the scorecard shows which name to use. */
(function () {
  const C = window.GCF_CONFIG.PHOTOS, STORE = 'gcf-photos-v1', FRESH = 10 * 60 * 1000;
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
        const paths = j.tree.filter(f => f.type === 'blob' && /\.(jpe?g|png|webp|gif)$/i.test(f.path)).map(f => f.path);
        try { localStorage.setItem(STORE, JSON.stringify({ repo, at: Date.now(), paths })); } catch { /* storage full or blocked */ }
        return paths;
      })
      .catch(e => { listing = null; if (usable) return old.paths; throw e; });   // offline or over GitHub's hourly limit: use the last list
    listing = { at: Date.now(), p };
    return p;
  }

  // ---------- which folder belongs to which scheme ----------
  // An ID in the folder name decides; otherwise the name must fit one scheme only, so no photo is shown on the wrong one
  function match(r, paths, rows, dkey) {
    const inDsd = rows.filter(x => x.d === r.d && x.s === r.s), asc = (x, a) => nkey(x.a) === a || nkey(x.asc) === a;
    const found = [], seen = {}; let shared = false;
    const owner = (folder, a) => {
      const f = nkey(folder), pick = l => { const n = l.filter(x => asc(x, a)); return n.length ? n : l; };
      const rec = inDsd.filter(x => f === nkey(x.n) + nkey(x.id.slice(0, 8))); if (rec.length) return rec;
      const id = pick(inDsd.filter(x => f === nkey(x.n) + nkey(x.no) || f === nkey(x.no) + nkey(x.n)));
      return id.length ? id : pick(inDsd.filter(x => f === nkey(x.n)));
    };
    paths.forEach(p => {
      const s = p.split('/'); if (s.length < 5 || nkey(s[0]) !== nkey(r.d) || dkey(s[1].replace(/[_\s]*DSD$/i, '')) !== dkey(r.s)) return;
      const dir = s.slice(0, 4).join('/'), o = seen[dir] = seen[dir] || owner(s[3], nkey(s[2].replace(/[_\s]*ASC$/i, '')));
      if (!o.includes(r)) return;
      if (o.length > 1) shared = true; else found.push(p);
    });
    const twin = inDsd.some(x => x !== r && nkey(x.a) === nkey(r.a) && nkey(x.n) === nkey(r.n) && nkey(x.no) === nkey(r.no));
    return { folder: `${r.n} ${twin ? r.id.slice(0, 8) : r.no}`, found: found.sort((x, y) => x.localeCompare(y, undefined, { numeric: true })), shared };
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
    m.found.forEach(p => {
      const [g, t] = category(r.k, p.split('/').slice(4).join(' ')); let s = slots.find(x => x.g === g && x.t.toLowerCase() === t.toLowerCase());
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

  window.GCF_PHOTOS = { show };
})();
