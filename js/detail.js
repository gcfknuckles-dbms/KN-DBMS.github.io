/** Map popup and full page of one tank or anicut, after the Matale Anicut Web GIS. Answers come from data/details.js. */
(function () {
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const none = v => v == null || v === '', T = v => none(v) ? null : esc(v), DASH = '<span class="mini">—</span>';
  const KIND = { t: 'Tank', a: 'Anicut' }, ha = v => none(v) ? '—' : esc(v) + ' ac';
  const PIL = { t: ['Dam safety', 'Operations', 'Benefit', 'Urgency and maintenance'], a: ['Headworks safety', 'Operational', 'Benefit', 'Urgency'] };

  // ---------- answers, loaded once after the map is ready ----------
  let loading = null; const recs = new Map();
  const load = () => loading || (loading = window.GCF_DETAILS ? Promise.resolve() : new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'data/details.js'; s.onload = ok; s.onerror = () => { loading = null; s.remove(); no(new Error('data/details.js could not be loaded.')); }; document.head.append(s);
  }));
  function rec(r) {
    if (!recs.has(r.id)) { const D = window.GCF_DETAILS[r.k], a = D.rows[r.id] || [], o = {}; D.cols.forEach((c, i) => { o[c.k] = a[i]; }); recs.set(r.id, o); }
    return recs.get(r.id);
  }

  // ---------- condition chips ----------
  function tone(v) {
    const s = String(v).trim().toLowerCase();
    if (/^(good|normal|clear|well maintained|no (silt|leak|seepage|piping|crack|runnel))/.test(s)) return 'good';
    if (/^(no\b|not |none|n\/a|na$)/.test(s)) return 'none';
    if (/replac|dilapid|heav|medium jungle|steep|poorly|deep/.test(s)) return 'bad';
    if (/repair|mild|shrub|minor|moderate|medium|partial|silted|blocked|damage|insufficient|eroded|jungle|improve/.test(s)) return 'warn';
    return 'neu';
  }
  const chip = v => none(v) ? DASH : `<span class="cond ${tone(v)}">${esc(v)}</span>`, C = v => none(v) ? null : chip(v);
  // number of these six anicut parts recorded as "needs repairs" or "needs replacement" (not a priority ranking)
  const concern = q => ['control_cond', 'gates_cond', 'basin', 'flank_us', 'flank_ds', 'sluice_cond'].filter(k => /^needs?\s+(repair|replace)/i.test(q[k] || '')).length;
  const prio = (r, B) => `<span class="chip" style="background:${B[r.b][1]}">${r.b} ${B[r.b][0]}</span>`;

  // ---------- popup ----------
  function popup(r, x) {
    const q = window.GCF_DETAILS ? rec(r) : null, n = x.photoN(r);
    const own = !q ? '<p class="mini">Loading the details…</p>' : r.k === 'a'
      ? `<div>Command area: <b>${ha(r.ca)}</b> · Floods: <b>${T(q.floods) || '—'}</b></div><div>${T(q.control_type) || '—'}</div><div class="pp-c">Gates ${chip(q.gates_cond)} Basin ${chip(q.basin)}</div>`
      : `<div>Command area: <b>${ha(r.ca)}</b> · Farmer families: <b>${T(q.no_farmer_families) || '—'}</b></div><div>${[T(q.tank_function), T(q.irrigation_condition)].filter(Boolean).join(' · ') || '—'}</div><div class="pp-c">Bund slopes ${chip(q.bund_side_slopes_cond)} Sluice 1 ${chip(q.sluice1_structure)} Spillway ${chip(q.spillway1_structure)}</div>`;
    return `<div class="pp"><b class="pp-n">${esc(r.n)}</b><div class="mini">${KIND[r.k]} ID ${esc(r.no)} · ${esc([r.s, x.gnd(r) || r.gn].filter(Boolean).join(' · '))}</div>
      ${n ? '<div class="pp-ph"></div>' : ''}<div class="pp-p">${prio(r, x.BAND)} Score <b>${r.f.toFixed(1)}</b></div>${own}
      <div class="mini">${r.k === 'a' && q ? `Concern index ${concern(q)}/6 · ` : ''}${n ? `${n} photo${n === 1 ? '' : 's'}` : 'No photos yet'}</div>
      <button type="button" class="button button-main" data-page>Open ${KIND[r.k].toLowerCase()} page →</button></div>`;
  }

  // ---------- full page ----------
  const kv = l => { const h = l.filter(z => z && z[1] != null && z[1] !== ''); return h.length ? `<dl class="kv">${h.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>` : '<p class="mini">Nothing recorded.</p>'; };
  const card = (h, body, right) => `<section class="dcard"><h2>${h}${right ? `<span>${right}</span>` : ''}</h2><div class="bd">${body}</div></section>`;
  const tbl = (head, rows) => `<div class="scrollx"><table class="st"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const note = t => `<p class="dnote">${t}</p>`;
  const pt = v => { const m = /^(-?\d+\.?\d*) (-?\d+\.?\d*)/.exec(v || ''); return m && +m[1] ? [+m[1], +m[2]] : null; };
  const metres = (a, b) => { const t = Math.PI / 180, x = Math.sin((b[0] - a[0]) * t / 2) ** 2 + Math.cos(a[0] * t) * Math.cos(b[0] * t) * Math.sin((b[1] - a[1]) * t / 2) ** 2; return Math.round(12742000 * Math.asin(Math.sqrt(x))); };
  const CAN = [['jungle', 'Jungle growth', 'canal_jungle_growth'], ['bund', 'Canal bund', 'canal_bund_cond'], ['silt', 'Siltation', 'canal_siltation'], ['leak', 'Leakages', 'canal_leakages'], ['gradient', 'Gradient', 'canal_gradient'], ['turnouts', 'Turnouts', 'turnouts_cond'], ['culverts', 'Culverts', 'culverts_cond'], ['regulators', 'Regulators', 'regulators_cond'], ['drops', 'Drop structures', 'drop_structs_cond'], ['crossreg', 'Cross regulators', 'cross_regs_cond'], ['flowmeas', 'Flow-measuring structures', 'flow_meas_cond'], ['drainx', 'Drainage crossings', 'drainage_x_cond'], ['other', 'Other structures', '']];

  function anicut(r, q) {
    const no = /^no/i.test(q.n_sluices || '') ? 0 : parseInt(q.n_sluices, 10) || 0, S = [1, 2, 3, 4].filter(i => i <= no || q[`s${i}_struct`] || q[`s${i}_gate`] || q[`s${i}_ctrl`]);
    const noCanal = /^n/i.test(q.canal || ''), any = q.len_lb || q.len_rb || CAN.some(([k]) => q[k + '_lb'] || q[k + '_rb'] || q[k + '_c']);
    return {
      facts: [['Command area', ha(r.ca)], ['Floods (10 yr)', T(q.floods) || '—'], ['Type of control', T(q.control_type) || '—'], ['Sluices', T(q.n_sluices) || '—'], ['Canal system', /^y/i.test(q.canal || '') ? 'Yes' : noCanal ? 'No' : 'Not recorded'], ['Concern index', concern(q) + ' / 6']],
      alt: q.alt, id: [['ARPA division', T(q.arpa)], ['Access', T(q.access)], ['Date', T(q.date)]],
      cards: [
        ['Anicut headworks', kv([['Type of control', T(q.control_type)], ['Control mechanism', C(q.control_cond)], ['Anicut gates', C(q.gates_cond)], ['Gate operating mechanism', T(q.gate_op)], ['Gear box', C(q.gearbox)], ['Stilling basin', C(q.basin)], ['Flank bunds, upstream', C(q.flank_us)], ['Flank bunds, downstream', C(q.flank_ds)], ['Other special matters', T(q.special)]])],
        ['Sluices', S.length ? tbl(['No.', 'Structure', 'Gate', 'Gate controls'], S.map(i => [`<b>${i}</b>`, chip(q[`s${i}_struct`]), chip(q[`s${i}_gate`]), chip(q[`s${i}_ctrl`])])) : note(none(q.n_sluices) ? 'No sluice information recorded.' : 'No sluices were recorded for this anicut.'), C(q.sluice_cond)],
        ['Flood history', kv([['Number of floods (past 10 yrs)', T(q.floods)], ['Damage caused', T(q.flood_damage)], ['Maximum flood level', T(q.max_flood)], ['Times completely emptied', T(q.emptied)], ['Times spilled', T(q.spilled)], ['Spill duration (days)', T(q.spill_days)], ['Max water depth (m)', T(q.depth_max)], ['FSL (MSL)', T(q.fsl)], ['Observed non-spilling max level', T(q.obs_wl)], ['Water surface area (acres)', T(q.water_area)]])],
        ['Canal system', (noCanal ? note('No canal system recorded.') : '') + (any ? tbl(['', 'Left bank', 'Right bank', 'Centre'], [['Length (m)', T(q.len_lb) || DASH, T(q.len_rb) || DASH, DASH], ...CAN.map(([k, l]) => [l, chip(q[k + '_lb']), chip(q[k + '_rb']), chip(q[k + '_c'])])]) : noCanal ? '' : note('No canal details recorded.')), none(q.canal_len) ? '' : `total ${esc(q.canal_len)} m`],
        ['Notes and record', kv([['Notes', T(q.notes)], ['Other structures (specify)', T(q.other_specify)], ['Form version', T(q.form)], ['Submitted', T(q.submitted)], ['UUID', esc(r.id)]])]],
      pts: []
    };
  }
  function tank(r, q) {
    const no = parseInt(q.total_sluices, 10) || 0, S = [1, 2, 3, 4].filter(i => i <= no || q[`sluice${i}_type`]), sp = parseInt(q.total_spillways, 10) || 0, W = [1, 2].filter(i => i <= sp || pt(q[`spillway${i}_location`]));
    const loc = v => { const p = pt(v); return p ? `${p[0].toFixed(6)}, ${p[1].toFixed(6)}<small>${metres(p, r.g)} m from tank point</small>` : DASH; };
    const pts = [...S.map(i => ({ p: pt(q[`sluice${i}_location`]), t: `S${i}`, n: `Sluice ${i}` })), ...W.map(i => ({ p: pt(q[`spillway${i}_location`]), t: `W${i}`, n: `Spillway ${i}` })), { p: pt(q.breach_location), t: 'B', n: 'Breach site' }].filter(z => z.p);
    const lines = (l, w) => l.map(([k, t, f]) => [t, ...w.map(i => (f || chip)(q[k(i)]))]);
    const canal = S.filter(i => q[`canal_total_length_s${i}`] || q[`canal_bund_cond_s${i}`]), txt = v => T(v) || DASH, D = (k, a, b) => none(q[a]) && none(q[b]) ? null : [k, [none(q[a]) ? null : esc(q[a]) + ' km', T(q[b])].filter(Boolean).join(', ')];
    return {
      facts: [['Command area', ha(r.ca)], ['Farmer families', T(q.no_farmer_families) || '—'], ['Floods (10 yr)', T(q.no_floods_10yr) || '—'], ['Sluices', T(q.total_sluices) || '—'], ['Spillways', T(q.total_spillways) || '—'], ['Irrigation work', T(q.irrigation_condition) || '—']],
      id: [['ARPA division', T(q.arpa_division)], ['Function', [T(q.tank_function), T(q.tank_function_other)].filter(Boolean).join(': ')], ['Date', T(q.assessment_date)], ['Command area, legitimate (ac)', T(q.command_area_legit)], ['Command area, additional (ac)', T(q.command_area_addl)]],
      cards: [
        ['Bund', kv([['Length (m)', T(q.bund_length)], ['Top width (m)', T(q.bund_top_width)], ['Side slopes (V:H), upstream', T(q.bund_side_slopes_text_up)], ['Side slopes (V:H), downstream', T(q.bund_side_slopes_text_dow)], ['Used as a road', T(q.bund_as_road)], ['Top condition', C(q.bund_top_condition)], ['Side slopes', C(q.bund_side_slopes_cond)], ['Jungle growth', C(q.jungle_growth_bund)], ['Turfing on banks', C(q.turfing_on_banks)], ['Seepage', C(q.bund_seepage)], ['Piping', C(q.bund_piping)], ['Runnels on banks', C(q.runnels_on_banks)], ['Ant hills', T(q.ant_hills)], ['Dead trees', T(q.dead_trees)], ['Cracks', [T(q.crack_nature), T(q.crack_severity)].filter(Boolean).join(', ')], ['Bathing steps', [T(q.bathing_steps_exist), T(q.no_bathing_steps), T(q.bathing_steps_condition)].filter(Boolean).join(', ')], ['Emergency breach site', T(q.breach_exists)], ['Notes', T(q.bund_notes)]])],
        ['Sluices', S.length ? tbl(['', ...S.map(i => 'Sluice ' + i)], [...lines([[i => `sluice${i}_type`, 'Type', txt], [i => `sluice${i}_barrels`, 'Barrels and sizes', txt], [i => `sluice${i}_structure`, 'Structure'], [i => `sluice${i}_gate`, 'Gate'], [i => `sluice${i}_gate_controls`, 'Gate controls'], [i => `sluice${i}_approach`, 'Approach', v => chip(v === 'Both' ? 'Silted and blocked by weeds' : v)], [i => `sluice${i}_downstream`, 'Downstream structure'], [i => `sluice${i}_leaks`, 'Water leaks', txt], [i => `sluice${i}_silting`, 'Silting of approach']], S), ['Location', ...S.map(i => loc(q[`sluice${i}_location`]))]]) + (q.sluice_notes ? kv([['Notes', T(q.sluice_notes)]]) : '') : note('No sluices recorded.')],
        ['Spillways', W.length ? tbl(['', ...W.map(i => 'Spillway ' + i)], [...lines([[i => `spillway${i}_bank`, 'Bank', txt], [i => `spillway${i}_type`, 'Type', txt], [i => `spillway${i}_length`, 'Length (m)', txt], [i => `spillway${i}_structure`, 'Structure'], [i => `spillway${i}_seepage`, 'Seepage'], [i => `spillway${i}_piping`, 'Piping'], [i => `spillway${i}_approach`, 'Approach'], [i => `spillway${i}_tail`, 'Tail canal'], [i => `spillway${i}_description`, 'Description', txt]], W), ['Location', ...W.map(i => loc(q[`spillway${i}_location`]))]]) : note('No spillway recorded.'), ''],
        ['Water and floods', kv([['Number of floods (past 10 yrs)', T(q.no_floods_10yr)], ['Damage caused', T(q.flood_damage)], ['Maximum flood level', T(q.max_flood_level)], ['Times completely emptied', T(q.no_drought_occasions)], ['Period or years of drought', T(q.drought_period_years)], ['Times spilled', T(q.no_times_spilled)], ['Spill duration (days)', T(q.spill_duration_days)], ['Spill season', T(q.spill_season)], ['Max water depth (m)', T(q.max_water_depth)], ['Water surface area (acres)', T(q.water_surface_area)], ['Notes', T(q.drought_notes)]])],
        ['Canal system', canal.length ? tbl(['', ...canal.map(i => 'From sluice ' + i)], [['Length (m)', ...canal.map(i => txt(q[`canal_total_length_s${i}`]))], ...CAN.filter(c => c[2]).map(c => [c[1], ...canal.map(i => chip(q[`${c[2]}_s${i}`]))]), ['Notes', ...canal.map(i => txt(q[`canal_notes_s${i}`]))]]) : note('No canal details recorded.')],
        ['Catchment and maintenance', kv([['Cascade', T(q.cascade_name)], ['Location in the cascade', T(q.location_in_cascade)], ['Gross catchment area (approx. km²)', T(q.gross_catchment_area)], ['Forest cover in net catchment (ha)', T(q.forest_cover)], ['Tanks upstream', T(q.tanks_upstream)], ['Tanks downstream', T(q.tanks_downstream)], ['Spill water flows to', T(q.spill_flows_to)], ['Drainage water flows to', T(q.drainage_flows_to)], ['Nearest rainfall station', T(q.nearest_rainfall_stn)], ['Tank bed silt depth (mm)', T(q.tank_bed_silt)], ['Recently de-silted', [T(q.tank_desilted), T(q.year_desilting)].filter(Boolean).join(', ')], ['FO does routine maintenance', T(q.fo_maintenance)], ['Recently rehabilitated', [T(q.recently_rehabilitated), T(q.year_rehabilitation), T(q.rehab_works_done)].filter(Boolean).join(', ')], ['Notes', T(q.hydro_other_notes)]])],
        ['Rehabilitation proposals', kv([['Bund', T(q.rehab_bund)], ['Sluice', T(q.rehab_sluice)], ['Spillway', T(q.rehab_spillway)], ['Canal', T(q.rehab_canal)], ['Other', T(q.rehab_other)], ['Farmers willing to contribute', T(q.farmers_willing)], ['Contribution', T(q.contribution_nature)], D('Metal source', 'dist_metal', 'source_metal'), D('Sand source', 'dist_sand', 'source_sand'), D('Turf source', 'dist_turf', 'source_turf'), D('Earth or clay source', 'dist_earth', 'source_earth')])]],
      pts
    };
  }

  let dm = null;
  // x: { list, area, BAND, photoN, gnd, ws, total, rank, marks, base, neighbours, back, go, photos }
  function page(el, r, x) {
    const q = rec(r), v = r.k === 'a' ? anicut(r, q) : tank(r, q), i = x.list.indexOf(r), cols = window.GCF_DETAILS[r.k].cols, n = x.photoN(r), w = KIND[r.k];
    let g = ''; const all = cols.map(c => { const h = c.g !== g ? `<dt class="gh">${esc(g = c.g)}</dt>` : ''; return `${h}<dt>${esc(c.l)}</dt><dd>${T(q[c.k]) || DASH}</dd>`; }).join('');
    el.innerHTML = `<div class="dwrap">
      <div class="dbar"><button type="button" class="button" data-go="map">← Map</button><button type="button" class="button" data-go="-1" ${i > 0 ? '' : 'disabled'}>‹ Previous</button><button type="button" class="button" data-go="1" ${i >= 0 && i < x.list.length - 1 ? '' : 'disabled'}>Next ›</button><span class="mini">${i >= 0 ? `${i + 1} of ${x.list.length} in current list` : ''}</span><button type="button" class="button button-main dr" data-go="get">Download data and photos</button><button type="button" class="button" data-go="copy">Copy coordinates</button><button type="button" class="button" data-go="print">Print or save PDF</button></div>
      <h1>${esc(r.n)}</h1><p class="mini">${w} ID ${esc(r.no)} · ${esc([r.s && r.s + ' DS', (x.gnd(r) || r.gn) && (x.gnd(r) || r.gn) + ' GN', r.fo].filter(Boolean).join(' · '))}</p>
      <div class="facts"><div class="fact"><span>Priority</span><b>${prio(r, x.BAND)} ${r.f.toFixed(1)}</b></div>${v.facts.map(([a, b]) => `<div class="fact"><span>${a}</span><b>${b}</b></div>`).join('')}<div class="fact"><span>Photos</span><b>${n}</b></div></div>
      <div class="dgrid"><div>
        <section class="dcard"><h2>Location<span>${r.g ? `${r.g[0].toFixed(6)}, ${r.g[1].toFixed(6)}${none(v.alt) || isNaN(v.alt) ? '' : ` · ${(+v.alt).toFixed(1)} m`}` : 'No GPS point'}</span></h2><div id="dmap"></div></section>
        <section class="dcard"><h2>Photos<span>${n} total</span></h2><div class="bd" id="dphotos"><p class="mini">${n ? 'Loading…' : 'No photos yet'}</p></div></section>
        ${card('Priority score', `<p>${prio(r, x.BAND)} <b>${r.f.toFixed(1)}</b> · rank ${r.r} of ${x.total(r)} ${w.toLowerCase()}s${x.rank(r)}</p>${r.fl ? `<p class="flag">Safety: ${esc(r.fl.join('; '))}</p>` : ''}${PIL[r.k].map((l, k) => `<div class="pil"><span>${l}</span><i><b style="width:${r.u[k]}%"></b></i><span>${r.u[k]}%</span></div>`).join('')}${r.ck ? `<div class="checks"><b>Check this record</b><ul>${r.ck.map(c => `<li>${esc(c)}</li>`).join('')}</ul></div>` : ''}${x.marks(r)}`)}
      </div><div>
        ${card('Identification', kv([['District', T(r.d)], ['DSD', T(r.s)], ['Sub-watershed', T(x.ws(r))], ['ASC', T(r.a)], ['ASC recorded', T(r.asc)], ['GND (from GPS)', T(x.gnd(r))], ['GN division recorded', T(r.gn)], ['Farmer organisation', T(r.fo)], ...v.id]))}
        ${v.cards.map(c => card(...c)).join('')}
        <section class="dcard"><details><summary>All recorded answers (${cols.length})</summary><div class="bd"><dl class="kv">${all}</dl></div></details></section>
      </div></div></div>`;
    el.scrollTop = 0;
    el.onclick = e => {
      const b = e.target.closest('[data-go]'); if (!b) return; const a = b.dataset.go;
      if (a === 'map') x.back(); else if (a === 'print') window.print();
      else if (a === 'get') { const t = b.textContent; b.disabled = true; x.download(r, f => { b.textContent = `Preparing… ${Math.floor(f * 100)}%`; }).then(() => { b.textContent = 'Downloaded'; }, z => { b.textContent = 'Not downloaded'; b.title = z.message; }).then(() => setTimeout(() => { b.textContent = t; b.disabled = false; }, 3000)); }
      else if (a === 'copy') navigator.clipboard.writeText(r.g.join(', ')).then(() => { b.textContent = 'Copied'; }, () => { b.textContent = r.g.join(', '); });
      else x.go(x.list[i + +a]);
    };
    if (n) x.photos(el.querySelector('#dphotos'), r);
    close();
    if (r.g) {
      dm = L.map(el.querySelector('#dmap'), { scrollWheelZoom: false }).setView(r.g, 16); const base = x.base(); if (base) base.addTo(dm); L.control.scale({ imperial: false }).addTo(dm);
      x.neighbours(r).forEach(o => L.circleMarker(o.g, { radius: 5, weight: 1, color: '#fff', fillColor: x.BAND[o.b][1], fillOpacity: 0.75 }).bindTooltip(esc(o.n)).on('click', () => x.go(o)).addTo(dm));
      let k = 0;   // labels at the tank point itself go in a row below it
      v.pts.forEach(p => L.marker(p.p, { icon: L.divIcon({ className: 'spt', html: p.t, iconSize: [24, 20], ...(metres(p.p, r.g) < 25 ? { iconAnchor: [12 - 26 * k++, -13] } : {}) }) }).bindTooltip(p.n).addTo(dm));
      L.circleMarker(r.g, { radius: 10, weight: 3, color: '#fff', fillColor: x.BAND[r.b][1], fillOpacity: 1 }).bindTooltip(esc(r.n), { permanent: true, direction: 'top', offset: [0, -8] }).addTo(dm);
      const near = v.pts.filter(p => metres(p.p, r.g) < 3000).map(p => p.p); if (near.length) dm.fitBounds(L.latLngBounds([r.g, ...near]), { padding: [50, 50], maxZoom: 17, animate: false });
    }
  }
  function close() { if (dm) { dm.remove(); dm = null; } }
  window.GCF_DETAIL = { load, popup, page, close };
})();
