import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mockGetUser = vi.fn();
const mockFrom = vi.fn();
const mockRpc = vi.fn();

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
    rpc: mockRpc,
  })),
}));

import { getConfiguredGeminiModels } from '@/lib/voice/models';
import { POST } from './route';

function makeRequest(body: Record<string, unknown>, headers?: Record<string, string>) {
  return new NextRequest('http://localhost/api/voice/extract', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(headers || {}) },
    body: JSON.stringify(body),
  });
}

describe('Phase S1: /api/voice/extract security controls', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('returns 401 without an authenticated session', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: { message: 'No session' } });
    const res = await POST(makeRequest({ transcript: 'بعت منتج' }));
    expect(res.status).toBe(401);
  });

  it('returns 403 when client supplies an organizationId outside user memberships', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    mockFrom.mockReturnValue({
      select: () => ({
        eq: () => ({
          eq: async () => ({
            data: [{ organization_id: '11111111-1111-4111-8111-111111111111' }],
            error: null,
          }),
        }),
      }),
    });

    const res = await POST(
      makeRequest({
        organizationId: '22222222-2222-4222-8222-222222222222',
        transcript: 'بعت منتج',
      })
    );
    expect(res.status).toBe(403);
  });

  it('returns 429 when database rate limit is exceeded', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    mockFrom.mockReturnValue({
      select: () => ({
        eq: () => ({
          eq: async () => ({
            data: [{ organization_id: '11111111-1111-4111-8111-111111111111' }],
            error: null,
          }),
        }),
      }),
    });
    mockRpc.mockResolvedValue({
      data: { allowed: false, reason: 'user_rate_limit', user_count: 21 },
      error: null,
    });

    const res = await POST(makeRequest({ transcript: 'بعت منتج' }));
    expect(res.status).toBe(429);
  });

  it('returns 413 when audioBase64 exceeds hard size cap', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    const oversized = 'A'.repeat(1_400_010);
    const res = await POST(makeRequest({ audioBase64: oversized, audioMimeType: 'audio/wav' }));
    expect(res.status).toBe(413);
  });

  it('reads Gemini model list exclusively from AI_MODEL and AI_FALLBACK_MODELS', () => {
    delete process.env.AI_MODEL;
    delete process.env.AI_FALLBACK_MODELS;
    expect(getConfiguredGeminiModels()).toEqual([]);

    process.env.AI_MODEL = 'gemini-3.5-flash-lite';
    process.env.AI_FALLBACK_MODELS = 'gemini-3.5-flash, gemini-3.8-flash, gemini-3.5-flash-lite';
    expect(getConfiguredGeminiModels()).toEqual([
      'gemini-3.5-flash-lite',
      'gemini-3.5-flash',
      'gemini-3.8-flash',
    ]);
  });
});
