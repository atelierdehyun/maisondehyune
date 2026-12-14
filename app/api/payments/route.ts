import { NextResponse } from 'next/server';
import { db, requireUser, requireAdmin } from '@/lib/firebaseAdmin';
import type { PaymentRecord, PaymentStageKey, StagePaymentStatus } from '@/lib/types';

function toNum(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function normalizeStageKey(v: unknown): PaymentStageKey {
  const s = String(v || '').trim();
  if (s === 'stage2' || s === 'stage3') return s;
  return 'stage1';
}

function stageStatusFromAmounts(
  enabled: boolean,
  amount: number,
  paid: number
): StagePaymentStatus {
  if (!enabled) return 'No habilitado';
  if (amount > 0 && paid >= amount - 0.001) return 'Pagado completo';
  if (paid > 0) return 'Pagado parcial';
  return 'Pendiente de pago';
}

function ensureClaimStages(cData: Record<string, any>) {
  const existing =
    cData.paymentStages && typeof cData.paymentStages === 'object'
      ? cData.paymentStages
      : {};
  const total = toNum(cData.totalPrice || 0);
  const currentPaid = toNum(cData.amountPaid || 0);

  const s1Amount =
    existing.stage1?.amount !== undefined ? round2(toNum(existing.stage1.amount)) : total;
  const s1Paid =
    existing.stage1?.paid !== undefined
      ? round2(toNum(existing.stage1.paid))
      : round2(Math.min(s1Amount, currentPaid));

  const s2Enabled = Boolean(existing.stage2?.enabled);
  const s2Amount = round2(toNum(existing.stage2?.amount || 0));
  const s2Paid = round2(toNum(existing.stage2?.paid || 0));

  const s3Enabled = Boolean(existing.stage3?.enabled);
  const s3Amount = round2(toNum(existing.stage3?.amount || 0));
  const s3Paid = round2(toNum(existing.stage3?.paid || 0));

  return {
    stage1: {
      enabled: true,
      label: String(existing.stage1?.label || 'P1 - Inicial'),
      amount: s1Amount,
      paid: s1Paid,
      status: stageStatusFromAmounts(true, s1Amount, s1Paid),
    },
    stage2: {
      enabled: s2Enabled,
      label: String(existing.stage2?.label || 'P2 - Traída y Fees/Impuestos'),
      amount: s2Amount,
      paid: s2Paid,
      status: stageStatusFromAmounts(s2Enabled, s2Amount, s2Paid),
    },
    stage3: {
      enabled: s3Enabled,
      label: String(existing.stage3?.label || 'P3 - Ruta EE. UU. -> Ecuador'),
      amount: s3Amount,
      paid: s3Paid,
      status: stageStatusFromAmounts(s3Enabled, s3Amount, s3Paid),
    },
  };
}

async function applyAllocationsToClaims(
  tx: FirebaseFirestore.Transaction,
  allocations: Array<{ claimId: string; stage?: PaymentStageKey; amount: number }>,
  claimIds: string[],
  fallbackAmount: number,
  fallbackStage: PaymentStageKey,
  payMeta: { userId?: string; userEmail?: string; joinerName?: string }
) {
  const targetIds =
    allocations.length > 0
      ? allocations.map((a) => String(a.claimId))
      : claimIds.map((id) => String(id));

  let remainingFallback = fallbackAmount;

  for (const rawId of targetIds) {
    const specific = allocations.find((a) => String(a.claimId) === rawId);
    const stageKey: PaymentStageKey = normalizeStageKey(
      specific?.stage || fallbackStage
    );

    const claimRef = db.collection('claims').doc(rawId);
    const claimSnap = await tx.get(claimRef);

    if (claimSnap.exists) {
      const cData = claimSnap.data()!;
      const stages = ensureClaimStages(cData);
      const targetStage = stages[stageKey];

      const stageCap =
        targetStage.amount > 0
          ? Math.max(0, round2(targetStage.amount - targetStage.paid))
          : Math.max(
              0,
              round2(toNum(cData.totalPrice || 0) - toNum(cData.amountPaid || 0))
            );

      const requested = specific ? toNum(specific.amount || 0) : remainingFallback;
      const applied =
        specific && targetStage.amount <= 0
          ? Math.max(0, round2(requested))
          : Math.min(round2(requested), stageCap);

      if (!specific) {
        remainingFallback = Math.max(0, round2(remainingFallback - applied));
      }

      const nextStagePaid = round2(targetStage.paid + applied);
      const nextStageAmount = targetStage.amount > 0 ? targetStage.amount : nextStagePaid;

      stages[stageKey] = {
        ...targetStage,
        enabled: true,
        amount: nextStageAmount,
        paid: nextStagePaid,
        status: stageStatusFromAmounts(true, nextStageAmount, nextStagePaid),
      };

      const totalPaidAcrossStages = round2(
        stages.stage1.paid + stages.stage2.paid + stages.stage3.paid
      );
      const totalCommittedAcrossStages = round2(
        Math.max(
          toNum(cData.totalPrice || 0),
          stages.stage1.amount +
            (stages.stage2.enabled ? stages.stage2.amount : 0) +
            (stages.stage3.enabled ? stages.stage3.amount : 0)
        )
      );

      const newStatus =
        totalPaidAcrossStages >= totalCommittedAcrossStages - 0.001
          ? 'Pagado'
          : totalPaidAcrossStages > 0
          ? 'Abonado'
          : cData.status;

      tx.update(claimRef, {
        paymentStages: stages,
        amountPaid: totalPaidAcrossStages,
        totalPrice: totalCommittedAcrossStages,
        status: newStatus,
      });
      continue;
    }

    // Soporte para ítems de Tienda (pedidos) con o sin prefijo "shop-"
    const pedidoId = rawId.startsWith('shop-') ? rawId.replace(/^shop-/, '') : rawId;
    const pedidoRef = db.collection('pedidos').doc(pedidoId);
    const pedidoSnap = await tx.get(pedidoRef);

    if (pedidoSnap.exists) {
      const pData = pedidoSnap.data()!;
      const total = toNum(
        pData.totalPrice ?? pData.total ?? pData.total_pagar ?? pData.precio ?? 0
      );
      const currentPaid = toNum(pData.amountPaid ?? pData.abonado ?? pData.monto_abonado ?? 0);
      const pending = Math.max(0, round2(total - currentPaid));

      const applied = specific
        ? Math.min(round2(toNum(specific.amount || 0)), pending)
        : Math.min(round2(remainingFallback), pending);

      if (!specific) {
        remainingFallback = Math.max(0, round2(remainingFallback - applied));
      }

      const newPaid = round2(currentPaid + applied);
      const isFullyPaid = total > 0 && newPaid >= total - 0.001;
      const newStatus = isFullyPaid ? 'Pagado' : newPaid > 0 ? 'Abonado' : pData.status;

      tx.set(
        pedidoRef,
        {
          amountPaid: newPaid,
          abonado: newPaid,
          monto_abonado: newPaid,
          status: newStatus,
          estado_pago: isFullyPaid ? 'Pagado' : newPaid > 0 ? 'Abonado parcial' : pData.estado_pago,
        },
        { merge: true }
      );
      continue;
    }

    // Respaldo para claims heredados en seguimiento_claims / claims_integrantes
    const segRef = db.collection('seguimiento_claims').doc(rawId);
    const segSnap = await tx.get(segRef);
    const prevPaid = segSnap.exists
      ? toNum(segSnap.data()?.monto_abonado ?? segSnap.data()?.amountPaid ?? 0)
      : 0;
    const applied = specific
      ? round2(toNum(specific.amount || 0))
      : round2(remainingFallback);

    if (!specific) {
      remainingFallback = Math.max(0, round2(remainingFallback - applied));
    }

    const nextPaid = round2(prevPaid + applied);
    tx.set(
      segRef,
      {
        claim_key: rawId,
        user_email: payMeta.userEmail || '',
        userId: payMeta.userId || '',
        joinerName: payMeta.joinerName || '',
        monto_abonado: nextPaid,
        amountPaid: nextPaid,
        estado_pago: nextPaid > 0 ? 'Abonado' : 'Sin pagar',
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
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
    const defaultStage = normalizeStageKey(body.stage);

    const rawAllocations = Array.isArray(body.allocations) ? body.allocations : [];
    const allocations = rawAllocations
      .map((a: any) => ({
        claimId: String(a.claimId || ''),
        stage: normalizeStageKey(a.stage || defaultStage),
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
        userEmail: decoded.email || userData?.email || '',
        joinerCode: userData?.joinerCode || 'JOINER',
        joinerName: userData?.name || decoded.email || 'Joiner',
        claimIds,
        allocations,
        stage: allocations[0]?.stage || defaultStage,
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

    await db.runTransaction(async (tx) => {
      let payRef = db.collection('payments').doc(paymentId);
      let paySnap = await tx.get(payRef);

      if (!paySnap.exists) {
        const compRef = db.collection('comprobantes_pago').doc(paymentId);
        const compSnap = await tx.get(compRef);
        if (!compSnap.exists) throw new Error('Pago no encontrado');
        payRef = compRef;
        paySnap = compSnap;
      }

      const payData = paySnap.data() as any;
      const currentStatus = String(payData.status || '').toLowerCase();

      if (currentStatus === 'aprobado' || currentStatus === 'verificado' || currentStatus === 'rechazado') {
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

        tx.update(payRef, {
          status: 'Rechazado',
          rejectedAt: new Date().toISOString(),
        });
        const receiptKey = String(payData.receiptNumber || '').replace(/[^A-Z0-9]/g, '_');
        if (receiptKey) {
          tx.delete(db.collection('used_receipts').doc(receiptKey));
        }
        return;
      }

      const itemsDetalle = Array.isArray(payData.items_detalle) ? payData.items_detalle : [];
      const allocations: Array<{
        claimId: string;
        stage?: PaymentStageKey;
        amount: number;
      }> = Array.isArray(payData.allocations) && payData.allocations.length > 0
        ? payData.allocations
        : itemsDetalle
            .map((it: any) => ({
              claimId: String(it?.claimKey || it?.idUnico || ''),
              stage: normalizeStageKey(it?.stage || payData.stage),
              amount: toNum(it?.monto ?? it?.amount ?? 0),
            }))
            .filter((a: any) => a.claimId && a.amount > 0);

      const claimIds: string[] =
        allocations.length > 0
          ? allocations.map((a) => String(a.claimId))
          : Array.isArray(payData.claimIds)
          ? payData.claimIds.map((id: any) => String(id))
          : itemsDetalle
              .map((it: any) => String(it?.claimKey || it?.idUnico || ''))
              .filter(Boolean);

      const fallbackStage = normalizeStageKey(payData.stage);

      await applyAllocationsToClaims(
        tx,
        allocations,
        claimIds,
        toNum(payData.amount || payData.monto || 0),
        fallbackStage,
        {
          userId: String(payData.userId || ''),
          userEmail: String(payData.userEmail || payData.owner_email || payData.email || ''),
          joinerName: String(payData.joinerName || payData.payer_name || ''),
        }
      );

      tx.update(payRef, {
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
        const allocations: Array<{
          claimId: string;
          stage?: PaymentStageKey;
          amount: number;
        }> = Array.isArray(payData.allocations) ? payData.allocations : [];
        const fallbackStage = normalizeStageKey(payData.stage);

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
          const stageKey = normalizeStageKey(specific?.stage || fallbackStage);
          const stages = ensureClaimStages(cData);
          const targetStage = stages[stageKey];

          const requestedRevert = specific
            ? toNum(specific.amount || 0)
            : remainingFallback;
          const revertAmount = Math.min(round2(requestedRevert), targetStage.paid);

          if (!specific) {
            remainingFallback = Math.max(0, round2(remainingFallback - revertAmount));
          }

          const nextStagePaid = Math.max(0, round2(targetStage.paid - revertAmount));
          stages[stageKey] = {
            ...targetStage,
            paid: nextStagePaid,
            status: stageStatusFromAmounts(
              targetStage.enabled,
              targetStage.amount,
              nextStagePaid
            ),
          };

          const totalPaidAcrossStages = round2(
            stages.stage1.paid + stages.stage2.paid + stages.stage3.paid
          );
          const total = Math.max(
            toNum(cData.totalPrice || 0),
            stages.stage1.amount +
              (stages.stage2.enabled ? stages.stage2.amount : 0) +
              (stages.stage3.enabled ? stages.stage3.amount : 0)
          );
          const newStatus =
            totalPaidAcrossStages >= total - 0.001
              ? 'Pagado'
              : totalPaidAcrossStages > 0
              ? 'Abonado'
              : 'Pendiente';

          tx.update(claimRef, {
            paymentStages: stages,
            amountPaid: totalPaidAcrossStages,
            status: newStatus,
          });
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
