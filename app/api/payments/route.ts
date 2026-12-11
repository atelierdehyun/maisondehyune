import { NextResponse } from 'next/server';
import { db, requireUser, requireAdmin } from '@/lib/firebaseAdmin';
import type { PaymentRecord } from '@/lib/types';

function toNum(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

async function applyAllocationsToClaims(
  tx: FirebaseFirestore.Transaction,
  allocations: Array<{ claimId: string; amount: number }>,
  claimIds: string[],
  fallbackAmount: number
) {
  const targetIds =
    allocations.length > 0
      ? allocations.map((a) => String(a.claimId))
      : claimIds.map((id) => String(id));

  let remainingFallback = fallbackAmount;

  for (const rawId of targetIds) {
    const specific = allocations.find((a) => String(a.claimId) === rawId);
    const claimRef = db.collection('claims').doc(rawId);
    const claimSnap = await tx.get(claimRef);

    if (claimSnap.exists) {
      const cData = claimSnap.data()!;
      const total = toNum(cData.totalPrice || 0);
      const currentPaid = toNum(cData.amountPaid || 0);
      const pending = Math.max(0, total - currentPaid);

      const applied = specific
        ? Math.min(toNum(specific.amount || 0), pending)
        : Math.min(remainingFallback, pending);

      if (!specific) {
        remainingFallback = Math.max(0, remainingFallback - applied);
      }

      const newPaid = round2(currentPaid + applied);
      const newStatus =
        newPaid >= total - 0.001 ? 'Pagado' : newPaid > 0 ? 'Abonado' : cData.status;

      tx.update(claimRef, { amountPaid: newPaid, status: newStatus });
      continue;
    }

    if (rawId.startsWith('shop-')) {
      const pedidoId = rawId.replace(/^shop-/, '');
      const pedidoRef = db.collection('pedidos').doc(pedidoId);
      const pedidoSnap = await tx.get(pedidoRef);

      if (pedidoSnap.exists) {
        const pData = pedidoSnap.data()!;
        const total = toNum(pData.totalPrice ?? pData.total ?? pData.precio ?? 0);
        const currentPaid = toNum(pData.amountPaid ?? pData.abonado ?? 0);
        const pending = Math.max(0, total - currentPaid);

        const applied = specific
          ? Math.min(toNum(specific.amount || 0), pending)
          : Math.min(remainingFallback, pending);

        if (!specific) {
          remainingFallback = Math.max(0, remainingFallback - applied);
        }

        const newPaid = round2(currentPaid + applied);
        const newStatus =
          newPaid >= total - 0.001 ? 'Pagado' : newPaid > 0 ? 'Abonado' : pData.status;

        tx.update(pedidoRef, {
          amountPaid: newPaid,
          abonado: newPaid,
          status: newStatus,
        });
      }
    }
  }
}

export async function POST(request: Request) {
  try {
    const decoded = await requireUser(request);
    const body = await request.json();

    const useWalletCredit = Boolean(body.useWalletCredit);
    const requestedCredit = Math.max(0, toNum(body.creditUsed || 0));
    const rawReceiptNum = String(body.receiptNumber || '').trim().toUpperCase();
    const rawPayerName = String(body.payerName || '').trim();
    const receiptImage = String(body.receiptImage || '').trim();
    const notes = String(body.notes || '').trim();
    const isInstallment = Boolean(body.isInstallment);

    const rawAllocations = Array.isArray(body.allocations) ? body.allocations : [];
    const allocations = rawAllocations
      .map((a: any) => ({
        claimId: String(a.claimId || ''),
        amount: toNum(a.amount || 0),
      }))
      .filter((a: any) => a.claimId && a.amount > 0);

    const claimIds: string[] =
      allocations.length > 0
        ? allocations.map((a: any) => a.claimId)
        : Array.isArray(body.claimIds)
        ? body.claimIds
        : [];

    const amount =
      allocations.length > 0
        ? round2(allocations.reduce((sum: number, a: any) => sum + a.amount, 0))
        : round2(toNum(body.amount || 0));

    if (amount <= 0 || claimIds.length === 0) {
      return NextResponse.json(
        { error: 'Selecciona al menos un artículo e indica cuánto vas a abonar.' },
        { status: 400 }
      );
    }

    const userRef = db.collection('users').doc(decoded.uid);
    const paymentRef = db.collection('payments').doc();
    const nowIso = new Date().toISOString();

    const payment = await db.runTransaction(async (tx) => {
      const userSnap = await tx.get(userRef);
      const userData = userSnap.exists ? (userSnap.data() as Record<string, any>) : {};
      const currentCredit = Math.max(0, toNum(userData?.creditBalance || 0));

      const creditUsed = useWalletCredit
        ? round2(Math.min(currentCredit, requestedCredit > 0 ? requestedCredit : amount, amount))
        : 0;
      const transferAmount = round2(Math.max(0, amount - creditUsed));
      const fullyPaidByWallet = transferAmount <= 0.001 && creditUsed > 0;

      if (!fullyPaidByWallet && (!rawReceiptNum || !rawPayerName || !receiptImage)) {
        throw new Error(
          'Completa el número de comprobante, titular y foto de transferencia por el saldo restante.'
        );
      }

      const receiptNumber =
        rawReceiptNum || `WALLET-${paymentRef.id.slice(0, 6).toUpperCase()}`;
      const payerName =
        rawPayerName || userData?.name || decoded.email || 'Saldo a favor (Billetera)';

      const receiptKey = receiptNumber.replace(/[^A-Z0-9]/g, '_');
      const receiptRef = db.collection('used_receipts').doc(receiptKey);

      if (rawReceiptNum) {
        const existingReceipt = await tx.get(receiptRef);
        if (existingReceipt.exists) {
          throw new Error(
            `El comprobante #${receiptNumber} ya fue registrado anteriormente. No se permiten duplicados.`
          );
        }
        tx.set(receiptRef, {
          receiptNumber,
          paymentId: paymentRef.id,
          userId: decoded.uid,
          createdAt: nowIso,
        });
      }

      if (creditUsed > 0) {
        const nextCredit = round2(Math.max(0, currentCredit - creditUsed));
        const prevHistory = Array.isArray(userData?.walletHistory) ? userData.walletHistory : [];
        tx.set(
          userRef,
          {
            creditBalance: nextCredit,
            walletHistory: [
              {
                id: `${Date.now()}_${paymentRef.id}`,
                type: 'debit_payment',
                amount: creditUsed,
                paymentId: paymentRef.id,
                description: `Saldo a favor reservado en solicitud de pago (${claimIds.length} ítem(s))`,
                createdAt: nowIso,
              },
              ...prevHistory,
            ],
          },
          { merge: true }
        );
      }

      const walletNote =
        creditUsed > 0
          ? `[Usa $${creditUsed.toFixed(2)} de billetera${
              transferAmount > 0 ? ` + $${transferAmount.toFixed(2)} transferencia` : ' (100% billetera)'
            }]`
          : '';
      const combinedNotes = [walletNote, notes].filter(Boolean).join(' ');

      const record: any = {
        id: paymentRef.id,
        receiptNumber,
        userId: decoded.uid,
        joinerCode: userData?.joinerCode || 'JOINER',
        joinerName: userData?.name || decoded.email || 'Joiner',
        claimIds,
        allocations,
        amount,
        creditUsed,
        transferAmount,
        isInstallment,
        payerName,
        receiptImage,
        notes: combinedNotes,
        status: 'Pendiente',
        createdAt: nowIso,
      };

      tx.set(paymentRef, record);
      return record as PaymentRecord;
    });

    return NextResponse.json({ payment }, { status: 201 });
  } catch (err: any) {
    const msg = err?.message || 'Error al registrar el pago';
    const status = msg === 'UNAUTHORIZED' ? 401 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function PATCH(request: Request) {
  try {
    await requireAdmin(request);
    const body = await request.json();
    const paymentId = String(body.paymentId || '').trim();
    const approve = Boolean(body.approve);

    if (!paymentId) {
      return NextResponse.json({ error: 'Falta paymentId' }, { status: 400 });
    }

    const paymentRef = db.collection('payments').doc(paymentId);

    await db.runTransaction(async (tx) => {
      const paySnap = await tx.get(paymentRef);
      if (!paySnap.exists) throw new Error('Pago no encontrado');
      const payData = paySnap.data() as any;

      if (payData.status !== 'Pendiente') {
        throw new Error('Este comprobante ya fue procesado.');
      }

      if (!approve) {
        const creditUsed = toNum(payData.creditUsed || 0);
        if (creditUsed > 0 && payData.userId) {
          const userRef = db.collection('users').doc(String(payData.userId));
          const userSnap = await tx.get(userRef);
          if (userSnap.exists) {
            const uData = userSnap.data() || {};
            const restoredCredit = round2(toNum(uData.creditBalance || 0) + creditUsed);
            const prevHistory = Array.isArray(uData.walletHistory) ? uData.walletHistory : [];
            tx.set(
              userRef,
              {
                creditBalance: restoredCredit,
                walletHistory: [
                  {
                    id: `${Date.now()}_refund_${paymentId}`,
                    type: 'refund_rejected_payment',
                    amount: creditUsed,
                    paymentId,
                    description: `Devolución de saldo a favor por pago rechazado #${payData.receiptNumber || ''}`,
                    createdAt: new Date().toISOString(),
                  },
                  ...prevHistory,
                ],
              },
              { merge: true }
            );
          }
        }

        tx.update(paymentRef, {
          status: 'Rechazado',
          rejectedAt: new Date().toISOString(),
        });
        const receiptKey = String(payData.receiptNumber || '').replace(/[^A-Z0-9]/g, '_');
        if (receiptKey) {
          tx.delete(db.collection('used_receipts').doc(receiptKey));
        }
        return;
      }

      const allocations: Array<{ claimId: string; amount: number }> = Array.isArray(
        payData.allocations
      )
        ? payData.allocations
        : [];
      const claimIds: string[] = Array.isArray(payData.claimIds)
        ? payData.claimIds.map((id: any) => String(id))
        : [];

      await applyAllocationsToClaims(
        tx,
        allocations,
        claimIds,
        toNum(payData.amount || 0)
      );

      tx.update(paymentRef, {
        status: 'Aprobado',
        approvedAt: new Date().toISOString(),
      });
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err: any) {
    const msg = err?.message || 'Error al procesar pago';
    const status = msg === 'FORBIDDEN' ? 403 : msg === 'UNAUTHORIZED' ? 401 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function DELETE(request: Request) {
  try {
    await requireAdmin(request);
    const { searchParams } = new URL(request.url);
    let paymentId = String(searchParams.get('paymentId') || '').trim();

    if (!paymentId) {
      try {
        const body = await request.json();
        paymentId = String(body?.paymentId || '').trim();
      } catch {}
    }

    if (!paymentId) {
      return NextResponse.json({ error: 'Falta paymentId' }, { status: 400 });
    }

    await db.runTransaction(async (tx) => {
      let payRef = db.collection('payments').doc(paymentId);
      let paySnap = await tx.get(payRef);

      if (!paySnap.exists) {
        const legacyRef = db.collection('comprobantes_pago').doc(paymentId);
        const legacySnap = await tx.get(legacyRef);
        if (!legacySnap.exists) {
          throw new Error('Comprobante no encontrado');
        }
        payRef = legacyRef;
        paySnap = legacySnap;
      }

      const payData = paySnap.data() as any;

      if (payData.status === 'Aprobado') {
        const allocations: Array<{ claimId: string; amount: number }> = Array.isArray(
          payData.allocations
        )
          ? payData.allocations
          : [];

        const targetIds =
          allocations.length > 0
            ? allocations.map((a) => String(a.claimId))
            : Array.isArray(payData.claimIds)
            ? payData.claimIds.map((id: any) => String(id))
            : [];

        let remainingFallback = toNum(payData.amount || 0);

        for (const rawId of targetIds) {
          const claimRef = db.collection('claims').doc(rawId);
          const claimSnap = await tx.get(claimRef);
          if (!claimSnap.exists) continue;

          const cData = claimSnap.data()!;
          const specific = allocations.find((a) => String(a.claimId) === rawId);
          const currentPaid = toNum(cData.amountPaid || 0);
          const revertAmount = specific
            ? Math.min(toNum(specific.amount || 0), currentPaid)
            : Math.min(remainingFallback, currentPaid);

          if (!specific) {
            remainingFallback = Math.max(0, remainingFallback - revertAmount);
          }

          const newPaid = Math.max(0, round2(currentPaid - revertAmount));
          const total = toNum(cData.totalPrice || 0);
          const newStatus =
            newPaid >= total - 0.001 ? 'Pagado' : newPaid > 0 ? 'Abonado' : 'Pendiente';

          tx.update(claimRef, { amountPaid: newPaid, status: newStatus });
        }
      }

      const creditUsed = toNum(payData.creditUsed || 0);
      if (creditUsed > 0 && payData.userId && payData.status !== 'Rechazado') {
        const userRef = db.collection('users').doc(String(payData.userId));
        const userSnap = await tx.get(userRef);
        if (userSnap.exists) {
          const uData = userSnap.data() || {};
          const restoredCredit = round2(toNum(uData.creditBalance || 0) + creditUsed);
          tx.set(userRef, { creditBalance: restoredCredit }, { merge: true });
        }
      }

      const receiptKey = String(payData.receiptNumber || '').replace(
        /[^A-Z0-9]/g,
        '_'
      );
      if (receiptKey) {
        tx.delete(db.collection('used_receipts').doc(receiptKey));
      }

      tx.delete(payRef);
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err: any) {
    const msg = err?.message || 'Error al eliminar el comprobante';
    const status = msg === 'FORBIDDEN' ? 403 : msg === 'UNAUTHORIZED' ? 401 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
