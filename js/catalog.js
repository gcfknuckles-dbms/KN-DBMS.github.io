/** Data Catalog: choose tanks and/or anicuts and an area, and download one ZIP.
 *  In the ZIP: an Excel table of all chosen schemes, and one folder for each tank or anicut with its own Excel file and its photos.
 *  Everything is made in the browser: no server and no library. */
(function () {
  const NAME = { t: 'Tanks', a: 'Anicuts' }, ONE = { t: 'Tank', a: 'Anicut' };
  const none = v => v == null || v === '', enc = new TextEncoder();

  // ---------- ZIP writer: text is compressed, photos are stored as they are (JPG does not get smaller) ----------
  const CRC = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
  const crc32 = u => { let c = -1; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const deflate = async u => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
  let canDeflate = false; try { new CompressionStream('deflate-raw'); canDeflate = true; } catch { /* older browser: files are stored without compression */ }
  class Zip {
    constructor() { this.parts = []; this.dir = []; this.at = 0; const d = new Date(); this.time = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1; this.date = d.getFullYear() - 1980 << 9 | d.getMonth() + 1 << 5 | d.getDate(); }
    async add(name, data, photo) {
      const u = typeof data === 'string' ? enc.encode(data) : data, n = enc.encode(name), crc = crc32(u), z = !photo && canDeflate ? await deflate(u) : u, m = z === u ? 0 : 8;
      if (this.at + z.length > 4e9 || this.dir.length > 65000) throw new Error('The selection is too large for one ZIP file. Choose a smaller area.');
      const h = (sig, len, central) => { const v = new DataView(new ArrayBuffer(len)); let p = 0; const w = (x, s) => { s === 2 ? v.setUint16(p, x, true) : v.setUint32(p, x >>> 0, true); p += s; };
        w(sig, 4); if (central) w(20, 2); w(20, 2); w(0x800, 2); w(m, 2); w(this.time, 2); w(this.date, 2); w(crc, 4); w(z.length, 4); w(u.length, 4); w(n.length, 2); w(0, 2);
        if (central) { w(0, 2); w(0, 2); w(0, 2); w(0, 4); w(this.at, 4); } return v.buffer; };
      this.dir.push(h(0x02014b50, 46, true), n); const head = h(0x04034b50, 30);
      this.parts.push(head, n, photo ? new Blob([z]) : z); this.at += 30 + n.length + z.length;
    }
    blob(type = 'application/zip') {
      const size = this.dir.reduce((s, x) => s + x.byteLength, 0), v = new DataView(new ArrayBuffer(22)), c = this.dir.length / 2;
      v.setUint32(0, 0x06054b50, true); v.setUint16(8, c, true); v.setUint16(10, c, true); v.setUint32(12, size, true); v.setUint32(16, this.at, true);
      return new Blob([...this.parts, ...this.dir, v.buffer], { type });
    }
  }

  // ---------- Excel writer. Answers such as "1:1" and "10-0" are written as text, so Excel does not turn them into dates ----------
  const X = v => String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '').slice(0, 32000).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const colName = i => { let s = ''; for (i++; i; i = (i - 1) / 26 | 0) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
  const isNum = v => typeof v === 'number' ? isFinite(v) : /^-?(0|[1-9]\d{0,13})(\.\d{1,12})?$/.test(v);
  function sheet({ rows, widths, freeze }) {
    const cell = (v, r, c) => none(v) ? '' : r && isNum(v) ? `<c r="${colName(c)}${r + 1}" s="2"><v>${v}</v></c>` : `<c r="${colName(c)}${r + 1}" t="inlineStr" s="${r ? 2 : 1}"><is><t xml:space="preserve">${X(v)}</t></is></c>`;
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ${freeze ? `xSplit="${freeze}" ` : ''}ySplit="1" topLeftCell="${colName(freeze || 0)}2" activePane="${freeze ? 'bottomRight' : 'bottomLeft'}" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((r, i) => `<row r="${i + 1}">${r.map((v, c) => cell(v, i, c)).join('')}</row>`).join('')}</sheetData><autoFilter ref="A1:${colName(rows[0].length - 1)}${rows.length}"/></worksheet>`;
  }
  async function xlsx(sheets) {
    const z = new Zip(), R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', T = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
    await z.add('[Content_Types].xml', `${H}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${T}styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${T}worksheet+xml"/>`).join('')}</Types>`);
    await z.add('_rels/.rels', `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
    await z.add('xl/workbook.xml', `${H}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheets>${sheets.map((s, i) => `<sheet name="${X(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`);
    await z.add('xl/_rels/workbook.xml.rels', `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`);
    await z.add('xl/styles.xml', `${H}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF173F63"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf applyAlignment="1"><alignment horizontal="left" vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
    for (let i = 0; i < sheets.length; i++) await z.add(`xl/worksheets/sheet${i + 1}.xml`, sheet(sheets[i]));
    return new Uint8Array(await z.blob().arrayBuffer());
  }

  // ---------- what goes into the files ----------
  const safe = (v, n = 60) => { let s = String(v).normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001F]/g, ' ').replace(/\s+/g, ' ').trim(); s = [...s].slice(0, n).join('').replace(/[. ]+$/, ''); return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(s) ? s + '_' : s || 'no name'; };
  const MAIN = [['ID', r => r.no], ['Name', r => r.n], ['District', r => r.d], ['DSD', r => r.s], ['Sub-watershed', (r, x) => x.ws(r)], ['ASC', r => r.a], ['GND (from GPS)', (r, x) => x.gnd(r)], ['Latitude', r => r.g && r.g[0]], ['Longitude', r => r.g && r.g[1]],
    ['Priority', (r, x) => `${r.b} ${x.BAND[r.b][0]}`], ['Score', r => +r.f.toFixed(2)], ['Rank in register', r => r.r], ['Safety flags', r => (r.fl || []).join('; ')], ['Record checks', r => (r.ck || []).join('; ')]];
  const cols = k => { const c = window.GCF_DETAILS[k].cols, n = {}; c.forEach(x => { n[x.l] = (n[x.l] || 0) + 1; }); const h = c.map(x => n[x.l] > 1 || MAIN.some(m => m[0] === x.l) ? `${x.g}: ${x.l}` : x.l); return h.map((v, i) => h.indexOf(v) === i && h.lastIndexOf(v) === i ? v : `${v} (${c[i].k.replace(/_/g, ' ')})`); };
  const answers = r => window.GCF_DETAILS[r.k].rows[r.id] || [];
  const table = (k, rows, x, dir, photos) => ({ name: NAME[k], freeze: 2, rows: [[...MAIN.map(m => m[0]), 'Photos', 'Folder', ...cols(k)], ...rows.map(r => [...MAIN.map(m => m[1](r, x)), photos.get(r.id)?.length || 0, dir.get(r), ...answers(r)])], widths: [...MAIN.map(m => ({ Name: 34, 'Safety flags': 40, 'Record checks': 40 }[m[0]] || 16)), 9, 34, ...cols(k).map(() => 20)] });
  function own(r, x, n) {
    const D = window.GCF_DETAILS[r.k], a = answers(r), items = x.items(r.k), P = { P1: 'Pillar 1', P2: 'Pillar 2.1', P22: 'Pillar 2.2', P3: 'Pillar 3', P4: 'Pillar 4' };
    return [{ name: 'Details', rows: [['Section', 'Item', 'Answer'], ...MAIN.map(m => ['Summary', m[0], m[1](r, x)]), ['Summary', 'Photos', n], ...D.cols.map((c, i) => [c.g, c.l, a[i]])], widths: [26, 46, 60] },
      { name: 'Priority marks', rows: [['Pillar', 'Criterion', 'Answer', 'Marks', 'Maximum'], ...items.map((it, i) => { const [raw, max, ans] = r.it[i]; return [P[it[1]], it[2], none(ans) ? 'not answered' : String(ans).replace(/_/g, ' '), +raw.toFixed(2), +max.toFixed(2)]; })], widths: [14, 46, 34, 10, 10] }];
  }

  // ---------- make the ZIP ----------
  const nap = ms => new Promise(ok => setTimeout(ok, ms));
  async function photo(url, signal) {
    for (let i = 0; ; i++) {
      try { const r = await fetch(url, { signal }); if (r.ok) return new Uint8Array(await r.arrayBuffer()); if (r.status === 404 || i >= 3) return null; }
      catch (e) { if (signal.aborted) throw e; if (i >= 3) return null; }
      await nap(1500 * 2 ** i);
    }
  }
  /** job: { rows, title, root, photos: Map(id -> [{url, file}]) or null, layers: {file: geojson}, about: [lines] } */
  async function build(job, x, step, signal) {
    await window.GCF_DETAIL.load();
    const z = new Zip(), root = 'GCF Knuckles data',   /* short names: Windows allows 260 characters for a whole path */
      dir = new Map(), used = new Set(), ph = job.photos || new Map(), missing = [];
    for (const r of job.rows) { const base = `${safe(r.no, 12)} ${safe(r.n, 40)}`; let n = base; if (used.has(r.k + n.toLowerCase())) n = `${base} ${r.id.slice(0, 8)}`; used.add(r.k + n.toLowerCase()); dir.set(r, n); }
    const kinds = ['t', 'a'].filter(k => job.rows.some(r => r.k === k)), total = job.rows.length + [...ph.values()].reduce((s, l) => s + l.length, 0); let done = 0, got = 0;
    const tick = t => { if (signal.aborted) throw new DOMException('', 'AbortError'); step(done / total, t); };
    for (const k of kinds) await z.add(`${root}/All ${NAME[k].toLowerCase()}.xlsx`, await xlsx([table(k, job.rows.filter(r => r.k === k), x, dir, ph)]), true);
    for (const [f, g] of Object.entries(job.layers || {})) await z.add(`${root}/Boundaries/${f}.geojson`, JSON.stringify(g));
    for (const r of job.rows) {
      const at = `${root}/${NAME[r.k]}/${dir.get(r)}`, list = ph.get(r.id) || [];
      await z.add(`${at}/${ONE[r.k]} ${safe(r.no, 12)} data.xlsx`, await xlsx(own(r, x, list.length)), true); done++; tick(`${ONE[r.k]} ${r.no} ${r.n}`);
      const names = new Set();
      for (let i = 0; i < list.length; i += 6) {   // six photos at a time
        const part = list.slice(i, i + 6), data = await Promise.all(part.map(p => photo(p.url, signal)));
        for (let j = 0; j < part.length; j++) {
          const m = /^(.*?)(\.[a-z]+)$/i.exec(part[j].file) || [0, part[j].file, '.jpg']; let f = safe(m[1]) + m[2].toLowerCase(); for (let q = 2; names.has(f.toLowerCase()); q++) f = `${safe(m[1])} (${q})${m[2].toLowerCase()}`; names.add(f.toLowerCase());
          if (data[j]) { await z.add(`${at}/Photos/${f}`, data[j], true); got++; } else missing.push(`${NAME[r.k]}/${dir.get(r)}/${f}`);
          done++; tick(`Photos of ${r.n}`);
        }
      }
    }
    const n = k => job.rows.filter(r => r.k === k).length;
    await z.add(`${root}/README.txt`, '\uFEFF' + ['GCF Knuckles Project: Minor Tank and Anicut data', '', ...job.about, `Downloaded: ${new Date().toLocaleString('en-GB')}`, `Minor tanks: ${n('t')}`, `Anicuts: ${n('a')}`, `Photos: ${job.photos ? got : 'not included'}`, '',
      'All tanks.xlsx / All anicuts.xlsx: one row for each tank or anicut.', 'Tanks/ and Anicuts/: one folder for each, named by ID and name, with its own Excel file and a Photos folder.',
      ...(Object.keys(job.layers || {}).length ? ['Boundaries/: GeoJSON in WGS84, simplified for display. Do not use them for area measurement.'] : []), '', 'GND comes from the GPS point. Score and priority come from the register\'s own scoring.',
      ...(missing.length ? ['', `${missing.length} photos could not be downloaded:`, ...missing] : [])].join('\r\n'));
    return { blob: z.blob(), file: safe(job.root, 70) + '.zip', got, missing: missing.length };
  }
  function save(blob, file) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }

  window.GCF_CATALOG = { build, save };
})();
