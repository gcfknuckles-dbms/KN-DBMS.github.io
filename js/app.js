/** Dashboard: account areas -> District > Sub-watershed > DSD > ASC > GND filter -> map, ranked list, scorecard. */
(function () {
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const key = v => String(v ?? '').toLowerCase().replace(/[^a-z]/g, '');
  const BAND = { P1: ['Critical', '#b42318'], P2: ['High', '#d9730d'], P3: ['Medium', '#c9a227'], P4: ['Low', '#6b8f8a'] };
  // symbols of a tank (water held between bunds) and an anicut (circle), in a box from -1 to 1
  const DARK = '#1d2833', ICON = {
    t: { water: 'M-.8-.42Q-.6-.66-.4-.44T0-.44T.4-.44T.8-.42L.5.6H-.5Z', wall: 'M-1-.68H-.78L-.42.52H.42L.78-.68H1L.6.8H-.6Z' },
    a: { water: 'M-.72 0A.72 .72 0 1 0 .72 0A.72 .72 0 1 0 -.72 0Z', wall: '' }
  };
  const mk = (k, c) => `<svg class="mk" viewBox="-1.1 -1.1 2.2 2.2" aria-hidden="true"><path d="${ICON[k].water}" fill="${c || '#2b7fc3'}"/><path d="${ICON[k].wall}" fill="${DARK}"/></svg>`;
  document.querySelectorAll('[data-mk]').forEach(x => { x.innerHTML = mk(x.dataset.mk); });
  const KIND = { t: 'Minor tank', a: 'Anicut' };
  const PIL = { t: ['Dam safety', 'Operations', 'Benefit', 'Urgency and maintenance'], a: ['Headworks safety', 'Operational', 'Benefit', 'Urgency'] };
  // other spellings that may be stored in the access table
  const ALIAS = { laggalapallegama: 'laggala', ambangangakorale: 'ambanganga', ambanga: 'ambanganga', hingurakgoda: 'higurakgoda', galenbindunuwewa: 'galenbidunuwewa', centralnuwaragampalatha: 'nuwaragampalathacentral', eastnuwaragampalatha: 'nuwaragampalathaeast' };
  const dkey = v => ALIAS[key(v)] || key(v);
  // camera icon after the name of a scheme that has photos
  let photoN = new Map();
  const hidden = new Set();   // priorities switched off in the map legend
  const cam = r => { const n = photoN.get(r.id); if (!n) return ''; const t = `${n} photo${n === 1 ? '' : 's'}`; return ` <svg class="cam" viewBox="0 0 24 24" role="img" aria-label="${t}"><title>${t}</title><path fill-rule="evenodd" d="M8.5 4 7 6.5H4a2 2 0 0 0-2 2V18a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8.5a2 2 0 0 0-2-2h-3L15.5 4ZM12 8.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9Zm0 2a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z"/></svg>`; };
  let areas = [], WS = {}, GN = {}, ascs = [], gnds = [];

  let D = null, mine = [], shown = [], map, dots, dsdLayer, subLayer, distLayer, ascLayer, gndLayer, gndLines, names, renderer, pop = null, sel = null, bases, curBase;

  // ---------- login ----------
  const msg = (t, bad) => { $('loginMsg').textContent = t || ''; $('loginMsg').classList.toggle('bad', !!bad); };
  $('loginForm').addEventListener('submit', async e => {
    e.preventDefault(); $('loginBtn').disabled = true; msg('Checking…');
    try { await start(await window.GCF_AUTH.login($('email').value.trim(), $('password').value)); $('password').value = ''; }
    catch (err) { msg(err.message, true); }
    $('loginBtn').disabled = false;
  });
  $('logoutBtn').onclick = async () => { try { await window.GCF_AUTH.logout(); } finally { location.reload(); } };
  const showLogin = () => { $('loading').hidden = true; $('login').hidden = false; };
  window.GCF_AUTH.current().then(u => u ? start(u) : showLogin()).catch(e => { if (window.GCF_CONFIG.LOGIN_REQUIRED) { showLogin(); msg(e.message, true); } else $('loading').textContent = e.message; });

  const loadData = () => window.GCF_DATA ? Promise.resolve() : new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'data/schemes.js?v=20270101b'; s.onload = ok; s.onerror = () => no(new Error('data/schemes.js could not be loaded.')); document.head.append(s);
  });

  async function start(user) {
    msg('Loading the registers…'); await loadData(); D = window.GCF_DATA;
    const a = user.access.map(x => [key(x.district), dkey(x.dsd)]);
    const ok = r => a.some(([d, s]) => d === 'all' || (d === key(r.d) && (s === 'all' || (r.s && s === dkey(r.s)))));
    mine = D.rows.filter(ok); areas = D.dsd.features.map(f => f.properties).filter(ok);
    D.sub.features.forEach(f => { WS[f.properties.id] = f.properties; });
    const inArea = p => areas.some(x => x.d === 'Matale' && x.s === p.s);   // ASC and GND layers cover Matale only
    ascs = D.asc.features.map(f => f.properties).filter(inArea); gnds = D.gnd.features.map(f => f.properties).filter(inArea); gnds.forEach(p => { GN[p.id] = p; });
    if (!areas.length) {
      await window.GCF_AUTH.logout();
      const l = user.access.map(x => `${x.dsd}, ${x.district}`).join('; ');
      throw new Error(l ? `The area of this account (${l}) is not in the project's DSD layer.` : 'No district or DSD is assigned to this account yet. Ask the project office to add one.');
    }
    msg(''); document.body.classList.remove('signed-out'); $('login').hidden = $('loading').hidden = true; $('app').hidden = false; $('account').hidden = !user.email; $('who').textContent = user.email;
    initMap();
    $('showT').checked = $('showA').checked = false;   // points and list appear once a box is ticked
    fillFilters(); refresh(true); route();
    window.GCF_DETAIL.load().catch(e => console.warn(e));
    window.GCF_PHOTOS.counts(D.rows, dkey).then(m => { photoN = m; drawList(true); route(); }).catch(e => console.warn('Photo icons:', e));   // the dashboard works without them
  }

  // ---------- filters: each list only holds what the account may see ----------
  // Order: District > Sub-watershed > DSD > ASC > GND. Every list holds the names found in the layers for the choices before it;
  // (n) = tanks and anicuts surveyed there. Changing a filter clears the ones after it; only a new sub-watershed keeps DSD, ASC and GND where they still fit.
  const NONE = 'none', DASC = 'Matale';
  const val = id => $(id).value, uniq = l => [...new Set(l)], az = (x, y) => x.localeCompare(y, undefined, { numeric: true });
  const opt = (v, t, n) => `<option value="${esc(v)}">${esc(t)} (${n})</option>`;
  const tally = (rows, f) => { const m = {}; rows.forEach(r => { const k = f(r); m[k] = (m[k] || 0) + 1; }); return m; };
  const has = (id, v) => [...$(id).options].some(o => o.value === v);
  function put(id, html, want) { const el = $(id); el.innerHTML = html; el.disabled = el.options.length < 2; el.value = has(id, want) ? want : el.options[0].value; }
  const groups = (list, g, o) => uniq(list.map(g)).sort(az).map(k => `<optgroup label="${esc(k)}">${list.filter(x => g(x) === k).map(o).join('')}</optgroup>`).join('');
  const rowsFor = (d, b, s, a, g, from = mine) => from.filter(r => (!d || r.d === d) && (!b || (r.w || NONE) === b) && (!s || r.s === s) && (!a || (r.a || NONE) === a) && (!g || String(r.gi || NONE) === g));
  function fillFilters(w = {}, P = 'sel', from = mine) {
    const cur = { d: val(P + 'District'), b: val(P + 'Sub'), s: val(P + 'DSD'), a: val(P + 'ASC'), g: val(P + 'GND'), ...w };
    // District
    const ds = uniq(areas.map(a => a.d)).sort(az); let n = tally(from, r => r.d);
    put(P + 'District', (ds.length > 1 ? '<option value="">All districts</option>' : '') + ds.map(x => opt(x, x, n[x] || 0)).join(''), cur.d);
    const d = val(P + 'District'), inD = areas.filter(a => !d || a.d === d);
    // Sub-watershed
    let rows = rowsFor(d, '', '', '', '', from); n = tally(rows, r => r.w || NONE);
    const ws = uniq([...inD.flatMap(a => a.w), ...rows.map(r => r.w).filter(Boolean)]).map(i => WS[i]).sort((x, y) => az(x.n, y.n));
    put(P + 'Sub', '<option value="">All sub-watersheds</option>' + groups(ws, x => x.b, x => opt(x.id, x.n, n[x.id] || 0)) + (n[NONE] ? opt(NONE, 'Not in any sub-watershed', n[NONE]) : ''), cur.b);
    const b = val(P + 'Sub');
    // DSD
    rows = rowsFor(d, b, '', '', '', from); n = tally(rows, r => r.d + '|' + r.s);
    const sl = inD.filter(a => !b || a.w.includes(b) || n[a.d + '|' + a.s]).sort((x, y) => az(x.s, y.s)), o = a => opt(a.s, a.s, n[a.d + '|' + a.s] || 0);
    put(P + 'DSD', (areas.length > 1 ? '<option value="">All DSDs</option>' : '') + (d ? sl.map(o).join('') : groups(sl, a => a.d, o)), cur.s);
    const s = val(P + 'DSD');
    // ASC
    const lay = s && areas.some(a => a.s === s && a.d === DASC);
    if (!lay) { put(P + 'ASC', `<option value="">${s ? 'No ASC layer here' : 'Select a DSD first'}</option>`); put(P + 'GND', `<option value="">${s ? 'No GND layer here' : 'Select an ASC first'}</option>`); return; }
    rows = rowsFor(d, b, s, '', '', from); n = tally(rows, r => r.a || NONE);
    const al = ascs.filter(a => a.s === s && (!b || a.w.includes(b) || n[a.n])).sort((x, y) => az(x.n, y.n)), noA = gnds.some(g => g.s === s && !g.a && (!b || g.w.includes(b)));
    put(P + 'ASC', '<option value="">All ASCs</option>' + al.map(a => opt(a.n, a.n, n[a.n] || 0)).join('') + (n[NONE] || noA ? opt(NONE, 'ASC not given', n[NONE] || 0) : ''), cur.a);
    const a = val(P + 'ASC');
    // GND
    if (!a) return put(P + 'GND', '<option value="">Select an ASC first</option>');
    rows = rowsFor(d, b, s, a, '', from); n = tally(rows, r => r.gi || NONE);
    const gl = gnds.filter(g => g.s === s && (((g.a || NONE) === a && (!b || g.w.includes(b))) || n[g.id])).sort((x, y) => az(x.n, y.n));
    put(P + 'GND', '<option value="">All GNDs</option>' + gl.map(g => opt(g.id, `${g.n} ${g.no}`, n[g.id] || 0)).join('') + (n[NONE] ? opt(NONE, 'GND not known', n[NONE]) : ''), cur.g);
  }
  // choosing a DSD before a district sets the district too
  function pickDSD(s, d) { d = d || val('selDistrict') || (s ? areas.find(a => a.s === s).d : ''); const w = { d, s, a: '', g: '' }; fillFilters(w); if (s && val('selDSD') !== s) fillFilters({ ...w, b: '' }); refresh(true); }
  const AFTER = { selDistrict: { b: '', s: '', a: '', g: '' }, selSub: {}, selASC: { g: '' }, selGND: {} };
  Object.keys(AFTER).forEach(i => $(i).onchange = () => { const w = { ...AFTER[i] }; if (i === 'selSub') { if (val('selASC') === NONE) w.a = w.g = ''; if (val('selGND') === NONE) w.g = ''; } fillFilters(w); refresh(true); });
  $('selDSD').onchange = () => pickDSD(val('selDSD'));
  $('clearBtn').onclick = () => { hidden.clear(); $('selBand').value = ''; $('onlyFlag').checked = false; $('search').value = ''; $('showW').checked = $('showG').checked = true; fillFilters({ d: '', b: '', s: '', a: '', g: '' }); refresh(true); };
  ['showT', 'showA', 'showW', 'showG', 'sizeCa', 'selBand', 'onlyFlag'].forEach(i => $(i).onchange = () => refresh());
  $('search').oninput = () => refresh();

  function refresh(zoom) {
    const d = val('selDistrict'), b = val('selSub'), s = val('selDSD'), a = val('selASC'), g = val('selGND'), q = val('search').trim().toLowerCase(), bd = val('selBand');
    const area = rowsFor(d, b, s, a, g);
    const nT = area.filter(r => r.k === 't').length, nA = area.length - nT;
    $('nT').textContent = nT; $('nA').textContent = nA;
    const pass = area.filter(r => $(r.k === 't' ? 'showT' : 'showA').checked && (!bd || r.b === bd) && (!$('onlyFlag').checked || r.fl) && (!q || `${r.no} ${r.n} ${r.gn || ''} ${r.gi ? GN[r.gi].n : ''}`.toLowerCase().includes(q)));
    shown = pass.filter(r => !hidden.has(r.b)).sort((x, y) => y.f - x.f || x.n.localeCompare(y.n));
    $('status').textContent = [d || 'All districts', b && (WS[b] ? WS[b].n : 'Not in any sub-watershed'), s, a && (a === NONE ? 'ASC not given' : a + ' ASC'), g && (GN[g] ? GN[g].n + ' GND' : 'GND not known')].filter(Boolean).join(' › ') + `: ${nT} minor tank${nT === 1 ? '' : 's'}, ${nA} anicut${nA === 1 ? '' : 's'}`;
    closeCard(); drawList(); drawLegend(tally(pass, r => r.b)); drawMap(zoom, area);
  }

  // ---------- list ----------
  let limit = 100;
  function drawList(more) {
    if (!more) limit = 100;
    const by = { P1: 0, P2: 0, P3: 0, P4: 0 }; shown.forEach(r => by[r.b]++);
    $('bands').innerHTML = Object.entries(BAND).map(([k, [l, c]]) => `<div><b>${by[k]}</b><span><i style="background:${c}"></i>${k} ${l}</span></div>`).join('');
    $('list').innerHTML = (shown.length ? `<p class="hint">${shown.length} schemes, highest priority first</p>` : `<p class="empty">${$('showT').checked || $('showA').checked ? 'No scheme matches these filters.' : 'Tick <b>Minor tanks</b> or <b>Anicuts</b> above the map to show them.'}</p>`) +
      shown.slice(0, limit).map((r, i) => `<button type="button" class="row" data-i="${i}" data-id="${esc(r.id)}">${mk(r.k, BAND[r.b][1])}<span class="row-main"><b>${esc(r.n)}${cam(r)}</b><small>${KIND[r.k]} ${esc(r.no)} · ${esc([r.s, r.gi ? GN[r.gi].n : r.gn].filter(Boolean).join(', ') || 'DSD not recorded')}</small>${r.fl ? `<small class="flag">${esc(r.fl.join('; '))}</small>` : ''}</span><span class="row-score"><b>${r.f.toFixed(1)}</b><small>${r.b}</small></span></button>`).join('') +
      (shown.length > limit ? `<button type="button" class="button more" id="more">Show more (${shown.length - limit} left)</button>` : '');
    if (!more) $('side').scrollTop = 0;
  }
  $('list').onclick = e => { if (e.target.id === 'more') { limit += 200; return drawList(true); } const b = e.target.closest('.row'); if (b) openCard(shown[+b.dataset.i], true); };

  // ---------- scorecard ----------
  function marksTable(r) {
    const items = D.items[r.k === 't' ? 'tank' : 'anicut'];
    let last = ''; const PN = { P1: 'Pillar 1', P2: 'Pillar 2.1', P22: 'Pillar 2.2', P3: 'Pillar 3', P4: 'Pillar 4' };
    const crit = items.map((it, i) => { const [raw, max, ans] = r.it[i]; const h = it[1] !== last ? `<tr class="ph"><td colspan="3">${PN[last = it[1]]}</td></tr>` : ''; return `${h}<tr><td>${esc(it[2])}<small>${esc(ans === '' || ans == null ? 'not answered' : String(ans).replace(/_/g, ' '))}</small></td><td>${+raw.toFixed(1)}</td><td>${+max.toFixed(1)}</td></tr>`; }).join('');
    return `<details><summary>Marks for each criterion</summary><table><thead><tr><th>Criterion and answer</th><th>Marks</th><th>Max</th></tr></thead><tbody>${crit}</tbody></table></details>`;
  }
  let backTo = 0;
  function openCard(r, pan) {
    if (!$('listView').hidden) backTo = $('side').scrollTop;
    const nk = mine.filter(x => x.k === r.k && x.s === r.s && x.d === r.d).sort((x, y) => x.r - y.r);
    const total = D.rows.filter(x => x.k === r.k).length;
    const facts = [['ID', r.no], ['District', r.d], ['DSD', r.s || 'Not recorded'], ['Sub-watershed', r.w ? `${WS[r.w].n} (${r.w})` : 'None at this GPS point'], ['River basin', r.w && WS[r.w].b], ['ASC', r.a], ['GND (from GPS)', r.gi && `${GN[r.gi].n} ${GN[r.gi].no}`], ['GN division recorded', r.gn], ['ASC recorded', r.asc], ['Cascade', r.cas], ['Farmer organisation', r.fo], ['Command area', r.ca != null ? r.ca + ' ac' : ''], ['Farmer families', r.ff], ['Sluices', r.sl], ['Type of control', r.ty], ['Surveyed', r.dt]].filter(x => x[1] != null && x[1] !== '');
    $('cardView').innerHTML = `<button type="button" class="button back" id="back">← Back to list</button> <button type="button" class="button button-main" id="toPage">Open full page →</button>
      <h2>${esc(r.n)}</h2><p class="hint">${KIND[r.k]}</p>
      <div class="score"><b>${r.f.toFixed(1)}</b><div><span class="chip" style="background:${BAND[r.b][1]}">${r.b} ${BAND[r.b][0]}</span><small>${r.s ? `Rank ${nk.indexOf(r) + 1} of ${nk.length} in ${esc(r.s)} · ` : ''}${r.r} of ${total} in the register</small></div></div>
      ${r.fl ? `<p class="flag">Safety: ${esc(r.fl.join('; '))}</p>` : ''}
      ${PIL[r.k].map((l, i) => `<div class="pil"><span>${l}</span><i><b style="width:${r.u[i]}%"></b></i><span>${r.u[i]}%</span></div>`).join('')}
      <section class="photos" id="photos"></section>
      <dl>${facts.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
      ${r.ck ? `<div class="checks"><b>Check this record</b><ul>${r.ck.map(c => `<li>${esc(c)}</li>`).join('')}</ul></div>` : ''}
      ${r.g ? `<p><a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${r.g[0]},${r.g[1]}">Open in Google Maps</a></p>` : ''}
      ${marksTable(r)}`;
    $('listView').hidden = true; $('cardView').hidden = false; $('side').scrollTop = 0; $('back').onclick = closeCard; $('toPage').onclick = () => goPage(r); if (pop) map.closePopup(pop);
    window.GCF_PHOTOS.show($('photos'), r, D.rows, dkey);
    if (sel) sel.remove();
    if (r.g) { sel = L.circleMarker(r.g, { radius: 13, color: '#1a5fb4', weight: 3, fill: false, interactive: false }).addTo(map); if (pan) map.setView(r.g, Math.max(map.getZoom(), 13), { animate: false }); }
  }
  // ---------- click on a point: popup, then the full page (js/detail.js) ----------
  const ctx = {
    BAND, photoN: r => photoN.get(r.id) || 0, gnd: r => r.gi ? GN[r.gi].n : '', ws: r => r.w ? `${WS[r.w].n} (${WS[r.w].b})` : '',
    total: r => D.rows.filter(x => x.k === r.k).length, marks: marksTable,
    rank: r => { if (!r.s) return ''; const l = mine.filter(x => x.k === r.k && x.s === r.s && x.d === r.d).sort((x, y) => x.r - y.r); return `, ${l.indexOf(r) + 1} of ${l.length} in ${esc(r.s)}`; },
    base: () => { const b = $('basemap').value; return b === 'none' ? null : L.tileLayer(bases[b]._url, bases[b].options); },
    neighbours: r => mine.filter(x => x !== r && x.g && Math.abs(x.g[0] - r.g[0]) < 0.05 && Math.abs(x.g[1] - r.g[1]) < 0.05),
    photos: (el, r) => window.GCF_PHOTOS.gallery(el, r, D.rows, dkey), back: () => { location.hash = '#/'; }, go: r => goPage(r)
  };
  function openPopup(r) {
    closeCard();
    const i = shown.indexOf(r); if (i >= limit) { limit = i + 50; drawList(true); }
    document.querySelectorAll('.row.on').forEach(x => x.classList.remove('on'));
    const row = document.querySelector(`.row[data-id="${r.id}"]`); if (row) { row.classList.add('on'); if (matchMedia('(min-width: 861px)').matches) row.scrollIntoView({ block: 'nearest' }); }
    const box = document.createElement('div');
    const fill = () => { box.innerHTML = window.GCF_DETAIL.popup(r, ctx); box.querySelector('[data-page]').onclick = () => goPage(r); const ph = box.querySelector('.pp-ph'); if (ph) window.GCF_PHOTOS.first(ph, r, D.rows, dkey); };
    fill();
    const p = L.popup({ maxWidth: 280, minWidth: 250, offset: [0, -4], autoPanPaddingTopLeft: [50, 56], autoPanPaddingBottomRight: [12, 12] }).setLatLng(r.g).setContent(box).openOn(map); pop = p;
    const ring = sel = L.circleMarker(r.g, { radius: 15, color: '#1a5fb4', weight: 3, fill: false, interactive: false }).addTo(map);
    p.on('remove', () => { ring.remove(); if (sel === ring) sel = null; if (pop === p) pop = null; document.querySelectorAll('.row.on').forEach(x => { if (x.dataset.id === r.id) x.classList.remove('on'); }); });
    if (!window.GCF_DETAILS) window.GCF_DETAIL.load().then(() => { fill(); p.update(); }).catch(e => { box.querySelector('p').textContent = e.message; });
  }
  // the page has its own address (#/tank/ID or #/anicut/ID), so the Back button and shared links work
  const slug = r => `#/${r.k === 't' ? 'tank' : 'anicut'}/${encodeURIComponent(r.no)}${mine.filter(x => x.k === r.k && x.no === r.no).length > 1 ? '~' + r.id.slice(0, 8) : ''}`;
  function goPage(r) { if (location.hash === slug(r)) route(); else location.hash = slug(r); }
  async function route() {
    if (!D || !map) return;
    const m = /^#\/(tank|anicut)\/([^~]+)(?:~(\w+))?$/.exec(location.hash), r = m && mine.find(x => x.k === m[1][0] && x.no === decodeURIComponent(m[2]) && (!m[3] || x.id.startsWith(m[3])));
    if (!r) { if (!$('page').hidden) { window.GCF_DETAIL.close(); $('page').hidden = true; $('page').innerHTML = ''; $('app').hidden = false; document.body.classList.remove('on-page'); map.invalidateSize(); } return; }
    try { await window.GCF_DETAIL.load(); } catch (e) { alert(e.message); return; }
    $('app').hidden = true; $('page').hidden = false; document.body.classList.add('on-page'); window.GCF_DETAIL.page($('page'), r, { ...ctx, list: shown.includes(r) ? shown : mine.filter(x => x.k === r.k).sort((x, y) => x.r - y.r) }); window.scrollTo(0, 0);
  }
  addEventListener('hashchange', route);
  addEventListener('keydown', e => {
    if ($('page').hidden || document.querySelector('dialog[open]') || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || (e.target.closest && e.target.closest('.leaflet-container'))) return;
    if (e.key === 'Escape') location.hash = '#/';
    const b = { ArrowLeft: '-1', ArrowRight: '1' }[e.key]; if (b) $('page').querySelector(`[data-go="${b}"]`).click();
  });

  // ---------- Data Catalog (js/catalog.js makes the files) ----------
  const catKinds = () => ['t', 'a'].filter(k => $(k === 't' ? 'catT' : 'catA').checked), catFrom = () => { const k = catKinds(); return k.length ? mine.filter(r => k.includes(r.k)) : mine; };
  const catIds = ['catDistrict', 'catSub', 'catDSD', 'catASC', 'catGND']; let catPhotos = null, catRun = null;
  const mb = n => n < 1e6 ? 'under 1 MB' : `about ${Math.round(n / 1e6)} MB`;
  function catRows() { const k = catKinds(); return rowsFor(...catIds.map(val)).filter(r => k.includes(r.k)); }
  function catArea() { const [d, b, s, a, g] = catIds.map(val); return [d, b && (WS[b] ? WS[b].n : 'Not in any sub-watershed'), s && s + ' DSD', a && (a === NONE ? 'ASC not given' : a + ' ASC'), g && (GN[g] ? GN[g].n + ' GND' : 'GND not known')].filter(Boolean); }
  function catShow() {
    if (catRun) return;
    const k = catKinds(), rows = catRows(), t = rows.filter(r => r.k === 't').length, n = catPhotos ? rows.reduce((l, r) => l.concat(catPhotos.get(r.id) || []), []) : [], size = n.reduce((x, p) => x + p.size, 0);
    $('catPhotos').disabled = !catPhotos;
    $('catPhotoN').textContent = catPhotos ? `(${n.length}${n.length ? ', ' + mb(size) : ''})` : catPhotos === null ? '(loading the list…)' : '(the photo list could not be loaded from GitHub)';
    $('catGo').disabled = !rows.length && !$('catLayers').checked || (catPhotos === null && $('catPhotos').checked && !!rows.length);
    $('catSum').innerHTML = !k.length ? ($('catLayers').checked ? 'Boundaries only. Tick Minor tanks or Anicuts to add their data.' : 'Tick Minor tanks, Anicuts or both.') : !rows.length ? `Nothing was surveyed in this area. ${$('catLayers').checked ? 'Only its boundaries will be downloaded.' : 'Choose another area.'}` :
      `<b>${[k.includes('t') && `${t} minor tank${t === 1 ? '' : 's'}`, k.includes('a') && `${rows.length - t} anicut${rows.length - t === 1 ? '' : 's'}`].filter(Boolean).join(' and ')}</b> in ${esc(catArea().join(' › ') || 'all districts')}` + ($('catPhotos').checked && size > 1.5e8 ? '<br>This is a large download. It may take several minutes; keep this page open.' : '');
  }
  function catFill(w) { $('catMsg').textContent = ''; fillFilters(w, 'cat', catFrom()); catShow(); }
  function catOpen() {
    $('catT').checked = $('showT').checked; $('catA').checked = $('showA').checked; $('catMsg').textContent = '';
    catFill({ d: val('selDistrict'), b: val('selSub'), s: val('selDSD'), a: val('selASC'), g: val('selGND') }); $('catalog').showModal();
    if (!catPhotos) { catPhotos = null; catShow(); window.GCF_PHOTOS.all(D.rows, dkey).then(m => { catPhotos = m; }, () => { catPhotos = false; }).then(catShow); }
  }
  function catLayers() {
    const [d, b, s, a, g] = catIds.map(val), inA = areas.filter(x => (!d || x.d === d) && (!s || x.s === s) && (!b || b === NONE || x.w.includes(b))), key2 = x => x.d + '|' + x.s, ok = new Set(inA.map(key2)), inMat = p => ok.has(DASC + '|' + p.s);
    const ws = new Set(b && b !== NONE ? [b] : inA.flatMap(x => x.w)), out = {}, put2 = (n, src, f, pr) => { const l = src.features.filter(x => f(x.properties)); if (l.length) out[n] = { type: 'FeatureCollection', features: l.map(x => ({ type: 'Feature', properties: pr(x.properties), geometry: x.geometry })) }; };
    put2('Districts', D.dist, p => inA.some(x => x.d === p.d), p => ({ District: p.d }));
    put2('Sub-watersheds', D.sub, p => ws.has(p.id), p => ({ SubWS_ID: p.id, SubWS_Name: p.n, Basin_Name: p.b, Area_km2: p.a }));
    put2('DSDs', D.dsd, p => ok.has(key2(p)), p => ({ District: p.d, DSD: p.s }));
    put2('ASCs', D.asc, p => inMat(p) && (!a || p.n === a) && (!b || b === NONE || p.w.includes(b)), p => ({ District: DASC, DSD: p.s, ASC: p.n }));
    put2('GNDs', D.gnd, p => inMat(p) && (!a || (p.a || NONE) === a) && (!g || String(p.id) === g) && (!b || b === NONE || p.w.includes(b)), p => ({ District: DASC, DSD: p.s, ASC: p.a, GND: p.n, GND_No: p.no }));
    return out;
  }
  async function download(job, tell) {
    if (catRun) return; catRun = new AbortController();
    try { const r = await window.GCF_CATALOG.build(job, { ...ctx, items: k => D.items[k === 't' ? 'tank' : 'anicut'] }, tell, catRun.signal); window.GCF_CATALOG.save(r.blob, r.file); return r; } finally { catRun = null; }
  }
  $('catOpen').onclick = catOpen;
  $('catClose').onclick = () => $('catalog').close();
  $('catalog').oncancel = e => { if (catRun) e.preventDefault(); };
  ['catT', 'catA'].forEach(i => { $(i).onchange = () => catFill(); }); ['catPhotos', 'catLayers'].forEach(i => { $(i).onchange = catShow; });
  $('catDistrict').onchange = () => catFill({ b: '', s: '', a: '', g: '' }); $('catSub').onchange = () => catFill(); $('catGND').onchange = () => catFill(); $('catASC').onchange = () => catFill({ g: '' });
  $('catDSD').onchange = () => { const s = val('catDSD'), d = val('catDistrict') || (s ? areas.find(x => x.s === s).d : ''); catFill({ d, s, a: '', g: '' }); };
  $('catGo').onclick = async () => {
    const rows = catRows(), k = catKinds(), area = catArea(), set = $('catalog').querySelectorAll('fieldset'), bar = $('catBar');
    set.forEach(x => { x.disabled = true; }); $('catGo').disabled = $('catClose').disabled = true; $('catStop').hidden = bar.hidden = false; bar.value = 0;
    try {
      const r = await download({ rows, photos: $('catPhotos').checked && catPhotos ? new Map(rows.map(x => [x.id, catPhotos.get(x.id) || []])) : null, layers: $('catLayers').checked ? catLayers() : null,
        root: [...(area.length ? area : ['All districts']), !rows.length ? 'Boundaries' : k.length === 2 ? 'Tanks and Anicuts' : k[0] === 't' ? 'Tanks' : 'Anicuts'].join(' - '),
        about: [`Area: ${area.join(' > ') || 'All districts'}`, `Selected: ${k.map(x => KIND[x] + 's').join(' and ') || 'boundaries only'}`] }, (f, t) => { bar.value = f; $('catMsg').textContent = `${Math.floor(f * 100)}% · ${t}`; });
      $('catMsg').textContent = `Downloaded: ${r.file} (${mb(r.blob.size)})` + (r.missing ? `. ${r.missing} photos could not be downloaded; they are listed in README.txt.` : '');
    } catch (e) { $('catMsg').textContent = e.name === 'AbortError' ? 'The download was stopped.' : 'The download did not finish: ' + e.message; }
    set.forEach(x => { x.disabled = false; }); $('catClose').disabled = false; $('catStop').hidden = bar.hidden = true; catShow();
  };
  $('catStop').onclick = () => { if (catRun) catRun.abort(); };
  // one tank or anicut, from its page
  ctx.download = async (r, tell) => {
    let p = null; try { p = await window.GCF_PHOTOS.all(D.rows, dkey); } catch { /* data without photos */ }
    return download({ rows: [r], photos: p && new Map([[r.id, p.get(r.id) || []]]), root: `${KIND[r.k]} ${r.no} ${r.n}`, about: [`${KIND[r.k]} ${r.no}: ${r.n}`, ...(p ? [] : ['The photo list could not be loaded, so photos are missing.'])] }, tell);
  };

  function closeCard() { if (sel) { sel.remove(); sel = null; } if ($('cardView').hidden) return; $('cardView').hidden = true; $('listView').hidden = false; $('side').scrollTop = backTo; }

  // ---------- map ----------
  // map symbols: the same drawings as in the list and the toolbar (ICON)
  // The size follows the command area, as in the Matale Anicut Web GIS, and is smaller when zoomed out. Kept inside the radius: Leaflet clears only that box when it redraws.
  const pointSize = r => $('sizeCa').checked ? 6.5 + 6 * Math.sqrt(Math.min(parseFloat(r.ca) || 0, 150) / 150) : 8.5;
  const symbol = k => { const all = new Path2D(ICON[k].water + ICON[k].wall), water = new Path2D(ICON[k].water), wall = new Path2D(ICON[k].wall);
    return L.CircleMarker.extend({
      _project() { const z = this._map.getZoom(); this._radius = this.options.size * (z <= 9 ? 0.72 : z <= 11 ? 0.88 : 1.1); L.CircleMarker.prototype._project.call(this); },
      _updatePath() {
        const r = this._renderer, c = r._ctx, p = this._point, u = this._radius; if (!r._drawing || this._empty()) return;
        c.save(); c.translate(p.x, p.y); c.scale(u, u); c.globalAlpha = 1; c.lineJoin = 'round';
        c.strokeStyle = '#fff'; c.lineWidth = 3 / u; c.stroke(all);
        c.fillStyle = this.options.fillColor; c.fill(water); c.fillStyle = DARK; c.fill(wall); c.restore();
      }
    }); };
  const Tank = symbol('t'), Anicut = symbol('a');
  function initMap() {
    map = L.map('map', { zoomControl: true }).setView([7.75, 80.7], 9); map.createPane('dots').style.zIndex = 410; renderer = L.canvas({ padding: 0.3, pane: 'dots' });
    // openstreetmap.org refuses a page opened as a file from the computer (it has no web address), so there the OpenStreetMap option uses the humanitarian style served by OpenStreetMap France
    const isFile = location.protocol === 'file:', OSM = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';
    bases = { esri: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 16, maxZoom: 19, attribution: 'Street map © Esri and its data providers' }), osm: isFile ? L.tileLayer('https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png', { maxNativeZoom: 17, maxZoom: 19, attribution: OSM + ', style: HOT, hosted by OSM France' }) : L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: OSM }), sat: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 18, attribution: 'Imagery © Esri' }) };
    $('basemap').value = 'osm'; curBase = bases.osm.addTo(map);
    Object.values(bases).forEach(l => l.on('tileerror', () => { $('baseMsg').hidden = false; }).on('tileload', () => { $('baseMsg').hidden = true; })); map.attributionControl.addAttribution('Boundary layers: GCF Knuckles project');
    $('basemap').onchange = e => { $('baseMsg').hidden = true; if (curBase) curBase.remove(); curBase = bases[e.target.value]; if (curBase) curBase.addTo(map).bringToBack(); };
    L.control.scale({ imperial: false }).addTo(map); gpsControl();
    map.createPane('ws').style.zIndex = 390; map.getPane('ws').style.pointerEvents = 'none'; names = L.layerGroup().addTo(map);
    subLayer = L.geoJSON(D.sub, { interactive: false, pane: 'ws' });
    dsdLayer = L.geoJSON({ type: 'FeatureCollection', features: D.dsd.features.filter(f => areas.includes(f.properties)) }, { interactive: false }).addTo(map);
    map.createPane('gnd').style.zIndex = 395; map.getPane('gnd').style.pointerEvents = 'none';
    gndLayer = L.geoJSON(D.gnd, { interactive: false, pane: 'gnd' });
    gndLines = L.geoJSON(null, { interactive: false, pane: 'gnd', style: { color: '#ee8a3c', weight: 1.6, opacity: 1, dashArray: '5 3', lineCap: 'butt', fill: false } });   // same look as .ln-g in gcf.css
    ascLayer = L.geoJSON(D.asc, { interactive: false, pane: 'gnd' });
    // district outline: black dashes over a white line, so it reads on both the street map and the satellite image
    map.createPane('dist').style.zIndex = 405; map.getPane('dist').style.pointerEvents = 'none';
    const mineD = { type: 'FeatureCollection', features: D.dist.features.filter(f => areas.some(a => a.d === f.properties.d)) };
    distLayer = [['#ffffff', 5, null], ['#000000', 3, '7 7']].map(([color, weight, dashArray]) => L.geoJSON(mineD, { interactive: false, pane: 'dist', style: { color, weight, dashArray, lineCap: 'butt', fill: false } }).addTo(map));
    // the dots' canvas covers the map, so DSDs are found from the mouse position instead of by their own events
    const inRing = (x, y, g) => { let c = false; for (let i = 0, j = g.length - 1; i < g.length; j = i++) { const [a, b] = g[i], [p, q] = g[j]; if ((b > y) !== (q > y) && x < (p - a) * (y - b) / (q - b) + a) c = !c; } return c; };
    const feats = D.dsd.features.filter(f => areas.includes(f.properties)), polys = g => g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    const at = (l, ll) => { const f = l.find(f => polys(f.geometry).some(q => inRing(ll.lng, ll.lat, q[0]) && !q.slice(1).some(h => inRing(ll.lng, ll.lat, h)))); return f && f.properties; };
    const dsdAt = ll => at(feats, ll), gndAt = ll => at(D.gnd.features.filter(f => f.properties.s === val('selDSD')), ll);
    map.on('click', e => { const a = dsdAt(e.latlng); if (!a || ($('selDSD').value === a.s && $('selDistrict').value === a.d)) return; pickDSD(a.s, a.d); });
    const tip = L.tooltip({ direction: 'right', offset: [12, 0] }); let tipFor = null;
    map.on('mousemove', e => {
      const a = dsdAt(e.latlng), g = a && a.s === val('selDSD') && $('showG').checked && gndAt(e.latlng);
      const t = g ? `${g.n} ${g.no} (${g.a ? g.a + ' ASC' : 'ASC not given'})` : a && a.s !== val('selDSD') ? a.s : '';
      if (!t) { tip.remove(); tipFor = null; return; }
      tip.setLatLng(e.latlng); if (tipFor !== t) { tip.setContent(esc(t)); tipFor = t; } if (!map.hasLayer(tip)) tip.addTo(map);
    });
    map.on('zoomend', declutter);
    map.on('mouseout', () => { tip.remove(); tipFor = null; });
    dots = L.layerGroup().addTo(map);
    $('legend').innerHTML = `<span>${mk('t')}Tank</span><span>${mk('a')}Anicut</span>` + '<span><i class="ln ln-t"></i>District</span><span><i class="ln ln-d"></i>DSD</span><span><i class="ln ln-w"></i>Sub-watershed</span><span><i class="ln ln-a"></i>ASC</span><span><i class="ln ln-g"></i>GND</span>';
    new ResizeObserver(() => map.invalidateSize()).observe($('map'));
  }
  // GPS button under the zoom buttons: shows where the user is and follows them. Moving the map away stops the following, not the dot;
  // the next click goes back to the dot, and a click while following switches GPS off. The position stays in the browser.
  function gpsControl() {
    map.createPane('me').style.zIndex = 420; map.getPane('me').style.pointerEvents = 'none';
    const c = L.control({ position: 'topleft' }); let btn, note, on = false, follow = false, me = null, dot = null, ring = null, timer;
    const say = (t, stay) => { clearTimeout(timer); note.textContent = t; note.hidden = !t; if (t && !stay) timer = setTimeout(() => { note.hidden = true; }, 7000); };
    const show = () => {
      btn.className = on ? (me ? (follow ? 'on' : 'seen') : 'wait') : ''; btn.setAttribute('aria-pressed', on);
      btn.title = !on ? 'Show my location' : me && !follow ? 'Go back to my location' : 'Turn off my location'; btn.setAttribute('aria-label', btn.title);
    };
    const stop = () => { map.stopLocate(); on = follow = false; me = null; if (dot) { dot.remove(); ring.remove(); dot = ring = null; } show(); };
    const centre = () => map.setView(me, Math.max(map.getZoom(), 15), { animate: false });
    c.onAdd = () => {
      const box = L.DomUtil.create('div', 'leaflet-bar gps');
      box.innerHTML = '<button type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6.5"/><circle class="in" cx="12" cy="12" r="2.6"/><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4"/></svg></button><p role="status" hidden></p>';
      [btn, note] = box.children; L.DomEvent.disableClickPropagation(box); show();
      btn.onclick = () => {
        if (on && me && !follow) { follow = true; centre(); show(); return; }
        if (on) { stop(); say(''); return; }
        if (!navigator.geolocation || !window.isSecureContext) { say('Location works only when the dashboard is opened from an https:// address.'); return; }
        on = follow = true; show(); say('Finding your location…', true);
        map.locate({ watch: true, enableHighAccuracy: true, timeout: 20000, maximumAge: 5000 });
      };
      return box;
    };
    c.addTo(map);
    map.on('locationfound', e => {
      if (!on) return;
      const first = !me; me = e.latlng;
      if (!dot) {
        ring = L.circle(me, { radius: e.accuracy, pane: 'me', interactive: false, color: '#1a73e8', weight: 1, fillOpacity: .12 }).addTo(map);
        dot = L.marker(me, { pane: 'me', interactive: false, keyboard: false, icon: L.divIcon({ className: 'gps-dot', iconSize: [18, 18] }) }).addTo(map);
      }
      dot.setLatLng(me); ring.setLatLng(me).setRadius(e.accuracy);
      if (first) say(`Your location, accurate to about ${Math.round(e.accuracy).toLocaleString('en-GB')} m`); else if (note.textContent.startsWith('No GPS')) say('');
      if (follow) { if (first) centre(); else map.panTo(me, { animate: false }); }
      show();
    });
    map.on('locationerror', e => {
      if (!on) return;
      if (e.code === 1) { stop(); say('Location is blocked. Allow location for this site in the browser settings, then try again.'); }
      else say('No GPS signal yet. Check that location is switched on in your device. Still trying…', true);
    });
    map.on('dragstart', () => { if (follow) { follow = false; show(); } });
    map.on('moveend', () => { if (follow && me && map.latLngToContainerPoint(me).distanceTo(map.getSize().divideBy(2)) > 60) { follow = false; show(); } });   // the map went to a scheme or an area
  }
  // priority legend with counts: click a class to hide or show it, on the map and in the list
  function drawLegend(n) {
    $('prio').hidden = !$('showT').checked && !$('showA').checked;
    $('prio').innerHTML = '<h3>Priority</h3>' + Object.entries(BAND).map(([k, [l, c]]) => `<button type="button" data-b="${k}" aria-pressed="${!hidden.has(k)}" title="Click to hide or show"><i style="background:${c}"></i><span>${k} ${l}</span><b>${n[k] || 0}</b></button>`).join('') + (hidden.size ? '<button type="button" class="all" data-b="">Show all</button>' : '');
  }
  $('prio').onclick = e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.b; if (!k) hidden.clear(); else if (!hidden.delete(k)) hidden.add(k); refresh(); };
  // names that would cover another name are hidden until there is room for them
  function declutter() {
    const kept = [];
    names.eachLayer(l => { const el = l.getElement(); if (!el) return; el.style.visibility = ''; const r = el.getBoundingClientRect();
      if (kept.some(k => r.left < k.right && r.right > k.left && r.top < k.bottom && r.bottom > k.top)) el.style.visibility = 'hidden'; else kept.push(r); });
  }
  // GND outlines as lines, each shared edge once: drawn twice, the dashes of one GND would fill the gaps of the next
  function edges(feats) {
    const seen = new Set(), lines = [];
    feats.forEach(({ geometry: q }) => (q.type === 'Polygon' ? [q.coordinates] : q.coordinates).flat().forEach(r => {
      let run = null;
      for (let i = 1; i < r.length; i++) {
        const k = [r[i - 1].join(), r[i].join()].sort().join('|');
        if (seen.has(k)) { run = null; continue; }
        seen.add(k); if (run) run.push(r[i]); else lines.push(run = [r[i - 1], r[i]]);
      }
    }));
    return { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: lines } };
  }
  function drawMap(zoom, area) {
    if (pop) map.closePopup(pop);
    const d = val('selDistrict'), s = val('selDSD'), b = val('selSub'), a = val('selASC'), g = val('selGND'), B = {};
    const grow = (k, l) => { (B[k] = B[k] || L.latLngBounds([])).extend(l.getBounds()); };
    const label = (at, t, c) => L.tooltip({ permanent: true, direction: 'center', className: 'ws-name ' + c, offset: [0, 0] }).setLatLng(at).setContent(esc(t)).addTo(names);
    names.clearLayers();
    dsdLayer.eachLayer(l => { const p = l.feature.properties, on = (!d || p.d === d) && (!s || p.s === s) && (!b || s || b === NONE || p.w.includes(b)); l.setStyle({ color: '#7b4a1e', weight: on ? (s ? 3 : 1.6) : 0.6, opacity: on ? 0.95 : 0.35, fillColor: '#7b4a1e', fillOpacity: on && !s ? (d ? 0.14 : 0.05) : 0 }); if (on) grow(s ? 'dsd' : 'area', l); });
    // ASC and GND outlines, once a DSD is chosen
    if ($('showG').checked && s) {
      gndLayer.addTo(map); gndLines.addTo(map); ascLayer.addTo(map); const onG = [];
      gndLayer.eachLayer(l => { const p = l.feature.properties, on = p.s === s && (!a || (p.a || NONE) === a || String(p.id) === g), me = String(p.id) === g; l.setStyle({ color: '#0b6b3a', weight: me ? 3.5 : 0, opacity: me ? 0.95 : 0, fillColor: '#0b6b3a', fillOpacity: me ? 0.18 : 0 }); if (on && !me) onG.push(l.feature); if (on && a && (!g || me)) label(p.l, p.n, 'gnd-name'); });
      gndLines.clearLayers(); gndLines.addData(edges(onG)).bringToBack();
      ascLayer.eachLayer(l => { const p = l.feature.properties, on = p.s === s && (!a || p.n === a); l.setStyle({ color: '#1a5fb4', weight: on ? (a ? 3.5 : 2.4) : 0, opacity: on ? 1 : 0, fill: false }); if (on && !a) label(p.l, p.n + ' ASC', 'asc-name'); });
    } else { gndLayer.remove(); gndLines.remove(); ascLayer.remove(); }
    // sub-watersheds: the chosen one, or those of the chosen DSD or district
    if ($('showW').checked) {
      const A = s && areas.find(x => x.s === s && (!d || x.d === d)), ids = new Set(A ? [...A.w, ...mine.filter(r => r.s === s && r.w).map(r => r.w)] : areas.filter(x => !d || x.d === d).flatMap(x => x.w)); subLayer.addTo(map);
      subLayer.eachLayer(l => { const i = l.feature.properties.id, on = b ? b === i : ids.has(i); l.setStyle({ color: '#e0218a', weight: on ? (b ? 3 : 1.6) : 0, opacity: on ? 0.95 : 0, fillColor: '#e0218a', fillOpacity: on && b && !a ? 0.1 : 0 }); });
      if (A && !a) A.w.forEach((i, k) => { if (!b || b === i) label(A.l[k], WS[i].n, ''); });
    } else subLayer.remove();
    subLayer.eachLayer(l => { if (l.feature.properties.id === b) grow('sub', l); });
    ascLayer.eachLayer(l => { if (a && l.feature.properties.n === a && l.feature.properties.s === s) grow('asc', l); });
    gndLayer.eachLayer(l => { if (String(l.feature.properties.id) === g) grow('gnd', l); });
    // nothing chosen: zoom to the surveyed points, not to districts without any
    if (!d && !b && !s) { const g0 = area.filter(r => r.g).map(r => r.g); if (g0.length) B.area = L.latLngBounds(g0); }
    const bounds = B.gnd || B.asc || B.dsd || B.sub || B.area || L.latLngBounds([]);
    distLayer.forEach(g => g.eachLayer(l => l.setStyle({ opacity: !d || l.feature.properties.d === d ? 1 : 0.25 })));
    dots.clearLayers();
    shown.slice().reverse().forEach(r => { if (!r.g) return; const o = { renderer, size: pointSize(r), radius: 8, color: '#fff', weight: 2, fillColor: BAND[r.b][1], fillOpacity: 0.95 };
      new (r.k === 't' ? Tank : Anicut)(r.g, o).bindTooltip(() => `${esc(r.n)}${cam(r)} · ${r.f.toFixed(1)}`).on('click', e => { L.DomEvent.stop(e); openPopup(r); }).addTo(dots); });
    if (zoom && bounds.isValid()) map.fitBounds(bounds, { padding: [18, 18], maxZoom: 15, animate: false });
    declutter();
  }
})();
