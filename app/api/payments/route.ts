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

      const targetIds =
        allocations.length > 0
          ? allocations.map((a) => String(a.claimId))
          : Array.isArray(payData.claimIds)
          ? payData.claimIds.map((id: any) => String(id))
          : [];

      let remainingFallback = Number(payData.amount || 0);

      for (const rawId of targetIds) {
        const specific = allocations.find((a) => String(a.claimId) === rawId);

        const claimRef = db.collection('claims').doc(rawId);
        const claimSnap = await tx.get(claimRef);

        if (claimSnap.exists) {
          const cData = claimSnap.data()!;
          const total = Number(cData.totalPrice || 0);
          const currentPaid = Number(cData.amountPaid || 0);
          const pending = Math.max(0, total - currentPaid);

          const applied = specific
            ? Math.min(Number(specific.amount || 0), pending)
            : Math.min(remainingFallback, pending);

          if (!specific) {
            remainingFallback = Math.max(0, remainingFallback - applied);
          }

          const newPaid = Number((currentPaid + applied).toFixed(2));
          const newStatus =
            newPaid >= total ? 'Pagado' : newPaid > 0 ? 'Abonado' : cData.status;

          tx.update(claimRef, { amountPaid: newPaid, status: newStatus });
          continue;
        }

        if (rawId.startsWith('shop-')) {
          const pedidoId = rawId.replace(/^shop-/, '');
          const pedidoRef = db.collection('pedidos').doc(pedidoId);
          const pedidoSnap = await tx.get(pedidoRef);

          if (pedidoSnap.exists) {
            const pData = pedidoSnap.data()!;
            const total = Number(pData.totalPrice ?? pData.total ?? pData.precio ?? 0);
            const currentPaid = Number(pData.amountPaid ?? pData.abonado ?? 0);
            const pending = Math.max(0, total - currentPaid);

            const applied = specific
              ? Math.min(Number(specific.amount || 0), pending)
              : Math.min(remainingFallback, pending);

            if (!specific) {
              remainingFallback = Math.max(0, remainingFallback - applied);
            }

            const newPaid = Number((currentPaid + applied).toFixed(2));
            const newStatus =
              newPaid >= total ? 'Pagado' : newPaid > 0 ? 'Abonado' : pData.status;

            tx.update(pedidoRef, {
              amountPaid: newPaid,
              abonado: newPaid,
              status: newStatus,
            });
          }
        }
      }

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

        let remainingFallback = Number(payData.amount || 0);

        for (const rawId of targetIds) {
          const claimRef = db.collection('claims').doc(rawId);
          const claimSnap = await tx.get(claimRef);
          if (!claimSnap.exists) continue;

          const cData = claimSnap.data()!;
          const specific = allocations.find((a) => String(a.claimId) === rawId);
          const currentPaid = Number(cData.amountPaid || 0);
          const revertAmount = specific
            ? Math.min(Number(specific.amount || 0), currentPaid)
            : Math.min(remainingFallback, currentPaid);

          if (!specific) {
            remainingFallback = Math.max(0, remainingFallback - revertAmount);
          }

          const newPaid = Math.max(
            0,
            Number((currentPaid - revertAmount).toFixed(2))
          );
          const total = Number(cData.totalPrice || 0);
          const newStatus =
            newPaid >= total
              ? 'Pagado'
              : newPaid > 0
              ? 'Abonado'
              : 'Pendiente';

          tx.update(claimRef, { amountPaid: newPaid, status: newStatus });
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
