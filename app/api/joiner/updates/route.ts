import { NextResponse } from 'next/server';
import { db, requireUser } from '@/lib/firebaseAdmin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const normalizeEmail = (value: unknown) => String(value ?? '').trim().toLowerCase();
const cleanStr = (value: unknown) => String(value ?? '').trim();

const globalUpdates = globalThis as unknown as {
  __hyuneProdGoMap?: { ts: number; map: Map<string, string> };
};

export async function GET(request: Request) {
  try {
    const decoded = await requireUser(request);
    const { searchParams } = new URL(request.url);
    const povUid = cleanStr(searchParams.get('povUid'));
    const isAdminUser = normalizeEmail(decoded.email) === 'liahwang1852@gmail.com';

    let targetUid = cleanStr(decoded.uid);
    let email = normalizeEmail(decoded.email);

    if (isAdminUser && povUid) {
      targetUid = povUid;
      const targetUserSnap = await db.collection('users').doc(povUid).get();
      if (targetUserSnap.exists && targetUserSnap.data()?.email) {
        email = normalizeEmail(targetUserSnap.data()?.email);
      } else if (povUid.includes('@')) {
        email = normalizeEmail(povUid);
      }
    }

    let joinerCode = '';
    const userSnap = targetUid ? await db.collection('users').doc(targetUid).get() : null;
    if (userSnap?.exists) {
      const uData = userSnap.data() || {};
      if (!email && uData.email) email = normalizeEmail(uData.email);
      joinerCode = cleanStr(uData.joinerCode || uData.codigo_joiner || uData.codigo).toUpperCase();
    }

    if (!email && !targetUid && !joinerCode) {
      throw new Error('UNAUTHORIZED');
    }

    const snaps = await Promise.all([
      email
        ? db.collection('seguimiento_claims').where('user_email', '==', email).get()
        : Promise.resolve({ docs: [] } as any),
      email
        ? db.collection('seguimiento_claims').where('email', '==', email).get()
        : Promise.resolve({ docs: [] } as any),
      targetUid
        ? db.collection('seguimiento_claims').where('userId', '==', targetUid).get()
        : Promise.resolve({ docs: [] } as any),
      joinerCode
        ? db.collection('seguimiento_claims').where('codigo_joiner', '==', joinerCode).get()
        : Promise.resolve({ docs: [] } as any),
      targetUid
        ? db.collection('claims').where('userId', '==', targetUid).get()
        : Promise.resolve({ docs: [] } as any),
      email
        ? db.collection('claims').where('email', '==', email).get()
        : Promise.resolve({ docs: [] } as any),
    ]);

    const claimDocsMap = new Map<string, any>();
    snaps.forEach((s: any) => {
      s.docs.forEach((d: any) => {
        claimDocsMap.set(d.id, d.data());
      });
    });

    const productMembership = new Map<string, boolean>();
    const directGoIds = new Set<string>();

    for (const data of Array.from(claimDocsMap.values())) {
      const isCancelled =
        normalizeEmail(data.estado_confirmacion) === 'cancelado' ||
        normalizeEmail(data.status) === 'cancelado';
      if (isCancelled) continue;

      const directGo = cleanStr(data.go_id || data.goId);
      if (directGo) directGoIds.add(directGo);

      const key = cleanStr(data.claim_key || data.itemId || data.producto_id || '');
      if (key) {
        const split = key.indexOf('-');
        const baseId = split > 0 ? key.slice(0, split) : key;
        if (baseId) productMembership.set(baseId, true);
      }
    }

    if (!globalUpdates.__hyuneProdGoMap || Date.now() - globalUpdates.__hyuneProdGoMap.ts > 120_000) {
      globalUpdates.__hyuneProdGoMap = { ts: Date.now(), map: new Map<string, string>() };
    }
    const prodGoMap = globalUpdates.__hyuneProdGoMap.map;

    const missingIds = Array.from(productMembership.entries())
      .filter(([pid, active]) => active && !prodGoMap.has(pid))
      .map(([pid]) => pid);

    if (missingIds.length > 0) {
      const refs = missingIds.map((pid) => db.collection('productos').doc(pid));
      const prodSnaps = await db.getAll(...refs);
      for (const pSnap of prodSnaps) {
        if (pSnap.exists) {
          prodGoMap.set(pSnap.id, cleanStr(pSnap.data()?.go_id));
        }
      }
    }

    const goIds = new Set<string>(directGoIds);
    for (const [productId, isActiveClaim] of Array.from(productMembership.entries())) {
      const goId = prodGoMap.get(productId);
      if (goId && isActiveClaim) goIds.add(goId);
    }

    const ids = Array.from(goIds).filter(Boolean);
    const updates: any[] = [];
    for (let i = 0; i < ids.length; i += 30) {
      const batch = ids.slice(i, i + 30);
      const uSnap = await db
        .collection('operaciones_actualizaciones')
        .where('go_id', 'in', batch)
        .get();
      updates.push(...uSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() })));
    }

    updates.sort((a, b) =>
      String(b.created_at || '').localeCompare(String(a.created_at || ''))
    );

    return NextResponse.json(
      { data: updates },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  } catch (error: any) {
    const message = error?.message || 'ERROR';
    return NextResponse.json(
      { error: message },
      {
        status: message === 'UNAUTHORIZED' ? 401 : 403,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  }
}
