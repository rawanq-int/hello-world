// GreenFish partner API client (catches with positions).
// Spec: https://api.greenfish.is/catches/v1/openapi.json
//   GET /v1/catches?start_date=YYYY-MM-DD&end_date=YYYY-MM-DD[&species=..][&limit=..]
//   Auth header: "Authorization: ApiKey gf_..."   Weights are in tonnes.

const DEFAULT_BASE_URL = 'https://api.greenfish.is/catches';
const TIMEOUT_MS = 20000;
export const MAX_DAYS = 366;
export const MAX_LIMIT = 20000;

export function greenfishConfigured() {
  return Boolean(process.env.GREENFISH_API_KEY);
}

function baseUrl() {
  return (process.env.GREENFISH_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, '');
}

const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
const ymd = (d) => d.toISOString().slice(0, 10);

// Accepts { days } or { start, end }; returns a safe, bounded UTC date range.
export function resolveRange({ days, start, end } = {}) {
  const today = new Date();
  if (isDate(start) && isDate(end)) {
    let s = new Date(start + 'T00:00:00Z');
    let e = new Date(end + 'T00:00:00Z');
    if (s > e) [s, e] = [e, s];
    const maxSpan = MAX_DAYS * 24 * 3600 * 1000;
    if (e - s > maxSpan) s = new Date(e.getTime() - maxSpan);
    return { start: ymd(s), end: ymd(e) };
  }
  const n = Math.min(Math.max(parseInt(days, 10) || 30, 1), MAX_DAYS);
  return { start: ymd(new Date(today.getTime() - (n - 1) * 24 * 3600 * 1000)), end: ymd(today) };
}

async function greenfishFetch(path, attempts = 3) {
  for (let attempt = 1; ; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let res;
    try {
      res = await fetch(baseUrl() + path, {
        headers: { Authorization: `ApiKey ${process.env.GREENFISH_API_KEY}`, Accept: 'application/json' },
        signal: controller.signal,
      });
    } catch (err) {
      if (err.name === 'AbortError') throw new Error('GreenFish took too long to respond');
      throw new Error('Could not reach GreenFish: ' + (err.cause?.code || err.message));
    } finally {
      clearTimeout(timer);
    }
    if (res.status === 429 && attempt < attempts) {
      const ra = Number(res.headers.get('retry-after'));
      await new Promise((r) => setTimeout(r, Number.isFinite(ra) && ra > 0 ? Math.min(ra, 10) * 1000 : 1500 * attempt));
      continue;
    }
    return res;
  }
}

export async function fetchCatches({ days, start, end, species = [], limit } = {}) {
  const range = resolveRange({ days, start, end });
  const params = new URLSearchParams({ start_date: range.start, end_date: range.end });
  for (const s of [].concat(species || []).filter(Boolean).slice(0, 20)) params.append('species', String(s).slice(0, 100));
  params.set('limit', String(Math.min(Math.max(parseInt(limit, 10) || MAX_LIMIT, 1), MAX_LIMIT)));

  const res = await greenfishFetch('/v1/catches?' + params.toString());
  if (!res.ok) {
    let detail = '';
    if (res.status === 422) {
      try {
        const body = await res.json();
        detail = ': ' + (body.detail || []).map((d) => d.msg).slice(0, 3).join('; ');
      } catch { /* ignore */ }
    }
    const msg = res.status === 401 || res.status === 403
      ? 'GreenFish rejected the API key (HTTP ' + res.status + ')'
      : res.status === 429 ? 'GreenFish is limiting requests right now (HTTP 429). Try again in a minute.'
      : `GreenFish responded with HTTP ${res.status}${detail}`;
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }

  const body = await res.json();
  const list = Array.isArray(body?.catches) ? body.catches : [];
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : (typeof v === 'string' && v.trim() !== '' && Number.isFinite(+v) ? +v : null));
  const catches = list
    .map((c) => ({
      id: String(c.catch_id ?? ''),
      time: c.start_time ?? null,
      lat: num(c.start_latitude),
      lon: num(c.start_longitude),
      species: c.species != null ? String(c.species) : 'Unknown',
      weightT: num(c.weight) ?? 0,
      vessel: c.vessel_name != null && String(c.vessel_name).trim() ? String(c.vessel_name) : null,
      mmsi: c.mmsi ?? null,
      depthM: num(c.depth_m),
      bycatch: c.is_bycatch === true,
    }))
    .filter((c) => c.lat !== null && c.lon !== null && Math.abs(c.lat) <= 90 && Math.abs(c.lon) <= 180)
    .sort((a, b) => String(b.time).localeCompare(String(a.time)));

  // Latest known position per vessel (from its most recent catch).
  const latestByVessel = {};
  for (const c of catches) {
    const key = (c.vessel || (c.mmsi ? 'MMSI ' + c.mmsi : null));
    if (key && !latestByVessel[key]) latestByVessel[key] = { vessel: key, mmsi: c.mmsi, lat: c.lat, lon: c.lon, time: c.time };
  }

  return {
    range,
    truncated: list.length >= Math.min(Math.max(parseInt(limit, 10) || MAX_LIMIT, 1), MAX_LIMIT),
    catches,
    vesselPositions: Object.values(latestByVessel),
  };
}
