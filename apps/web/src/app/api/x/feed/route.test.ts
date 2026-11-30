import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

function fxtwitterResponse(id: string, handle = 'ripbeysio') {
  return {
    tweet: {
      id,
      text: 'New drop',
      created_at: '2026-10-01T00:00:00.000Z',
      likes: 5,
      replies: 2,
      retweets: 1,
      views: 100,
      author: { screen_name: handle, name: 'Rip Beys' },
      media: { all: [{ type: 'photo', url: 'https://example.com/a.jpg', width: 100, height: 50 }] },
    },
  };
}

describe('GET /api/x/feed', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.resetModules();
  });

  it('returns hydrated posts from the bootstrap timeline', async () => {
    fetchMock.mockImplementation(async (url: string | URL) => {
      const target = String(url);
      if (target.startsWith('https://r.jina.ai/')) {
        return new Response('denied', { status: 503 });
      }
      const match = target.match(/status\/(\d+)/);
      if (match && target.startsWith('https://api.fxtwitter.com/')) {
        return Response.json(fxtwitterResponse(match[1]));
      }
      return new Response('', { status: 404 });
    });

    const { GET } = await import('./route');
    const res = await GET();
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.handle).toBe('ripbeysio');
    expect(data.profileUrl).toBe('https://x.com/ripbeysio');
    expect(data.source).toBe('live');
    expect(data.posts.length).toBeGreaterThan(0);
    expect(data.posts[0]).toMatchObject({
      id: expect.any(String),
      url: expect.stringContaining('https://x.com/'),
      author: { handle: 'ripbeysio' },
      media: [{ type: 'photo', url: 'https://example.com/a.jpg' }],
    });
  });

  it('filters posts from other authors and serves cached payloads', async () => {
    let calls = 0;
    fetchMock.mockImplementation(async (url: string | URL) => {
      const target = String(url);
      if (target.startsWith('https://r.jina.ai/')) return new Response('', { status: 503 });
      const match = target.match(/status\/(\d+)/);
      calls += 1;
      if (match && target.startsWith('https://api.fxtwitter.com/')) {
        const handle = match[1].startsWith('20827') ? 'someoneelse' : 'ripbeysio';
        return Response.json(fxtwitterResponse(match[1], handle));
      }
      return new Response('', { status: 404 });
    });

    const mod = await import('./route');
    const first = await (await mod.GET()).json();
    expect(first.posts.every((p: { author: { handle: string } }) => p.author.handle === 'ripbeysio')).toBe(true);

    const callsAfterFirst = calls;
    await mod.GET();
    expect(calls).toBe(callsAfterFirst);
  });

  it('returns an empty payload without failing when upstreams fail', async () => {
    fetchMock.mockImplementation(async () => new Response('', { status: 500 }));
    const { GET } = await import('./route');
    const res = await GET();
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.posts).toEqual([]);
    expect(data.profileUrl).toBe('https://x.com/ripbeysio');
  });
});
