import { NextResponse } from 'next/server';
import { db, requireUser, requireAdmin } from '@/lib/firebaseAdmin';
import type { PaymentRecord } from '@/lib/types';

export async function POST(request: Request) {
  try {
    const decoded = await requireUser(request);
    const body = await request.json();

    const receiptNumber = String(body.receiptNumber || '').trim().toUpperCase();
    const payerName = String(body.payerName || '').trim();
    const receiptImage = String(body.receiptImage || '').trim();
    const notes = String(body.notes || '').trim();
    const isInstallment = Boolean(body.isInstallment);

    // allocations: [{ claimId, amount }] elegido por la joiner
    const rawAllocations = Array.isArray(body.allocations) ? body.allocations : [];
    const allocations = rawAllocations
      .map((a: any) => ({
        claimId: String(a.claimId || ''),
        amount: Number(a.amount || 0),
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
        ? Number(allocations.reduce((sum: number, a: any) => sum + a.amount, 0).toFixed(2))
        : Number(body.amount || 0);

    if (!receiptNumber || !payerName || !receiptImage || amount <= 0 || claimIds.length === 0) {
      return NextResponse.json(
        { error: 'Completa el número de comprobante, titular, foto y selecciona al menos un artículo.' },
        { status: 400 }
      );
    }

    const receiptKey = receiptNumber.replace(/[^A-Z0-9]/g, '_');
    const receiptRef = db.collection('used_receipts').doc(receiptKey);
    const userRef = db.collection('users').doc(decoded.uid);
    const paymentRef = db.collection('payments').doc();

    const payment = await db.runTransaction(async (tx) => {
      const existingReceipt = await tx.get(receiptRef);
      if (existingReceipt.exists) {
        throw new Error(
          `El comprobante #${receiptNumber} ya fue registrado anteriormente. No se permiten duplicados.`
        );
      }

      const userSnap = await tx.get(userRef);
      const userData = userSnap.exists ? userSnap.data() : {};

      const record: any = {
        id: paymentRef.id,
        receiptNumber,
        userId: decoded.uid,
        joinerCode: userData?.joinerCode || 'JOINER',
        joinerName: userData?.name || decoded.email || 'Joiner',
        claimIds,
        allocations,
        amount,
        isInstallment,
        payerName,
        receiptImage,
        notes,
        status: 'Pendiente',
        createdAt: new Date().toISOString(),
      };

      tx.set(receiptRef, {
        receiptNumber,
        paymentId: paymentRef.id,
        userId: decoded.uid,
        createdAt: record.createdAt,
      });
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
    const paymentId = String(body.paymentId || '');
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
        tx.update(paymentRef, { status: 'Rechazado' });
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

      const targetIds =
        allocations.length > 0
          ? allocations.map((a) => a.claimId)
          : Array.isArray(payData.claimIds)
          ? payData.claimIds
          : [];

      const claimDocs = await Promise.all(
        targetIds.map((id) => tx.get(db.collection('claims').doc(id)))
      );

      let remainingFallback = Number(payData.amount || 0);

      claimDocs.forEach((cSnap, idx) => {
        if (!cSnap.exists) return;
        const cData = cSnap.data()!;
        const pending = Math.max(0, Number(cData.totalPrice || 0) - Number(cData.amountPaid || 0));

        const specific = allocations.find((a) => a.claimId === cSnap.id);
        const applied = specific
          ? Math.min(Number(specific.amount), pending)
          : Math.min(remainingFallback, pending);

        if (!specific) {
          remainingFallback = Math.max(0, remainingFallback - applied);
        }

        const newPaid = Number((Number(cData.amountPaid || 0) + applied).toFixed(2));
        const newStatus =
          newPaid >= Number(cData.totalPrice || 0)
            ? 'Pagado'
            : newPaid > 0
            ? 'Abonado'
            : cData.status;

        tx.update(cSnap.ref, { amountPaid: newPaid, status: newStatus });
      });

      tx.update(paymentRef, {
        status: 'Aprobado',
        approvedAt: new Date().toISOString(),
      });
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err: any) {
    const msg = err?.message || 'Error al procesar pago';
    const status = msg === 'FORBIDDEN' ? 403 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
