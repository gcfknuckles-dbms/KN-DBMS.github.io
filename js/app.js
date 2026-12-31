/** Dashboard: account areas -> District > Sub-watershed > DSD > ASC > GND filter -> map, ranked list, scorecard. */
(function () {
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const key = v => String(v ?? '').toLowerCase().replace(/[^a-z]/g, '');
  const BAND = { P1: ['Critical', '#b42318'], P2: ['High', '#d9730d'], P3: ['Medium', '#c9a227'], P4: ['Low', '#6b8f8a'] };
  const KIND = { t: 'Minor tank', a: 'Anicut' };
  const PIL = { t: ['Dam safety', 'Operations', 'Benefit', 'Urgency and maintenance'], a: ['Headworks safety', 'Operational', 'Benefit', 'Urgency'] };
  // other spellings that may be stored in the access table
  const ALIAS = { laggalapallegama: 'laggala', ambangangakorale: 'ambanganga', ambanga: 'ambanganga', hingurakgoda: 'higurakgoda', galenbindunuwewa: 'galenbidunuwewa', centralnuwaragampalatha: 'nuwaragampalathacentral', eastnuwaragampalatha: 'nuwaragampalathaeast' };
  const dkey = v => ALIAS[key(v)] || key(v);
  // camera icon after the name of a scheme that has photos
  let photoN = new Map();
  const cam = r => { const n = photoN.get(r.id); if (!n) return ''; const t = `${n} photo${n === 1 ? '' : 's'}`; return ` <svg class="cam" viewBox="0 0 24 24" role="img" aria-label="${t}"><title>${t}</title><path fill-rule="evenodd" d="M8.5 4 7 6.5H4a2 2 0 0 0-2 2V18a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8.5a2 2 0 0 0-2-2h-3L15.5 4ZM12 8.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9Zm0 2a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z"/></svg>`; };
  let areas = [], WS = {}, GN = {}, ascs = [], gnds = [];

  let D = null, mine = [], shown = [], map, dots, dsdLayer, subLayer, distLayer, ascLayer, gndLayer, gndLines, names, renderer, sel = null, bases, curBase;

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
    const s = document.createElement('script'); s.src = 'data/schemes.js'; s.onload = ok; s.onerror = () => no(new Error('data/schemes.js could not be loaded.')); document.head.append(s);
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
    fillFilters(); refresh(true);
    window.GCF_PHOTOS.counts(D.rows, dkey).then(m => { photoN = m; drawList(true); }).catch(e => console.warn('Photo icons:', e));   // the dashboard works without them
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
  const rowsFor = (d, b, s, a, g) => mine.filter(r => (!d || r.d === d) && (!b || (r.w || NONE) === b) && (!s || r.s === s) && (!a || (r.a || NONE) === a) && (!g || String(r.gi || NONE) === g));
  function fillFilters(w = {}) {
    const cur = { d: val('selDistrict'), b: val('selSub'), s: val('selDSD'), a: val('selASC'), g: val('selGND'), ...w };
    // District
    const ds = uniq(areas.map(a => a.d)).sort(az); let n = tally(mine, r => r.d);
    put('selDistrict', (ds.length > 1 ? '<option value="">All districts</option>' : '') + ds.map(x => opt(x, x, n[x] || 0)).join(''), cur.d);
    const d = val('selDistrict'), inD = areas.filter(a => !d || a.d === d);
    // Sub-watershed
    let rows = rowsFor(d); n = tally(rows, r => r.w || NONE);
    const ws = uniq([...inD.flatMap(a => a.w), ...rows.map(r => r.w).filter(Boolean)]).map(i => WS[i]).sort((x, y) => az(x.n, y.n));
    put('selSub', '<option value="">All sub-watersheds</option>' + groups(ws, x => x.b, x => opt(x.id, x.n, n[x.id] || 0)) + (n[NONE] ? opt(NONE, 'Not in any sub-watershed', n[NONE]) : ''), cur.b);
    const b = val('selSub');
    // DSD
    rows = rowsFor(d, b); n = tally(rows, r => r.d + '|' + r.s);
    const sl = inD.filter(a => !b || a.w.includes(b) || n[a.d + '|' + a.s]).sort((x, y) => az(x.s, y.s)), o = a => opt(a.s, a.s, n[a.d + '|' + a.s] || 0);
    put('selDSD', (areas.length > 1 ? '<option value="">All DSDs</option>' : '') + (d ? sl.map(o).join('') : groups(sl, a => a.d, o)), cur.s);
    const s = val('selDSD');
    // ASC
    const lay = s && areas.some(a => a.s === s && a.d === DASC);
    if (!lay) { put('selASC', `<option value="">${s ? 'No ASC layer here' : 'Select a DSD first'}</option>`); put('selGND', `<option value="">${s ? 'No GND layer here' : 'Select an ASC first'}</option>`); return; }
    rows = rowsFor(d, b, s); n = tally(rows, r => r.a || NONE);
    const al = ascs.filter(a => a.s === s && (!b || a.w.includes(b) || n[a.n])).sort((x, y) => az(x.n, y.n)), noA = gnds.some(g => g.s === s && !g.a && (!b || g.w.includes(b)));
    put('selASC', '<option value="">All ASCs</option>' + al.map(a => opt(a.n, a.n, n[a.n] || 0)).join('') + (n[NONE] || noA ? opt(NONE, 'ASC not given', n[NONE] || 0) : ''), cur.a);
    const a = val('selASC');
    // GND
    if (!a) return put('selGND', '<option value="">Select an ASC first</option>');
    rows = rowsFor(d, b, s, a); n = tally(rows, r => r.gi || NONE);
    const gl = gnds.filter(g => g.s === s && (((g.a || NONE) === a && (!b || g.w.includes(b))) || n[g.id])).sort((x, y) => az(x.n, y.n));
    put('selGND', '<option value="">All GNDs</option>' + gl.map(g => opt(g.id, `${g.n} ${g.no}`, n[g.id] || 0)).join('') + (n[NONE] ? opt(NONE, 'GND not known', n[NONE]) : ''), cur.g);
  }
  // choosing a DSD before a district sets the district too
  function pickDSD(s, d) { d = d || val('selDistrict') || (s ? areas.find(a => a.s === s).d : ''); const w = { d, s, a: '', g: '' }; fillFilters(w); if (s && val('selDSD') !== s) fillFilters({ ...w, b: '' }); refresh(true); }
  const AFTER = { selDistrict: { b: '', s: '', a: '', g: '' }, selSub: {}, selASC: { g: '' }, selGND: {} };
  Object.keys(AFTER).forEach(i => $(i).onchange = () => { const w = { ...AFTER[i] }; if (i === 'selSub') { if (val('selASC') === NONE) w.a = w.g = ''; if (val('selGND') === NONE) w.g = ''; } fillFilters(w); refresh(true); });
  $('selDSD').onchange = () => pickDSD(val('selDSD'));
  $('clearBtn').onclick = () => { $('selBand').value = ''; $('onlyFlag').checked = false; $('search').value = ''; $('showT').checked = $('showA').checked = $('showW').checked = $('showG').checked = true; fillFilters({ d: '', b: '', s: '', a: '', g: '' }); refresh(true); };
  ['showT', 'showA', 'showW', 'showG', 'selBand', 'onlyFlag'].forEach(i => $(i).onchange = () => refresh());
  $('search').oninput = () => refresh();

  function refresh(zoom) {
    const d = val('selDistrict'), b = val('selSub'), s = val('selDSD'), a = val('selASC'), g = val('selGND'), q = val('search').trim().toLowerCase(), bd = val('selBand');
    const area = rowsFor(d, b, s, a, g);
    const nT = area.filter(r => r.k === 't').length, nA = area.length - nT;
    $('nT').textContent = nT; $('nA').textContent = nA;
    shown = area.filter(r => $(r.k === 't' ? 'showT' : 'showA').checked && (!bd || r.b === bd) && (!$('onlyFlag').checked || r.fl) && (!q || `${r.no} ${r.n} ${r.gn || ''} ${r.gi ? GN[r.gi].n : ''}`.toLowerCase().includes(q)))
      .sort((x, y) => y.f - x.f || x.n.localeCompare(y.n));
    $('status').textContent = [d || 'All districts', b && (WS[b] ? WS[b].n : 'Not in any sub-watershed'), s, a && (a === NONE ? 'ASC not given' : a + ' ASC'), g && (GN[g] ? GN[g].n + ' GND' : 'GND not known')].filter(Boolean).join(' › ') + `: ${nT} minor tank${nT === 1 ? '' : 's'}, ${nA} anicut${nA === 1 ? '' : 's'}`;
    // no points on the map until an area is chosen; a search shows its matches from every district
    const points = !!(d || b || s || q); if (!points) $('status').textContent += '. Select a district to show them on the map.';
    closeCard(); drawList(); drawMap(zoom, area, points);
  }

  // ---------- list ----------
  let limit = 100;
  function drawList(more) {
    if (!more) limit = 100;
    const by = { P1: 0, P2: 0, P3: 0, P4: 0 }; shown.forEach(r => by[r.b]++);
    $('bands').innerHTML = Object.entries(BAND).map(([k, [l, c]]) => `<div><b>${by[k]}</b><span><i style="background:${c}"></i>${k} ${l}</span></div>`).join('');
    $('list').innerHTML = (shown.length ? `<p class="hint">${shown.length} schemes, highest priority first</p>` : '<p class="empty">No scheme matches these filters.</p>') +
      shown.slice(0, limit).map((r, i) => `<button type="button" class="row" data-i="${i}"><span class="mk mk-${r.k}" style="--mc:${BAND[r.b][1]}"></span><span class="row-main"><b>${esc(r.n)}${cam(r)}</b><small>${KIND[r.k]} ${esc(r.no)} · ${esc([r.s, r.gi ? GN[r.gi].n : r.gn].filter(Boolean).join(', ') || 'DSD not recorded')}</small>${r.fl ? `<small class="flag">${esc(r.fl.join('; '))}</small>` : ''}</span><span class="row-score"><b>${r.f.toFixed(1)}</b><small>${r.b}</small></span></button>`).join('') +
      (shown.length > limit ? `<button type="button" class="button more" id="more">Show more (${shown.length - limit} left)</button>` : '');
    if (!more) $('side').scrollTop = 0;
  }
  $('list').onclick = e => { if (e.target.id === 'more') { limit += 200; return drawList(true); } const b = e.target.closest('.row'); if (b) openCard(shown[+b.dataset.i], true); };

  // ---------- scorecard ----------
  let backTo = 0;
  function openCard(r, pan) {
    if (!$('listView').hidden) backTo = $('side').scrollTop;
    const items = D.items[r.k === 't' ? 'tank' : 'anicut'], nk = mine.filter(x => x.k === r.k && x.s === r.s && x.d === r.d).sort((x, y) => x.r - y.r);
    const total = D.rows.filter(x => x.k === r.k).length;
    const facts = [['ID', r.no], ['District', r.d], ['DSD', r.s || 'Not recorded'], ['Sub-watershed', r.w ? `${WS[r.w].n} (${r.w})` : 'None at this GPS point'], ['River basin', r.w && WS[r.w].b], ['ASC', r.a], ['GND (from GPS)', r.gi && `${GN[r.gi].n} ${GN[r.gi].no}`], ['GN division recorded', r.gn], ['ASC recorded', r.asc], ['Cascade', r.cas], ['Farmer organisation', r.fo], ['Command area', r.ca != null ? r.ca + ' ac' : ''], ['Farmer families', r.ff], ['Sluices', r.sl], ['Type of control', r.ty], ['Surveyed', r.dt]].filter(x => x[1] != null && x[1] !== '');
    let last = ''; const PN = { P1: 'Pillar 1', P2: 'Pillar 2.1', P22: 'Pillar 2.2', P3: 'Pillar 3', P4: 'Pillar 4' };
    const crit = items.map((it, i) => { const [raw, max, ans] = r.it[i]; const h = it[1] !== last ? `<tr class="ph"><td colspan="3">${PN[last = it[1]]}</td></tr>` : ''; return `${h}<tr><td>${esc(it[2])}<small>${esc(ans === '' || ans == null ? 'not answered' : String(ans).replace(/_/g, ' '))}</small></td><td>${+raw.toFixed(1)}</td><td>${+max.toFixed(1)}</td></tr>`; }).join('');
    $('cardView').innerHTML = `<button type="button" class="button back" id="back">← Back to list</button>
      <h2>${esc(r.n)}</h2><p class="hint">${KIND[r.k]}</p>
      <div class="score"><b>${r.f.toFixed(1)}</b><div><span class="chip" style="background:${BAND[r.b][1]}">${r.b} ${BAND[r.b][0]}</span><small>${r.s ? `Rank ${nk.indexOf(r) + 1} of ${nk.length} in ${esc(r.s)} · ` : ''}${r.r} of ${total} in the register</small></div></div>
      ${r.fl ? `<p class="flag">Safety: ${esc(r.fl.join('; '))}</p>` : ''}
      ${PIL[r.k].map((l, i) => `<div class="pil"><span>${l}</span><i><b style="width:${r.u[i]}%"></b></i><span>${r.u[i]}%</span></div>`).join('')}
      <section class="photos" id="photos"></section>
      <dl>${facts.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
      ${r.ck ? `<div class="checks"><b>Check this record</b><ul>${r.ck.map(c => `<li>${esc(c)}</li>`).join('')}</ul></div>` : ''}
      ${r.g ? `<p><a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${r.g[0]},${r.g[1]}">Open in Google Maps</a></p>` : ''}
      <details><summary>Marks for each criterion</summary><table><thead><tr><th>Criterion and answer</th><th>Marks</th><th>Max</th></tr></thead><tbody>${crit}</tbody></table></details>`;
    $('listView').hidden = true; $('cardView').hidden = false; $('side').scrollTop = 0; $('back').onclick = closeCard;
    window.GCF_PHOTOS.show($('photos'), r, D.rows, dkey);
    if (sel) sel.remove();
    if (r.g) { sel = L.circleMarker(r.g, { radius: 13, color: '#1a5fb4', weight: 3, fill: false, interactive: false }).addTo(map); if (pan) map.setView(r.g, Math.max(map.getZoom(), 13), { animate: false }); }
  }
  function closeCard() { if (sel) { sel.remove(); sel = null; } if ($('cardView').hidden) return; $('cardView').hidden = true; $('listView').hidden = false; $('side').scrollTop = backTo; }

  // ---------- map ----------
  // badges: a tank is a hexagon with a water bowl, an anicut a rounded square with a weir; the fill is the priority colour
  // they shrink when zoomed out, where the picture inside is left out. Drawn in units of the radius and kept inside it: Leaflet clears only that box when it redraws. Same pictures as .mk-t and .mk-a in gcf.css
  const badgeSize = z => z <= 10 ? 5 : z === 11 ? 7 : z === 12 ? 8 : 10;
  const wave = (c, y) => { c.moveTo(-0.5, y); c.quadraticCurveTo(-0.25, y - 0.24, 0, y); c.quadraticCurveTo(0.25, y + 0.24, 0.5, y); };
  const badge = (outline, picture) => L.CircleMarker.extend({
    _project() { this._radius = badgeSize(Math.round(this._map.getZoom())); L.CircleMarker.prototype._project.call(this); },
    _updatePath() {
      const r = this._renderer, c = r._ctx, p = this._point, u = this._radius; if (!r._drawing || this._empty()) return;
      c.save(); c.translate(p.x, p.y); c.scale(u, u); c.beginPath(); outline(c); c.closePath(); c.restore(); r._fillStroke(c, this);
      if (u < 7) return;
      c.save(); c.translate(p.x, p.y); c.scale(u, u); c.globalAlpha = 1; c.fillStyle = c.strokeStyle = '#fff'; c.lineWidth = 0.17; c.lineCap = 'round'; picture(c); c.restore();
    }
  });
  const Tank = badge(c => [[-1, 0], [-0.52, -0.88], [0.52, -0.88], [1, 0], [0.52, 0.88], [-0.52, 0.88]].forEach(([x, y]) => c.lineTo(x, y)),
    c => { c.beginPath(); c.arc(0, 0.02, 0.55, 0, Math.PI); c.fill(); c.beginPath(); wave(c, -0.32); c.stroke(); });
  const Anicut = badge(c => { const h = 0.88, k = 0.3; c.moveTo(0, -h); c.arcTo(h, -h, h, h, k); c.arcTo(h, h, -h, h, k); c.arcTo(-h, h, -h, -h, k); c.arcTo(-h, -h, h, -h, k); },
    c => { c.fillRect(-0.58, -0.46, 1.16, 0.32); c.fillRect(-0.58, -0.2, 0.24, 0.3); c.fillRect(0.34, -0.2, 0.24, 0.3); c.beginPath(); wave(c, 0.42); c.stroke(); });
  function initMap() {
    map = L.map('map', { zoomControl: true }).setView([7.75, 80.7], 9); map.createPane('dots').style.zIndex = 410; renderer = L.canvas({ padding: 0.3, pane: 'dots' });
    bases = { osm: L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' }), sat: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 18, attribution: 'Imagery © Esri' }) };
    curBase = bases.osm.addTo(map); map.attributionControl.addAttribution('Boundary layers: GCF Knuckles project');
    $('basemap').onchange = e => { if (curBase) curBase.remove(); curBase = bases[e.target.value]; if (curBase) curBase.addTo(map).bringToBack(); };
    L.control.scale({ imperial: false }).addTo(map);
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
    $('legend').innerHTML = Object.entries(BAND).map(([k, [l, c]]) => `<span><i style="background:${c}"></i>${k} ${l}</span>`).join('') + '<span><span class="mk mk-t"></span>Tank</span><span><span class="mk mk-a"></span>Anicut</span><span><i class="ln ln-t"></i>District</span><span><i class="ln ln-d"></i>DSD</span><span><i class="ln ln-w"></i>Sub-watershed</span><span><i class="ln ln-a"></i>ASC</span><span><i class="ln ln-g"></i>GND</span>';
    new ResizeObserver(() => map.invalidateSize()).observe($('map'));
  }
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
  function drawMap(zoom, area, points) {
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
    const bounds = B.gnd || B.asc || B.dsd || B.sub || B.area || L.latLngBounds([]);
    distLayer.forEach(g => g.eachLayer(l => l.setStyle({ opacity: !d || l.feature.properties.d === d ? 1 : 0.25 })));
    dots.clearLayers();
    if (points) shown.slice().reverse().forEach(r => { if (!r.g) return; const o = { renderer, radius: 6, color: '#fff', weight: 1, fillColor: BAND[r.b][1], fillOpacity: 0.95 };
      new (r.k === 't' ? Tank : Anicut)(r.g, o).bindTooltip(() => `${esc(r.n)}${cam(r)} · ${r.f.toFixed(1)}`).on('click', e => { L.DomEvent.stop(e); openCard(r); }).addTo(dots); });
    if (zoom && bounds.isValid()) map.fitBounds(bounds, { padding: [18, 18], maxZoom: 15, animate: false });
    declutter();
  }
})();
