// Signed-in dashboard: GreenFish catches + positions on a map, merged with the Marad vessel list.
// The inline script avoids backticks and "${" because this whole page is a template literal.

export function dashboardPage(STYLE) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Vessels & catches · Rawanq</title><meta name="robots" content="noindex">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="">
<style>${STYLE}
  .wrap { max-width: 1180px; }
  .controls { display:flex; gap:8px; flex-wrap:wrap; align-items:center; }
  select { font:inherit; color:var(--ink); background:var(--panel); border:1px solid var(--line); border-radius:8px; padding:9px 10px; }
  .kpis { display:grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap:12px; margin-bottom:16px; }
  .kpi { background:var(--panel); border:1px solid var(--line); border-radius:12px; padding:14px 16px; }
  .kpi .label { font-size:.78rem; text-transform:uppercase; letter-spacing:.04em; color:var(--muted); }
  .kpi .value { font-size:1.6rem; font-weight:650; margin-top:4px; font-variant-numeric: tabular-nums; }
  .kpi .sub { font-size:.85rem; color:var(--muted); margin-top:2px; }
  #map { height: 460px; border-radius:14px; border:1px solid var(--line); margin-bottom:16px; background:var(--panel); }
  .grid2 { display:grid; grid-template-columns: 1.3fr 1fr; gap:16px; margin-bottom:16px; }
  @media (max-width: 860px) { .grid2 { grid-template-columns: 1fr; } }
  .card.flush { padding:0; overflow:auto; }
  .card h2 { font-size:1rem; margin:0; padding:16px 16px 8px; }
  .scroll { max-height: 420px; overflow:auto; }
  thead th { position: sticky; top: 0; background: var(--panel); }
  td.r, th.r { text-align:right; }
  td.num { white-space: nowrap; }
  .dot { display:inline-block; width:10px; height:10px; border-radius:50%; margin-right:8px; vertical-align:middle; }
  .tag { font-size:.75rem; border:1px solid var(--line); border-radius:999px; padding:1px 8px; color:var(--muted); }
  .legend { display:flex; gap:14px; flex-wrap:wrap; font-size:.85rem; color:var(--muted); margin:-6px 0 14px; }
  .more { margin:12px 16px 16px; }
  .leaflet-tooltip.vessel-label { background:var(--panel); color:var(--ink); border:1px solid var(--line); box-shadow:none; font-weight:600; }
</style></head>
<body><div class="wrap">
  <div class="top">
    <div><h1>Vessels &amp; catches</h1><div class="muted" id="status">Loading…</div></div>
    <div class="controls">
      <select id="period" aria-label="Period">
        <option value="7">Last 7 days</option>
        <option value="30" selected>Last 30 days</option>
        <option value="90">Last 90 days</option>
        <option value="365">Last 12 months</option>
      </select>
      <select id="species" aria-label="Species"><option value="">All species</option></select>
      <button id="refresh">Refresh</button>
      <form method="post" action="/api/logout"><button type="submit">Sign out</button></form>
    </div>
  </div>

  <p class="error" id="error" hidden></p>

  <div class="kpis">
    <div class="kpi"><div class="label">Total catch</div><div class="value" id="k-total">–</div><div class="sub">tonnes</div></div>
    <div class="kpi"><div class="label">Catches</div><div class="value" id="k-count">–</div><div class="sub" id="k-bycatch">&nbsp;</div></div>
    <div class="kpi"><div class="label">Vessels with catches</div><div class="value" id="k-vessels">–</div><div class="sub" id="k-fleet">&nbsp;</div></div>
    <div class="kpi"><div class="label">Top species</div><div class="value" id="k-top" style="font-size:1.25rem">–</div><div class="sub" id="k-top-sub">&nbsp;</div></div>
  </div>

  <div id="map"></div>
  <div class="legend" id="legend"></div>

  <div class="grid2">
    <div class="card flush">
      <h2>Vessel positions <span class="muted" style="font-weight:400">· latest catch position</span></h2>
      <div class="scroll"><table>
        <thead><tr><th>Vessel</th><th>Marad no.</th><th>Last position</th><th>Last catch</th><th>Map</th></tr></thead>
        <tbody id="positions"><tr><td colspan="5" class="muted">Loading…</td></tr></tbody>
      </table></div>
    </div>
    <div class="card flush">
      <h2>Catch by species</h2>
      <div class="scroll"><table>
        <thead><tr><th>Species</th><th class="r">Tonnes</th><th class="r">Catches</th><th class="r">Share</th></tr></thead>
        <tbody id="bySpecies"><tr><td colspan="4" class="muted">Loading…</td></tr></tbody>
      </table></div>
    </div>
  </div>

  <div class="card flush">
    <h2>Catch log</h2>
    <div class="scroll" style="max-height:560px"><table>
      <thead><tr><th>Time (UTC)</th><th>Vessel</th><th>Species</th><th class="r">Tonnes</th><th class="r">Depth (m)</th><th>Position</th></tr></thead>
      <tbody id="log"><tr><td colspan="6" class="muted">Loading…</td></tr></tbody>
    </table></div>
    <button class="more" id="more" hidden>Show more</button>
  </div>
  <p class="muted" style="font-size:.85rem; margin-top:14px">Sources: GreenFish (catches and positions), Marad (vessel register). Positions are where each catch started.</p>
</div>

<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin=""></script>
<script>
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var PALETTE = ['#2a7fa8', '#d08a2c', '#3f9a5b', '#b24c63', '#7a5cc0', '#6b7f8c', '#c0663a', '#4aa3a1'];
  var state = { catches: [], positions: [], marad: [], shown: 100, colors: {} };
  var map = null, layer = null;

  function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
  function fmtT(n) { return (Math.round(n * 10) / 10).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
  function fmtCoord(v, pos, neg) { return Math.abs(v).toFixed(3) + '° ' + (v >= 0 ? pos : neg); }
  function fmtPos(lat, lon) { return fmtCoord(lat, 'N', 'S') + ', ' + fmtCoord(lon, 'E', 'W'); }
  function fmtTime(t) { if (!t) return '–'; var d = new Date(t); return isNaN(d) ? String(t) : d.toISOString().slice(0, 16).replace('T', ' '); }
  function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
  function osm(lat, lon) { return 'https://www.openstreetmap.org/?mlat=' + lat + '&mlon=' + lon + '#map=7/' + lat + '/' + lon; }
  function colorFor(sp) { return state.colors[sp] || '#6b7f8c'; }
  function showError(msg) { var e = $('error'); if (!msg) { e.hidden = true; e.textContent = ''; return; } e.hidden = false; e.textContent = (e.textContent ? e.textContent + ' · ' : '') + msg; }

  function initMap() {
    if (map || !window.L) return;
    map = L.map('map', { worldCopyJump: true }).setView([-4.6, 55.5], 4);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 12, referrerPolicy: 'strict-origin-when-cross-origin', attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors' }).addTo(map);
    layer = L.layerGroup().addTo(map);
  }

  function filtered() {
    var sp = $('species').value;
    return sp ? state.catches.filter(function (c) { return c.species === sp; }) : state.catches;
  }

  function renderAll() {
    var list = filtered();
    // KPIs
    var total = 0, bycatch = 0, vessels = {}, bySp = {};
    list.forEach(function (c) {
      total += c.weightT; if (c.bycatch) bycatch++;
      if (c.vessel) vessels[c.vessel] = 1;
      var s = bySp[c.species] || (bySp[c.species] = { t: 0, n: 0 }); s.t += c.weightT; s.n++;
    });
    $('k-total').textContent = fmtT(total);
    $('k-count').textContent = list.length.toLocaleString();
    $('k-bycatch').textContent = bycatch ? bycatch + ' marked as bycatch' : '\\u00a0';
    $('k-vessels').textContent = Object.keys(vessels).length;
    $('k-fleet').textContent = state.marad.length ? 'of ' + state.marad.length + ' in Marad' : '\\u00a0';
    var species = Object.keys(bySp).sort(function (a, b) { return bySp[b].t - bySp[a].t; });
    $('k-top').textContent = species[0] || '–';
    $('k-top-sub').textContent = species[0] ? fmtT(bySp[species[0]].t) + ' t' : '\\u00a0';

    // Species table
    var tb = $('bySpecies'); tb.innerHTML = '';
    if (!species.length) tb.innerHTML = '<tr><td colspan="4" class="muted">No catches in this period.</td></tr>';
    species.forEach(function (sp) {
      var tr = el('tr'); var td = el('td'); var dot = el('span', null, 'dot'); dot.style.background = colorFor(sp);
      td.append(dot, document.createTextNode(sp)); tr.append(td);
      tr.append(el('td', fmtT(bySp[sp].t), 'num r'), el('td', bySp[sp].n.toLocaleString(), 'num r'),
        el('td', total ? Math.round(bySp[sp].t / total * 100) + '%' : '–', 'num r'));
      tb.append(tr);
    });

    renderPositions();
    renderLog(list);
    renderMap(list);
  }

  function renderPositions() {
    var rows = {}, order = [];
    state.positions.forEach(function (p) { var k = norm(p.vessel); rows[k] = { name: p.vessel, number: null, pos: p }; order.push(k); });
    state.marad.forEach(function (v) {
      var k = norm(v.name);
      if (rows[k]) rows[k].number = v.number; else { rows[k] = { name: v.name, number: v.number, pos: null }; order.push(k); }
    });
    order.sort(function (a, b) {
      var pa = rows[a].pos, pb = rows[b].pos;
      if (pa && !pb) return -1; if (pb && !pa) return 1;
      if (pa && pb) return String(pb.time).localeCompare(String(pa.time));
      return rows[a].name.localeCompare(rows[b].name);
    });
    var tb = $('positions'); tb.innerHTML = '';
    if (!order.length) tb.innerHTML = '<tr><td colspan="5" class="muted">No vessels.</td></tr>';
    order.forEach(function (k) {
      var r = rows[k]; var tr = el('tr');
      tr.append(el('td', r.name), el('td', r.number || '–', 'num'));
      if (r.pos) {
        tr.append(el('td', fmtPos(r.pos.lat, r.pos.lon), 'num'), el('td', fmtTime(r.pos.time), 'num'));
        var td = el('td'); var a = el('a', 'View'); a.href = osm(r.pos.lat, r.pos.lon); a.target = '_blank'; a.rel = 'noopener noreferrer'; td.append(a); tr.append(td);
      } else {
        var none = el('td', 'No catch in this period', 'muted'); none.colSpan = 3; tr.append(none);
      }
      tb.append(tr);
    });
  }

  function renderLog(list) {
    var tb = $('log'); tb.innerHTML = '';
    if (!list.length) { tb.innerHTML = '<tr><td colspan="6" class="muted">No catches in this period.</td></tr>'; $('more').hidden = true; return; }
    list.slice(0, state.shown).forEach(function (c) {
      var tr = el('tr');
      var sp = el('td'); var dot = el('span', null, 'dot'); dot.style.background = colorFor(c.species);
      sp.append(dot, document.createTextNode(c.species));
      if (c.bycatch) { sp.append(document.createTextNode(' ')); sp.append(el('span', 'bycatch', 'tag')); }
      var pos = el('td'); var a = el('a', fmtPos(c.lat, c.lon)); a.href = osm(c.lat, c.lon); a.target = '_blank'; a.rel = 'noopener noreferrer'; pos.append(a);
      tr.append(el('td', fmtTime(c.time), 'num'), el('td', c.vessel || (c.mmsi ? 'MMSI ' + c.mmsi : '–')), sp,
        el('td', fmtT(c.weightT), 'num r'), el('td', c.depthM != null ? Math.round(c.depthM).toLocaleString() : '–', 'num r'), pos);
      tb.append(tr);
    });
    $('more').hidden = list.length <= state.shown;
    $('more').textContent = 'Show more (' + (list.length - state.shown).toLocaleString() + ' left)';
  }

  function renderMap(list) {
    initMap(); if (!map) return;
    layer.clearLayers();
    var bounds = [];
    list.slice(0, 5000).forEach(function (c) {
      var r = Math.min(4 + Math.sqrt(Math.max(c.weightT, 0)) * 3, 16);
      var m = L.circleMarker([c.lat, c.lon], { radius: r, color: colorFor(c.species), weight: 1, fillOpacity: 0.45 });
      var box = document.createElement('div');
      box.append(el('strong', c.species), el('div', fmtT(c.weightT) + ' t' + (c.bycatch ? ' · bycatch' : '')),
        el('div', (c.vessel || '–') + ' · ' + fmtTime(c.time)));
      m.bindPopup(box); m.addTo(layer); bounds.push([c.lat, c.lon]);
    });
    state.positions.forEach(function (p) {
      var m = L.circleMarker([p.lat, p.lon], { radius: 8, color: '#ffffff', weight: 2, fillColor: '#18201d', fillOpacity: 0.95 });
      m.bindTooltip(p.vessel, { permanent: true, direction: 'right', offset: [8, 0], className: 'vessel-label' });
      m.addTo(layer); bounds.push([p.lat, p.lon]);
    });
    if (bounds.length) map.fitBounds(bounds, { padding: [30, 30], maxZoom: 8 });
  }

  function renderLegend() {
    var lg = $('legend'); lg.innerHTML = '';
    var item = el('span'); var d = el('span', null, 'dot'); d.style.background = '#18201d'; d.style.border = '2px solid #fff'; d.style.boxShadow = '0 0 0 1px #999';
    item.append(d, document.createTextNode('Vessel (latest position)')); lg.append(item);
    Object.keys(state.colors).forEach(function (sp) {
      var i = el('span'); var dd = el('span', null, 'dot'); dd.style.background = state.colors[sp]; i.append(dd, document.createTextNode(sp)); lg.append(i);
    });
    var note = el('span', 'Circle size = catch weight'); lg.append(note);
  }

  async function getJson(url) {
    var res = await fetch(url, { cache: 'no-store' });
    if (res.status === 401) { location.reload(); throw new Error('Signed out'); }
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok) throw new Error(data.error || ('Request failed (' + res.status + ')'));
    return data;
  }

  async function load() {
    showError('');
    $('status').textContent = 'Loading catches from GreenFish…';
    state.shown = 100;
    var days = $('period').value;
    var results = await Promise.allSettled([getJson('/api/catches?days=' + encodeURIComponent(days)), getJson('/api/vessels?locations=0')]);
    var gf = results[0], md = results[1];
    if (gf.status === 'fulfilled') {
      state.catches = gf.value.catches || []; state.positions = gf.value.vesselPositions || [];
      // Species colours by total weight, and the species filter.
      var totals = {}; state.catches.forEach(function (c) { totals[c.species] = (totals[c.species] || 0) + c.weightT; });
      var sps = Object.keys(totals).sort(function (a, b) { return totals[b] - totals[a]; });
      state.colors = {}; sps.forEach(function (s, i) { state.colors[s] = PALETTE[i % PALETTE.length]; });
      var sel = $('species'), keep = sel.value; sel.innerHTML = '<option value="">All species</option>';
      sps.forEach(function (s) { var o = el('option', s); o.value = s; sel.append(o); });
      sel.value = sps.indexOf(keep) >= 0 ? keep : '';
      $('status').textContent = gf.value.range.start + ' to ' + gf.value.range.end + ' · updated ' + new Date(gf.value.fetchedAt).toLocaleTimeString() + (gf.value.truncated ? ' · showing the most recent results only' : '');
    } else {
      state.catches = []; state.positions = [];
      $('status').textContent = 'Could not load catches';
      showError('GreenFish: ' + gf.reason.message);
    }
    if (md.status === 'fulfilled') {
      state.marad = (md.value.vessels || []).map(function (v) { return { name: v.name, number: v.number }; });
    } else {
      state.marad = [];
      showError('Marad: ' + md.reason.message);
    }
    renderLegend();
    renderAll();
  }

  $('refresh').addEventListener('click', load);
  $('period').addEventListener('change', load);
  $('species').addEventListener('change', function () { state.shown = 100; renderAll(); });
  $('more').addEventListener('click', function () { state.shown += 200; renderLog(filtered()); });
  load();
})();
</script>
</body></html>`;
}
