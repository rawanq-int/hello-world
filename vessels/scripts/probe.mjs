// Runs during the Vercel build: checks which Marad endpoints the API key can reach.
// Prints only status codes, item counts and field names. Never prints data or the key.
// Never fails the build. Only runs when MARAD_PROBE=1, to avoid ~30 Marad calls per deploy.
import { probeEndpoints, maradConfigured } from '../lib/marad.js';
import { fetchCatches, greenfishConfigured } from '../lib/greenfish.js';

// GreenFish: one call per build, logs counts and species names only.
try {
  if (greenfishConfigured()) {
    const r = await fetchCatches({ days: 30 });
    const species = [...new Set(r.catches.map((c) => c.species))];
    const tonnes = r.catches.reduce((t, c) => t + c.weightT, 0);
    console.log(`[greenfish-check] ${r.range.start}..${r.range.end}: ${r.catches.length} catches, ${tonnes.toFixed(1)} t, ${r.vesselPositions.length} vessels with positions, species: ${species.join(', ') || '-'}`);
  } else {
    console.log('[greenfish-check] GREENFISH_API_KEY not available in this build; skipping.');
  }
} catch (err) {
  console.log('[greenfish-check] ' + err.message);
}


try {
  if (process.env.MARAD_PROBE !== '1') {
    console.log('[marad-probe] Skipped (set MARAD_PROBE=1 in Vercel to run the Marad endpoint check on the next deploy).');
  } else if (!maradConfigured()) {
    console.log('[marad-probe] MARAD_API_KEY not available in this build; skipping.');
  } else {
    const report = await probeEndpoints();
    console.log(`[marad-probe] Base URL: ${report.baseUrl}`);
    for (const r of report.results) {
      const count = r.count != null ? ` | items: ${r.count}` : '';
      const fields = r.fields.length ? ` | fields: ${r.fields.join(', ')}` : '';
      console.log(`[marad-probe] ${r.endpoint} -> ${r.status ?? ''} ${r.result}${count}${fields}`.replace('->  ', '-> '));
    }
    const rl = Object.entries(report.rateLimitHeaders);
    if (rl.length) console.log('[marad-probe] Rate-limit headers: ' + rl.map(([k, v]) => `${k}=${v}`).join(', '));
    if (report.locationLabels.length) {
      console.log(`[marad-probe] LocationData labels: ${report.locationLabels.join(', ')}`);
    }
    if (!report.testedWithAVessel) {
      console.log('[marad-probe] Could not get a vessel from getVessels, so per-vessel endpoints were not tested.');
    }
  }
} catch (err) {
  console.log('[marad-probe] Probe failed: ' + err.message);
}
