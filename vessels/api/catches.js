import { getSession, securityHeaders } from '../lib/auth.js';
import { fetchCatches, greenfishConfigured } from '../lib/greenfish.js';

export default async function handler(req, res) {
  securityHeaders(res);
  if (!getSession(req)) return res.status(401).json({ error: 'Not signed in' });
  if (!greenfishConfigured()) {
    return res.status(503).json({ error: 'GreenFish is not set up yet. Add GREENFISH_API_KEY in Vercel, then redeploy.' });
  }
  const url = new URL(req.url, 'http://x');
  try {
    const data = await fetchCatches({
      days: url.searchParams.get('days'),
      start: url.searchParams.get('start'),
      end: url.searchParams.get('end'),
      species: url.searchParams.getAll('species'),
    });
    return res.status(200).json({ ...data, fetchedAt: new Date().toISOString() });
  } catch (err) {
    return res.status(502).json({ error: err.message });
  }
}
