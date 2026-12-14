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

async function findClaimRefs(claimIdRaw: string, sourceRaw: string) {
  const cleanId = cleanStr(claimIdRaw);
  const strippedId = cleanId.replace(/^shop-/i, '');
  const candidateIds = Array.from(new Set([cleanId, strippedId].filter(Boolean)));
  const src = cleanLower(sourceRaw);

  const orderedCols =
    src === 'shop'
      ? ['pedidos', 'claims', 'seguimiento_claims']
      : ['claims', 'seguimiento_claims', 'pedidos'];

  const found: FirebaseFirestore.DocumentReference[] = [];

  for (const colName of orderedCols) {
    for (const docId of candidateIds) {
      const ref = db.collection(colName).doc(docId);
      const snap = await ref.get();
      if (snap.exists) {
        found.push(ref);
      }
    }
    if (found.length > 0) return found;

    for (const keyVal of candidateIds) {
      const byClaimKey = await db
        .collection(colName)
        .where('claim_key', '==', keyVal)
        .limit(5)
        .get();
      if (!byClaimKey.empty) {
        return byClaimKey.docs.map((d) => d.ref);
      }
    }
  }

  return found;
}

export async function POST(request: Request) {
  try {
    const decoded = await requireUser(request);
    if (cleanLower(decoded.email) !== 'liahwang1852@gmail.com') {
      return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
    }

    const body = await request.json();
    const action = cleanLower(body?.action || 'move_to_wallet');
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
        { error: 'El monto debe ser mayor a $0.00.' },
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

    if (action === 'apply_to_claim') {
      if (amount > currentWallet + 0.005) {
        return NextResponse.json(
          { error: 'Saldo insuficiente en la billetera virtual.' },
          { status: 400 }
        );
      }

      const refs = claimId ? await findClaimRefs(claimId, source) : [];
      if (refs.length === 0) {
        return NextResponse.json(
          { error: 'No se encontró el ítem en la base de datos.' },
          { status: 404 }
        );
      }

      const snap = await refs[0].get();
      const data = snap.data() || {};
      const total = round2(
        toNum(data.totalPrice ?? data.total_pagar ?? data.precio_total)
      );
      const prevPaid = round2(
        toNum(data.amountPaid ?? data.monto_abonado ?? data.abonado)
      );
      const nextPaid = round2(prevPaid + amount);
      const isFullyPaid = total > 0 && nextPaid >= total - 0.01;

      await Promise.all(
        refs.map((ref) =>
          ref.set(
            {
              amountPaid: nextPaid,
              monto_abonado: nextPaid,
              abonado: nextPaid,
              status: isFullyPaid ? 'Pagado' : 'Abonado',
              estado_pago: isFullyPaid ? 'Pagado' : 'Abonado',
            },
            { merge: true }
          )
        )
      );

      const nextWallet = round2(Math.max(0, currentWallet - amount));
      await targetUserRef.set(
        {
          walletBalance: nextWallet,
          saldo_billetera: nextWallet,
          updatedAt: new Date().toISOString(),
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
    }

    const nextWallet = round2(currentWallet + amount);

    if (claimId) {
      const refs = await findClaimRefs(claimId, source);
      const payload: Record<string, any> = {
        amountPaid: 0,
        monto_abonado: 0,
        abonado: 0,
        estado_pago: 'Sin pagar',
        status: keepCancelled ? 'Cancelado' : 'Pendiente',
      };
      if (keepCancelled) {
        payload.estado_confirmacion = 'Cancelado';
      }
      await Promise.all(refs.map((ref) => ref.set(payload, { merge: true })));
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
