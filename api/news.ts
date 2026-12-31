// Vercel serverless function: proxies + caches the public ForexFactory weekly calendar feed.
// Cached at the CDN edge so the upstream is hit at most a few times per hour.
// This week's calendar is required: without it the app would wrongly report "no news".
// Next week's is a bonus and is often not published yet.
const THIS_WEEK = 'https://nfs.faireconomy.media/ff_calendar_thisweek.json';
const NEXT_WEEK = 'https://nfs.faireconomy.media/ff_calendar_nextweek.json';

let memo: { at: number; events: unknown[] } | null = null;
const TTL = 30 * 60 * 1000;
/** Keep serving the last good calendar for this long if the feed goes down (matches NEWS_MAX_AGE_MS in src/lib/news.ts). */
const MAX_STALE = 6 * 60 * 60 * 1000;

async function load(url: string): Promise<unknown[]> {
  const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (ICT Day Planner)' }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`calendar feed returned ${r.status}`);
  const j = await r.json();
  if (!Array.isArray(j)) throw new Error('calendar feed returned an unexpected format');
  return j;
}

export default async function handler(_req: unknown, res: {
  setHeader: (k: string, v: string) => void;
  status: (c: number) => { json: (b: unknown) => void };
}) {
  if (!memo || Date.now() - memo.at > TTL) {
    const [thisWeek, nextWeek] = await Promise.allSettled([load(THIS_WEEK), load(NEXT_WEEK)]);
    if (thisWeek.status === 'fulfilled' && thisWeek.value.length > 0) {
      memo = { at: Date.now(), events: [...thisWeek.value, ...(nextWeek.status === 'fulfilled' ? nextWeek.value : [])] };
    } else {
      console.error('news: this week unavailable', thisWeek.status === 'rejected' ? String(thisWeek.reason) : 'empty calendar');
    }
  }
  if (!memo || Date.now() - memo.at > MAX_STALE) {
    res.setHeader('Cache-Control', 'public, s-maxage=60');
    res.status(502).json({ error: 'News calendar unavailable', events: [] });
    return;
  }
  // Short stale window: the first visitor after a quiet spell must not get day-old news.
  res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=600');
  res.status(200).json({ updated: memo.at, source: 'ForexFactory', events: memo.events });
}
