import { NextResponse } from 'next/server';
import { db, requireUser } from '@/lib/firebaseAdmin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const normalizeEmail = (value: unknown) => String(value ?? '').trim().toLowerCase();

const globalUpdates = globalThis as unknown as {
  __hyuneUpdatesCache?: Map<string, { ts: number; data: any[] }>;
  __hyuneProdGoMap?: { ts: number; map: Map<string, string> };
};
const updatesCache =
  globalUpdates.__hyuneUpdatesCache ??
  (globalUpdates.__hyuneUpdatesCache = new Map<string, { ts: number; data: any[] }>());

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    const email = normalizeEmail(user.email);
    if (!email) throw new Error('UNAUTHORIZED');

    const hit = updatesCache.get(email);
    if (hit && Date.now() - hit.ts < 300_000) {
      return NextResponse.json({ data: hit.data }, {
        headers: { 'Cache-Control': 'private, max-age=180' },
      });
    }

    const tracking = await db.collection('seguimiento_claims')
      .where('user_email', '==', email).get();
    const productMembership = new Map<number, boolean>();
    for (const claimDoc of tracking.docs) {
      const key = String(claimDoc.data().claim_key || '');
      const split = key.indexOf('-');
      if (split > 0) {
        const id = Number(key.slice(0, split));
        if (Number.isSafeInteger(id) && id > 0) {
          const active = claimDoc.data().estado_confirmacion !== 'Cancelado';
          productMembership.set(id, Boolean(productMembership.get(id) || active));
        }
      }
    }

    if (!globalUpdates.__hyuneProdGoMap || Date.now() - globalUpdates.__hyuneProdGoMap.ts > 600_000) {
      globalUpdates.__hyuneProdGoMap = { ts: Date.now(), map: new Map<string, string>() };
    }
    const prodGoMap = globalUpdates.__hyuneProdGoMap.map;

    const missingIds = Array.from(productMembership.entries())
      .filter(([pid, active]) => active && !prodGoMap.has(String(pid)))
      .map(([pid]) => String(pid));

    if (missingIds.length > 0) {
      const refs = missingIds.map((pid) => db.collection('productos').doc(pid));
      const snaps = await db.getAll(...refs);
      for (const snap of snaps) {
        if (snap.exists) {
          prodGoMap.set(snap.id, String(snap.data()?.go_id ?? '').trim());
        }
      }
    }

    const goIds = new Set<string>();
    for (const [productId, isActiveClaim] of Array.from(productMembership.entries())) {
      const goId = prodGoMap.get(String(productId));
      if (goId && isActiveClaim) goIds.add(goId);
    }

    const ids = Array.from(goIds);
    const updates: any[] = [];
    for (let i = 0; i < ids.length; i += 30) {
      const batch = ids.slice(i, i + 30);
      const snap = await db.collection('operaciones_actualizaciones')
        .where('go_id', 'in', batch).get();
      updates.push(...snap.docs.map((doc) => ({ id: doc.id, ...doc.data() })));
    }
    updates.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));

    updatesCache.set(email, { ts: Date.now(), data: updates });

    return NextResponse.json({ data: updates }, {
      headers: { 'Cache-Control': 'private, max-age=180' },
    });
  } catch (error: any) {
    const message = error?.message || 'ERROR';
    return NextResponse.json({ error: message }, {
      status: message === 'UNAUTHORIZED' ? 401 : 403,
      headers: { 'Cache-Control': 'private, no-store' },
    });
  }
}
