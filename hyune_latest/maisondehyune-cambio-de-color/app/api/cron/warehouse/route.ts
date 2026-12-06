import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { db } from '@/lib/firebaseAdmin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  const supplied = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') || '';
  if (!secret || !supplied) return false;
  const a = Buffer.from(secret);
  const b = Buffer.from(supplied);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  const now = new Date();
  const nowIso = now.toISOString();
  const collection = db.collection('warehouse_receipts');
  let cursor: FirebaseFirestore.QueryDocumentSnapshot | undefined;
  let scanned = 0;
  let updated = 0;
  let notifications = 0;
  // Paginate so accounts with more than 500 active receipts are not silently skipped.
  while (true) {
    let query: FirebaseFirestore.Query = collection.where('status', '==', 'En almacén').orderBy('__name__').limit(400);
    if (cursor) query = query.startAfter(cursor);
    const snap = await query.get();
    if (snap.empty) break;
    scanned += snap.size;
    for (const doc of snap.docs) {
    const row: any = doc.data();
    const received = new Date(row.received_at);
    if (Number.isNaN(received.getTime())) continue;
    const age = Math.max(0, Math.floor((now.getTime() - received.getTime()) / 86400000));
    const dueDays = [20, 25, 28, 30].filter((day) => age >= day);
    if (!dueDays.length) continue;
    await db.runTransaction(async (tx) => {
      const fresh = await tx.get(doc.ref);
      if (!fresh.exists || fresh.get('status') !== 'En almacén') return;
      const refs = dueDays.map((day) => db.collection('notificaciones_joiners').doc(`warehouse-${doc.id}-day-${day}`));
      const auditRef = db.collection('audit_log').doc(`warehouse-${doc.id}-day-30`);
      const reads = await tx.getAll(...refs, ...(age >= 30 ? [auditRef] : []));
      if (age >= 30) tx.update(doc.ref, { status: 'Abandonado', abandoned_at: nowIso, updated_at: nowIso });
      dueDays.forEach((day, index) => {
        if (reads[index]?.exists) return;
        tx.create(refs[index], {
          user_email: row.joiner_email,
          tipo: day === 30 ? 'warehouse_abandoned' : 'warehouse_deadline',
          titulo: day === 30 ? 'Artículo marcado como abandonado' : `Aviso de almacén · día ${day}`,
          mensaje: day === 30
            ? `${row.item_name} alcanzó 30 días en almacén y quedó marcado como abandonado.`
            : `${row.item_name} lleva ${day} días en almacén. Coordina su envío o retiro antes del día 30.`,
          created_at: nowIso,
          leida: false,
          entity_id: doc.id,
          days_in_warehouse: age,
        });
        notifications++;
      });
      if (age >= 30 && !reads[dueDays.length]?.exists) {
        tx.create(auditRef, {
          action: 'warehouse_receipt_abandoned', entity: 'warehouse_receipts', entity_id: doc.id,
          actor: 'system', joiner_email: row.joiner_email, item_name: row.item_name, created_at: nowIso,
        });
      }
      if (age >= 30) updated++;
    });
    }
    cursor = snap.docs[snap.docs.length - 1];
    if (snap.size < 400) break;
  }
  return NextResponse.json({ ok: true, scanned, abandoned: updated, notifications, ran_at: nowIso });
}
