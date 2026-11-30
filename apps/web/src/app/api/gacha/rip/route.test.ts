import { describe, expect, it, vi } from 'vitest';
import { POST } from './route';

vi.mock('@/lib/gacha-packs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/gacha-packs')>();
  return { ...actual, drawPrize: vi.fn(() => actual.GACHA_PRIZES[0]) };
});

function ripRequest(packId: unknown) {
  return new Request('http://localhost/api/gacha/rip', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'http://localhost' },
    body: JSON.stringify({ packId }),
  });
}

describe('POST /api/gacha/rip', () => {
  it('draws a prize for a known pack', async () => {
    const { drawPrize } = await import('@/lib/gacha-packs');
    const res = await POST(ripRequest('oracle'));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.packId).toBe('oracle');
    expect(data.prize).toEqual({ productId: 'prod-x-ux-05-complete-loose', listingId: 'bx-225' });
    expect(data.rollId).toEqual(expect.any(String));
    expect(data.rolledAt).toEqual(expect.any(String));
    expect(drawPrize).toHaveBeenCalled();
  });

  it('rejects an unknown pack', async () => {
    const res = await POST(ripRequest('mystery'));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Unknown pack' });
  });

  it('rejects a missing pack id', async () => {
    const res = await POST(new Request('http://localhost/api/gacha/rip', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost' },
      body: JSON.stringify({}),
    }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'packId is required' });
  });
});
