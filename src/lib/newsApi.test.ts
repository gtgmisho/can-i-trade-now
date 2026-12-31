import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Body = { events: { title: string }[]; updated?: number };
const event = (title: string) => ({ title, country: 'USD', date: '2027-01-08T08:30:00-05:00', impact: 'High' });

/** Load a fresh copy of the function (it keeps the last calendar in module state). */
async function api() {
  vi.resetModules();
  const { default: handler } = await import('../../api/news');
  return async () => {
    const out = { status: 0, body: { events: [] } as Body };
    await handler({}, { setHeader: () => {}, status: (c) => ({ json: (b) => { out.status = c; out.body = b as Body; } }) });
    return out;
  };
}
const feeds = (week: unknown, next: unknown) =>
  vi.stubGlobal('fetch', async (url: string) => {
    const v = url.includes('thisweek') ? week : next;
    return v ? { ok: true, json: async () => v } : { ok: false, status: 503 };
  });

describe('/api/news', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('fails when only next week loaded, instead of returning a partial list', async () => {
    feeds(null, [event('next')]);
    const r = await (await api())();
    expect(r.status).toBe(502);
    expect(r.body.events).toEqual([]);
  });
  it('works without next week', async () => {
    feeds([event('this')], null);
    const r = await (await api())();
    expect(r.status).toBe(200);
    expect(r.body.events).toHaveLength(1);
  });
  it('serves the last good calendar for up to 6 hours, keeping its real age', async () => {
    const call = await api();
    feeds([event('this')], null);
    const first = await call();
    feeds(null, null);
    vi.advanceTimersByTime(5 * 3_600_000);
    const stale = await call();
    expect(stale.status).toBe(200);
    expect(stale.body.updated).toBe(first.body.updated);
    vi.advanceTimersByTime(2 * 3_600_000);
    expect((await call()).status).toBe(502);
  });
});
