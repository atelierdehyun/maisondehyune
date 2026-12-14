import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { db, requireUser } from '@/lib/firebaseAdmin';

export const dynamic = 'force-dynamic';

function cleanStr(v: unknown): string {
  return String(v || '').trim();
}

function cleanLower(v: unknown): string {
  return cleanStr(v).toLowerCase();
}

function toNum(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

async function updateClaimZeroPaid(
  claimIdRaw: string,
  sourceRaw: string,
  keepCancelled: boolean
): Promise<boolean> {
  const cleanId = cleanStr(claimIdRaw);
  if (!cleanId) return false;

  const strippedId = cleanId.replace(/^shop-/i, '');
  const candidateIds = Array.from(new Set([cleanId, strippedId].filter(Boolean)));
  const src = cleanLower(sourceRaw);

  const orderedCols =
    src === 'shop'
      ? ['pedidos', 'claims', 'seguimiento_claims']
      : ['claims', 'seguimiento_claims', 'pedidos'];

  const payload: Record<string, any> = {
    amountPaid: 0,
    monto_abonado: 0,
    abonado: 0,
    estado_pago: 'Sin pagar',
  };
  if (keepCancelled) {
    payload.status = 'Cancelado';
    payload.estado_confirmacion = 'Cancelado';
  } else {
    payload.status = 'Pendiente';
  }

  for (const colName of orderedCols) {
    for (const docId of candidateIds) {
      const ref = db.collection(colName).doc(docId);
      const snap = await ref.get();
      if (snap.exists) {
        await ref.set(payload, { merge: true });
        return true;
      }
    }

    const byClaimKey = await db
      .collection(colName)
      .where('claim_key', '==', cleanId)
      .limit(5)
      .get();
    if (!byClaimKey.empty) {
      await Promise.all(
        byClaimKey.docs.map((d) => d.ref.set(payload, { merge: true }))
      );
      return true;
    }

    if (strippedId !== cleanId) {
      const byStripped = await db
        .collection(colName)
        .where('claim_key', '==', strippedId)
        .limit(5)
        .get();
      if (!byStripped.empty) {
        await Promise.all(
          byStripped.docs.map((d) => d.ref.set(payload, { merge: true }))
        );
        return true;
      }
    }
  }

  return false;
}

export async function POST(request: Request) {
  try {
    const decoded = await requireUser(request);
    if (cleanLower(decoded.email) !== 'liahwang1852@gmail.com') {
      return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
    }

    const body = await request.json();
    const uid = cleanStr(body?.uid);
    const userEmail = cleanLower(body?.userEmail);
    const claimId = cleanStr(body?.claimId);
    const source = cleanStr(body?.source);
    const amount = round2(Math.max(0, toNum(body?.amount)));
    const keepCancelled = Boolean(body?.keepCancelled);

    if (!uid && !userEmail) {
      return NextResponse.json(
        { error: 'Falta el UID o correo de la joiner.' },
        { status: 400 }
      );
    }

    if (amount <= 0) {
      return NextResponse.json(
        { error: 'El monto a mover a billetera debe ser mayor a $0.00.' },
        { status: 400 }
      );
    }

    let targetUserRef = uid ? db.collection('users').doc(uid) : null;
    let userSnap = targetUserRef ? await targetUserRef.get() : null;

    if ((!userSnap || !userSnap.exists) && userEmail) {
      const byEmail = await db
        .collection('users')
        .where('email', '==', userEmail)
        .limit(1)
        .get();
      if (!byEmail.empty) {
        targetUserRef = byEmail.docs[0].ref;
        userSnap = byEmail.docs[0];
      }
    }

    if (!targetUserRef) {
      targetUserRef = db.collection('users').doc(uid || userEmail);
      userSnap = await targetUserRef.get();
    }

    const currentWallet = round2(
      Math.max(
        0,
        toNum(
          userSnap?.data()?.walletBalance ??
            userSnap?.data()?.saldo_billetera ??
            0
        )
      )
    );
    const nextWallet = round2(currentWallet + amount);

    if (claimId) {
      await updateClaimZeroPaid(claimId, source, keepCancelled);
    }

    await targetUserRef.set(
      {
        walletBalance: nextWallet,
        saldo_billetera: nextWallet,
        updatedAt: new Date().toISOString(),
        walletIncrementLast: FieldValue.increment(amount),
      },
      { merge: true }
    );

    return NextResponse.json(
      {
        ok: true,
        walletBalance: nextWallet,
        saldo_billetera: nextWallet,
      },
      { status: 200 }
    );
  } catch (err: any) {
    const status = err?.message === 'UNAUTHORIZED' ? 401 : 500;
    return NextResponse.json(
      { error: err?.message || 'Error al guardar en la base de datos.' },
      { status }
    );
  }
}
