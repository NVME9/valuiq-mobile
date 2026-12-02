// inviteApi.ts — thin client for GET /api/invite/code (deal-ai-pro's
// lib/referrals.ts invite-friends growth loop, 2026-12-01). Lazily creates
// the signed-in user's own code+link server-side; this just fetches it and
// caches in memory for the session so re-opening the result screen or the
// Share Studio doesn't re-hit the network every time.
import { API_BASE } from "./api";

export interface InviteInfo {
  code: string;
  link: string;
  referredCount: number;
  rewardedCount: number;
}

let cached: { token: string; info: InviteInfo } | null = null;

export async function getInviteInfo(token: string | null | undefined): Promise<InviteInfo | null> {
  if (!token) return null;
  if (cached && cached.token === token) return cached.info;
  try {
    const r = await fetch(`${API_BASE}/api/invite/code?token=${encodeURIComponent(token)}`);
    const body = await r.json().catch(() => null);
    if (!r.ok || !body?.success || typeof body.code !== "string" || typeof body.link !== "string") return null;
    const info: InviteInfo = {
      code: body.code,
      link: body.link,
      referredCount: Number(body.referredCount) || 0,
      rewardedCount: Number(body.rewardedCount) || 0,
    };
    cached = { token, info };
    return info;
  } catch {
    return null;
  }
}
