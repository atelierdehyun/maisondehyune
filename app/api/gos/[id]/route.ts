import { NextResponse } from 'next/server';
import { adminAuth, db, requireAdmin } from '@/lib/firebaseAdmin';
import type {
  ClaimPaymentStages,
  ClaimStageProgress,
  GoPaymentStages,
  StagePaymentStatus,
} from '@/lib/types';

export const dynamic = 'force-dynamic';

function cleanStr(v: unknown): string {
  return String(v ?? '').trim();
}

function cleanLower(v: unknown): string {
  return cleanStr(v).toLowerCase();
}

function toNum(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function roundMoney(v: unknown): number {
  return Math.round(Math.max(0, toNum(v)) * 100) / 100;
}

function isPlaceholderLabel(v: unknown): boolean {
  const s = cleanStr(v);
  return !s || s === '0' || s === '-' || s === '—' || s === '— 0' || s === '0 — 0';
}

function parseObject(value: unknown): Record<string, any> {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, any>;
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch { /* ignore malformed legacy JSON */ }
  }
  return {};
}

function idCandidates(value: string): Array<string | number> {
  const candidates: Array<string | number> = [value];
  const numeric = Number(value);
  if (value.trim() && Number.isFinite(numeric) && !candidates.includes(numeric)) {
    candidates.push(numeric);
  }
  return candidates;
}

function claimedQuantity(value: unknown): number {
  if (typeof value === 'string' && value.trim()) return 1;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return 0;
  return Object.values(value as Record<string, unknown>).reduce(
    (sum, quantity) => sum + Math.max(0, Number(quantity || 0)), 0
  );
}

function normalizeGoPaymentStages(raw: unknown, fallbackDeadline = ''): GoPaymentStages {
  const src = parseObject(raw);
  const s1 = parseObject(src.stage1);
  const s2 = parseObject(src.stage2);
  const s3 = parseObject(src.stage3);

  return {
    stage1: {
      enabled: true,
      label: cleanStr(s1.label) || '1er Pago (Inicial)',
      amountPerItem: roundMoney(s1.amountPerItem ?? s1.amount ?? 0),
      deadline: cleanStr(s1.deadline || fallbackDeadline),
      notes: cleanStr(s1.notes || ''),
    } as any,
    stage2: {
      enabled: Boolean(s2.enabled),
      label: cleanStr(s2.label) || '2do Pago (Traída y Fees/Impuestos)',
      amountPerItem: roundMoney(s2.amountPerItem ?? s2.amount ?? 0),
      deadline: cleanStr(s2.deadline || ''),
      notes: cleanStr(s2.notes || ''),
    },
    stage3: {
      enabled: Boolean(s3.enabled),
      label: cleanStr(s3.label) || '3er Pago Opcional (Ruta EE. UU. -> Ecuador)',
      amountPerItem: roundMoney(s3.amountPerItem ?? s3.amount ?? 0),
      deadline: cleanStr(s3.deadline || ''),
      notes: cleanStr(s3.notes || ''),
    },
  };
}

function computeStageStatus(enabled: boolean, amount: number, paid: number): StagePaymentStatus {
  if (!enabled) return 'No habilitado';
  if (amount <= 0 && paid <= 0) return 'Pendiente de pago';
  if (paid >= amount && amount > 0) return 'Pagado completo';
  if (paid > 0) return 'Pagado parcial';
  return 'Pendiente de pago';
}

function buildClaimPaymentStages(
  claim: Record<string, any>,
  goStages: GoPaymentStages
): ClaimPaymentStages {
  const existing = parseObject(claim.paymentStages);
  const qty = Math.max(1, Math.floor(toNum(claim.quantity || 1)));
  const totalClaimPrice = roundMoney(claim.totalPrice ?? claim.precio_total ?? 0);
  const totalClaimPaid = roundMoney(claim.amountPaid ?? claim.monto_abonado ?? 0);

  const prevS1 = parseObject(existing.stage1);
  const s1Amount =
    prevS1.amount !== undefined
      ? roundMoney(prevS1.amount)
      : totalClaimPrice;
  const s1Paid =
    prevS1.paid !== undefined
      ? roundMoney(prevS1.paid)
      : roundMoney(Math.min(s1Amount, totalClaimPaid));

  const prevS2 = parseObject(existing.stage2);
  const s2Enabled = Boolean(goStages.stage2.enabled || prevS2.enabled);
  const s2Amount =
    goStages.stage2.enabled
      ? roundMoney(toNum(goStages.stage2.amountPerItem) * qty)
      : roundMoney(prevS2.amount || 0);
  const s2Paid = roundMoney(prevS2.paid || 0);

  const prevS3 = parseObject(existing.stage3);
  const s3Enabled = Boolean(goStages.stage3.enabled || prevS3.enabled);
  const s3Amount =
    goStages.stage3.enabled
      ? roundMoney(toNum(goStages.stage3.amountPerItem) * qty)
      : roundMoney(prevS3.amount || 0);
  const s3Paid = roundMoney(prevS3.paid || 0);

  const stage1: ClaimStageProgress = {
    enabled: true,
    label: goStages.stage1.label,
    amount: s1Amount,
    paid: s1Paid,
    status: computeStageStatus(true, s1Amount, s1Paid),
  };

  const stage2: ClaimStageProgress = {
    enabled: s2Enabled,
    label: goStages.stage2.label,
    amount: s2Amount,
    paid: s2Paid,
    status: computeStageStatus(s2Enabled, s2Amount, s2Paid),
  };

  const stage3: ClaimStageProgress = {
    enabled: s3Enabled,
    label: goStages.stage3.label,
    amount: s3Amount,
    paid: s3Paid,
    status: computeStageStatus(s3Enabled, s3Amount, s3Paid),
  };

  return { stage1, stage2, stage3 };
}

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const id = String(params.id || '').trim();
    const authorization = request.headers.get('authorization') || '';
    const bearer = authorization.match(/^Bearer (.+)$/i);
    const authUser = bearer ? await adminAuth.verifyIdToken(bearer[1]) : null;
    const viewerEmail = String(authUser?.email || '').trim().toLowerCase();
    const isAdmin = viewerEmail === 'liahwang1852@gmail.com';

    const newGoSnap = await db.collection('group_orders').doc(id).get();
    if (newGoSnap.exists) {
      const goData = newGoSnap.data() || {};
      const goDeadline = String(goData.deadline || goData.due_date || '');
      const paymentStages = normalizeGoPaymentStages(goData.paymentStages, goDeadline);
      const rawItems = Array.isArray(goData.items) ? goData.items : [];
      const itemIds = rawItems.map((item: any) => String(item.id || '')).filter(Boolean);
      const claimQueries: Promise<any>[] = [
        db.collection('claims').where('goId', '==', id).get(),
      ];
      itemIds.forEach((itemId) => {
        claimQueries.push(db.collection('claims').where('itemId', '==', itemId).get());
      });
      const claimResults = await Promise.all(claimQueries);
      const claimDocs = new Map<string, any>();
      claimResults.forEach((result) => result.docs.forEach((doc: any) => claimDocs.set(doc.id, doc)));

      const goTitle = String(goData.title || goData.titulo || goData.nombre || 'Group Order');
      const goCover = String(
        goData.coverImage || goData.cover_image || goData.imagen_general || goData.image || ''
      );
      const itemById = new Map<string, any>();
      rawItems.forEach((item: any) => itemById.set(String(item.id || ''), item));
      const allClaims = Array.from(claimDocs.values()).map((doc: any) => {
        const claim = doc.data() || {};
        const variant = itemById.get(String(claim.itemId || ''));
        const safeItemTitle = !isPlaceholderLabel(claim.itemTitle)
          ? cleanStr(claim.itemTitle)
          : `${goTitle} — ${variant?.label || variant?.name || cleanStr(claim.member) || 'Artículo'}`;
        return {
          ...claim,
          id: doc.id,
          goId: id,
          goTitle: !isPlaceholderLabel(claim.goTitle) ? cleanStr(claim.goTitle) : goTitle,
          itemTitle: safeItemTitle,
          itemImage: claim.itemImage || variant?.image || goCover,
          paymentStages: buildClaimPaymentStages(claim, paymentStages),
        };
      });

      const viewerUid = String(authUser?.uid || '');
      const isMember = allClaims.some((claim: any) => {
        const claimUid = String(claim.userId || claim.uid || '');
        const claimEmail = String(claim.email || claim.userEmail || '').trim().toLowerCase();
        const claimCode = String(claim.joinerCode || '').trim().toLowerCase();
        return (viewerUid && claimUid === viewerUid) ||
          (viewerEmail && (claimEmail === viewerEmail || claimCode === viewerEmail));
      });
      const canViewPrivateRoom = isAdmin || isMember;
      const { updates = [], ...publicGoData } = goData;
      const normalizedGo = {
        ...publicGoData,
        id: newGoSnap.id,
        group: String(goData.group || goData.group_name || goData.grupo || 'K-POP'),
        title: goTitle,
        coverImage: goCover,
        description: String(goData.description || goData.descripcion || 'Preorden oficial desde Corea.'),
        bonusEventText: String(goData.bonusEventText || ''),
        bonusImages: Array.isArray(goData.bonusImages) ? goData.bonusImages : [],
        status: String(goData.status || goData.estado || 'Abierto').toUpperCase() === 'OPEN'
          ? 'Abierto'
          : String(goData.status || goData.estado || 'Abierto'),
        deadline: goDeadline,
        paymentStages,
        items: rawItems.map((item: any) => ({
          ...item,
          id: String(item.id || ''),
          label: String(item.label || item.name || item.title || 'Artículo'),
          price: Number(item.price ?? item.precio ?? 0),
          stock: Number(item.stock ?? item.cantidad_disponible ?? 0),
          image: String(item.image || item.imagen || goCover),
        })),
        updates: canViewPrivateRoom && Array.isArray(updates) ? updates : [],
      };

      return NextResponse.json({
        go: normalizedGo,
        claims: canViewPrivateRoom ? allClaims : [],
        isMember: canViewPrivateRoom,
      });
    }

    let goDoc: any = null;
    const byIdSnap = await db.collection('gos').doc(id).get();
    if (byIdSnap.exists) {
      goDoc = { docId: byIdSnap.id, ...byIdSnap.data() };
    } else {
      const querySnap = await db
        .collection('gos')
        .where('id', 'in', idCandidates(id))
        .limit(1)
        .get();
      if (!querySnap.empty) {
        goDoc = { docId: querySnap.docs[0].id, ...querySnap.docs[0].data() };
      }
    }

    if (!goDoc) {
      return NextResponse.json({ error: 'Group Order no encontrado' }, { status: 404 });
    }

    const goTitle = String(goDoc.title || goDoc.titulo || goDoc.nombre || 'Group Order');
    const goDeadline = String(goDoc.due_date || goDoc.deadline || goDoc.fecha_cierre || new Date().toISOString());
    const paymentStages = normalizeGoPaymentStages(goDoc.paymentStages, goDeadline);

    const prodSnap = await db
      .collection('productos')
      .where('go_id', 'in', idCandidates(id))
      .get();

    const variants: any[] = [];
    const prodPriceById = new Map<string, number>();
    const prodNameById = new Map<string, string>();

    prodSnap.docs.forEach((d) => {
      const p = d.data();
      const stableProductId = String(p.id ?? d.id);
      prodPriceById.set(stableProductId, Number(p.precio || 0));
      prodNameById.set(stableProductId, cleanStr(p.nombre_producto));
      const stockSlots = parseObject(p.stock_slots);
      const claimsBySlot = parseObject(p.claims_integrantes);

      if (Object.keys(stockSlots).length > 0) {
        Object.entries(stockSlots).forEach(([slotName, totalStock], idx) => {
          const assigned = claimedQuantity(claimsBySlot[slotName]);
          variants.push({
            id: `${d.id}_${idx}`,
            label: `${slotName} (${p.nombre_producto})`,
            price: Number(p.precio || 0),
            stock: Math.max(0, Number(totalStock || 0) - assigned),
            image: p.imagen_producto || goDoc.imagen_general || '',
          });
        });
      } else {
        const assigned = Object.values(claimsBySlot).reduce(
          (sum, claim) => sum + claimedQuantity(claim), 0
        );
        variants.push({
          id: stableProductId,
          label: String(p.nombre_producto || 'Opción'),
          price: Number(p.precio || 0),
          stock: Math.max(0, Number(p.cantidad_disponible ?? 0) - assigned),
          image: p.imagen_producto || goDoc.imagen_general || '',
        });
      }
    });

    const [newClaimsSnap, segClaimsSnap, profilesSnap, usersSnap] = await Promise.all([
      db.collection('claims').where('goId', '==', id).get(),
      db.collection('seguimiento_claims').get(),
      db.collection('perfiles_joiners').get(),
      db.collection('users').get(),
    ]);

    const profileByEmail = new Map<string, any>();
    profilesSnap.docs.forEach((d) => {
      const u = d.data();
      const em = String(u.correo || u.email || u.user_email || '').toLowerCase();
      if (em) profileByEmail.set(em, u);
    });
    usersSnap.docs.forEach((d) => {
      const u = d.data();
      const em = String(u.email || '').toLowerCase();
      if (em) profileByEmail.set(em, { ...profileByEmail.get(em), ...u });
    });

    const migratedClaims: any[] = [];

    segClaimsSnap.docs.forEach((d) => {
      const sc = d.data();
      if (String(sc.estado_confirmacion || '').toLowerCase() === 'cancelado') return;

      const claimProdId = String(sc.claim_key || '').split('-')[0];
      const matchesProd = prodPriceById.has(claimProdId);
      if (!matchesProd) return;

      const email = String(sc.user_email || '').trim().toLowerCase();
      const prof = profileByEmail.get(email);
      const unitPrice = prodPriceById.get(claimProdId) ?? Number(sc.precio_unitario || 0);
      const rawQuantity = Number(sc.cantidad || 1);
      const quantity = Number.isSafeInteger(rawQuantity) && rawQuantity > 0 ? rawQuantity : 1;
      const totalPrice = Math.round(unitPrice * quantity * 100) / 100;
      const estadoPago = String(sc.estado_pago || 'Sin pagar');
      const paid = estadoPago.toLowerCase() === 'pagado'
        ? totalPrice
        : Number(sc.monto_abonado || 0);

      const safeMember = !isPlaceholderLabel(sc.integrante) ? cleanStr(sc.integrante) : '';
      const safeProdName = !isPlaceholderLabel(sc.producto_nombre)
        ? cleanStr(sc.producto_nombre)
        : (prodNameById.get(claimProdId) || '');
      const optionLabel = [safeMember, safeProdName].filter(Boolean).join(' — ') || 'Artículo';

      const baseMigrated = {
        id: d.id,
        userId: String(prof?.uid || email),
        email,
        userEmail: email,
        joinerCode: String(prof?.joinerCode || prof?.codigo_joiner || prof?.codigo || email),
        joinerName: String(prof?.name || prof?.nombre_completo || prof?.nombre || email || 'Joiner'),
        source: 'go',
        goId: id,
        goTitle,
        member: safeMember || optionLabel,
        itemTitle: `${goTitle} — ${optionLabel}`,
        quantity,
        totalPrice,
        amountPaid: paid,
        status: estadoPago,
        createdAt: String(sc.created_at || new Date().toISOString()),
      };

      migratedClaims.push({
        ...baseMigrated,
        paymentStages: buildClaimPaymentStages(baseMigrated, paymentStages),
      });
    });

    const formattedGo = {
      id,
      group: String(goDoc.group_name || goDoc.group || goDoc.grupo || 'K-POP'),
      title: goTitle,
      coverImage: String(
        goDoc.imagen_general || goDoc.coverImage || goDoc.cover_image || goDoc.image || goDoc.image_url || ''
      ),
      description: String(goDoc.descripcion || goDoc.description || 'Preorden oficial desde Corea.'),
      bonusEventText: String(goDoc.bonusEventText || ''),
      bonusImages: Array.isArray(goDoc.bonusImages) ? goDoc.bonusImages : [],
      status:
        goDoc.status === 'OPEN' || goDoc.status === 'Abierto'
          ? 'Abierto'
          : String(goDoc.estado_logistica || goDoc.status || 'Abierto'),
      deadline: goDeadline,
      paymentStages,
      items: variants,
      updates: Array.isArray(goDoc.updates) ? goDoc.updates : [],
      createdAt: String(goDoc.created_at || new Date().toISOString()),
    };

    const allClaims = [
      ...newClaimsSnap.docs.map((d) => {
        const raw: any = { id: d.id, ...d.data() };
        const safeTitle = !isPlaceholderLabel(raw.itemTitle)
          ? cleanStr(raw.itemTitle)
          : `${goTitle} — ${!isPlaceholderLabel(raw.member) ? cleanStr(raw.member) : 'Artículo'}`;
        return {
          ...raw,
          goTitle: !isPlaceholderLabel(raw.goTitle) ? cleanStr(raw.goTitle) : goTitle,
          itemTitle: safeTitle,
          paymentStages: buildClaimPaymentStages(raw, paymentStages),
        };
      }),
      ...migratedClaims,
    ];
    const viewerUid = String(authUser?.uid || '');
    const isMember = allClaims.some((claim: any) => {
      const claimUid = String(claim.userId || claim.uid || '');
      const claimEmail = String(claim.email || claim.userEmail || '').trim().toLowerCase();
      const claimCode = String(claim.joinerCode || '').trim().toLowerCase();
      return (viewerUid && claimUid === viewerUid) ||
        (viewerEmail && (claimEmail === viewerEmail || claimCode === viewerEmail));
    });
    const canViewPrivateRoom = isAdmin || isMember;

    return NextResponse.json({
      go: {
        ...formattedGo,
        updates: canViewPrivateRoom ? formattedGo.updates : [],
      },
      claims: canViewPrivateRoom ? allClaims : [],
      isMember: canViewPrivateRoom,
    });
  } catch (err: any) {
    const message = String(err?.message || 'Error interno');
    const status = message.includes('Firebase ID token') || message.includes('Decoding Firebase') ? 401 : 500;
    return NextResponse.json({ error: status === 401 ? 'La sesión no es válida. Vuelve a iniciar sesión.' : message }, { status });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    await requireAdmin(request);
    const id = cleanStr(params.id);
    if (!id) {
      return NextResponse.json({ error: 'ID de GO inválido.' }, { status: 400 });
    }

    const body = await request.json();
    const goRef = db.collection('group_orders').doc(id);
    const goSnap = await goRef.get();

    let legacyDocRef: any = null;
    let legacyData: Record<string, any> = {};
    if (goSnap.exists) {
      const lSnap = await db.collection('gos').doc(id).get();
      if (lSnap.exists) {
        legacyDocRef = lSnap.ref;
        legacyData = lSnap.data() || {};
      }
    } else {
      const byId = await db.collection('gos').doc(id).get();
      if (byId.exists) {
        legacyDocRef = byId.ref;
        legacyData = byId.data() || {};
      } else {
        const qSnap = await db.collection('gos').where('id', 'in', idCandidates(id)).limit(1).get();
        if (!qSnap.empty) {
          legacyDocRef = qSnap.docs[0].ref;
          legacyData = qSnap.docs[0].data() || {};
        }
      }
    }

    if (!goSnap.exists && !legacyDocRef) {
      return NextResponse.json({ error: 'Group Order no encontrado.' }, { status: 404 });
    }

    const existingData = (goSnap.exists ? goSnap.data() : legacyData) || {};
    const prevTitle = cleanStr(existingData.title || existingData.titulo || '');
    const baseDeadline = cleanStr(body.deadline || existingData.deadline || existingData.due_date || '');

    const nextPaymentStages =
      body.paymentStages !== undefined
        ? normalizeGoPaymentStages(body.paymentStages, baseDeadline)
        : normalizeGoPaymentStages(existingData.paymentStages, baseDeadline);

    const updates: Record<string, any> = {};
    if (body.group !== undefined) updates.group = cleanStr(body.group) || 'OTROS GRUPOS';
    if (body.title !== undefined) updates.title = cleanStr(body.title);
    if (body.coverImage !== undefined) updates.coverImage = cleanStr(body.coverImage);
    if (body.description !== undefined) updates.description = cleanStr(body.description);
    if (body.bonusEventText !== undefined) updates.bonusEventText = cleanStr(body.bonusEventText);
    if (Array.isArray(body.bonusImages)) {
      updates.bonusImages = body.bonusImages.map((u: any) => cleanStr(u)).filter(Boolean);
    }
    if (body.deadline !== undefined && body.deadline) updates.deadline = cleanStr(body.deadline);
    if (body.status !== undefined) {
      updates.status = cleanStr(body.status);
      updates.estado = cleanStr(body.status);
    }
    if (body.paymentStages !== undefined) {
      updates.paymentStages = nextPaymentStages;
    }
    if (Array.isArray(body.items)) {
      updates.items = body.items.map((it: any, idx: number) => ({
        id: cleanStr(it.id || `${Date.now()}_${idx}`),
        label: cleanStr(it.label),
        price: Number(it.price || 0),
        stock: Math.max(0, Number(it.stock || 0)),
        image: cleanStr(it.image || body.coverImage || existingData.coverImage || ''),
      }));
    }

    if (goSnap.exists) {
      await goRef.set(updates, { merge: true });
    }
    if (legacyDocRef) {
      const legacyUpdates: Record<string, any> = { ...updates };
      if (updates.group) legacyUpdates.grupo = updates.group;
      if (updates.title) legacyUpdates.titulo = updates.title;
      if (updates.coverImage) legacyUpdates.imagen_general = updates.coverImage;
      if (updates.description !== undefined) legacyUpdates.descripcion = updates.description;
      await legacyDocRef.set(legacyUpdates, { merge: true });
    }

    const isCancellingGo = cleanLower(updates.status) === 'cancelado';
    const nextTitle = cleanStr(updates.title || prevTitle || 'Group Order');

    const [claimsByGoId, allClaimsSnap, usersSnap] = await Promise.all([
      db.collection('claims').where('goId', '==', id).get(),
      prevTitle ? db.collection('claims').get() : Promise.resolve({ docs: [] } as any),
      isCancellingGo ? db.collection('users').get() : Promise.resolve({ docs: [] } as any),
    ]);

    const claimDocsMap = new Map<string, any>();
    claimsByGoId.docs.forEach((d: any) => claimDocsMap.set(d.id, d));
    if (prevTitle) {
      allClaimsSnap.docs.forEach((d: any) => {
        const data = d.data();
        const t = cleanStr(data.goTitle || data.itemTitle || '').toUpperCase();
        if (t.includes(prevTitle.toUpperCase())) {
          claimDocsMap.set(d.id, d);
        }
      });
    }

    if (isCancellingGo && claimDocsMap.size > 0) {
      const userDocByUid = new Map<string, any>();
      const userDocByEmail = new Map<string, any>();
      usersSnap.docs.forEach((uDoc: any) => {
        const uData = uDoc.data() || {};
        userDocByUid.set(uDoc.id, uDoc);
        if (uData.uid) userDocByUid.set(cleanStr(uData.uid), uDoc);
        const em = cleanLower(uData.email);
        if (em) userDocByEmail.set(em, uDoc);
      });

      const creditByUserDocId = new Map<string, { ref: any; amount: number; items: string[] }>();
      const claimBatch = db.batch();
      let claimBatchCount = 0;

      claimDocsMap.forEach((docSnap) => {
        const c = docSnap.data() || {};
        const alreadyCredited = Boolean(c.creditedToWallet || c.refundStatus === 'saldo_a_favor');
        const paidAmount = alreadyCredited
          ? 0
          : Math.max(0, toNum(c.amountPaid ?? c.monto_abonado ?? c.abonado ?? 0));

        claimBatch.update(docSnap.ref, {
          status: 'Cancelado',
          estado_confirmacion: 'cancelado',
          refundStatus: paidAmount > 0 ? 'saldo_a_favor' : (c.refundStatus || 'sin_pago'),
          refundAmount: alreadyCredited ? toNum(c.refundAmount || 0) : paidAmount,
          creditedToWallet: paidAmount > 0 ? true : Boolean(c.creditedToWallet),
          cancelledAt: new Date().toISOString(),
        });
        claimBatchCount++;

        if (paidAmount > 0) {
          const uid = cleanStr(c.userId || c.uid);
          const em = cleanLower(c.email || c.userEmail || c.user_email);
          const targetUserDoc = (uid && userDocByUid.get(uid)) || (em && userDocByEmail.get(em));
          if (targetUserDoc) {
            const currentEntry = creditByUserDocId.get(targetUserDoc.id) || {
              ref: targetUserDoc.ref,
              amount: 0,
              items: [],
            };
            currentEntry.amount = Math.round((currentEntry.amount + paidAmount) * 100) / 100;
            const label = cleanStr(c.itemTitle || c.member || nextTitle);
            if (label) currentEntry.items.push(label);
            creditByUserDocId.set(targetUserDoc.id, currentEntry);
          }
        }
      });

      if (claimBatchCount > 0) {
        await claimBatch.commit();
      }

      for (const [, entry] of creditByUserDocId.entries()) {
        const uSnap = await entry.ref.get();
        const uData = uSnap.data() || {};
        const prevCredit = toNum(uData.creditBalance || 0);
        const nextCredit = Math.round((prevCredit + entry.amount) * 100) / 100;
        const prevHistory = Array.isArray(uData.walletHistory) ? uData.walletHistory : [];

        await entry.ref.set(
          {
            creditBalance: nextCredit,
            walletHistory: [
              {
                id: `${Date.now()}_${id}`,
                type: 'credit_go_cancelled',
                amount: entry.amount,
                goId: id,
                goTitle: nextTitle,
                description: `Saldo a favor por GO cancelado: ${nextTitle} (${entry.items.join(', ') || 'Ítem'})`,
                createdAt: new Date().toISOString(),
              },
              ...prevHistory,
            ],
          },
          { merge: true }
        );
      }
    }

    if (body.syncClaims || body.paymentStages !== undefined) {
      const nextCover = cleanStr(updates.coverImage ?? existingData.coverImage ?? '');
      const itemsList: any[] = Array.isArray(updates.items)
        ? updates.items
        : Array.isArray(existingData.items)
        ? existingData.items
        : [];

      const batch = db.batch();
      let batchCount = 0;

      claimDocsMap.forEach((docSnap) => {
        const c = docSnap.data() || {};
        const rawMember = cleanStr(
          c.member || c.integrante || c.variant || c.option || ''
        ).toLowerCase();
        const rawItemTitle = cleanStr(c.itemTitle || '').toLowerCase();

        const matchedOpt =
          itemsList.find((it) => cleanStr(it.id) && cleanStr(it.id) === cleanStr(c.itemId)) ||
          itemsList.find((it) => {
            const lbl = cleanStr(it.label).toLowerCase();
            if (!lbl) return false;
            return (
              lbl === rawMember ||
              (rawMember && !isPlaceholderLabel(rawMember) && (lbl.includes(rawMember) || rawMember.includes(lbl))) ||
              (!isPlaceholderLabel(rawItemTitle) && rawItemTitle.includes(lbl))
            );
          }) ||
          (itemsList.length === 1 ? itemsList[0] : undefined);

        const resolvedImg = cleanStr(matchedOpt?.image || nextCover);
        const resolvedMember = cleanStr(
          matchedOpt?.label || (!isPlaceholderLabel(c.member) ? c.member : '')
        );
        const stages = buildClaimPaymentStages(c, nextPaymentStages);

        const claimPatch: Record<string, any> = {
          goId: id,
          goTitle: nextTitle,
          paymentStages: stages,
        };
        if (nextCover) claimPatch.goImage = nextCover;
        if (resolvedImg) {
          claimPatch.itemImage = resolvedImg;
          claimPatch.image = resolvedImg;
        }
        if (resolvedMember) {
          claimPatch.member = resolvedMember;
          claimPatch.integrante = resolvedMember;
          if (isPlaceholderLabel(c.itemTitle) || updates.title !== undefined) {
            claimPatch.itemTitle = `${nextTitle} — ${resolvedMember}`;
          }
        } else if (isPlaceholderLabel(c.itemTitle)) {
          claimPatch.itemTitle = `${nextTitle} — Artículo`;
        }

        batch.update(docSnap.ref, claimPatch);
        batchCount++;
      });

      if (batchCount > 0) {
        await batch.commit();
      }
    }

    return NextResponse.json({ ok: true, paymentStages: nextPaymentStages });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Error al guardar el Group Order.' },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    await requireAdmin(request);
    const id = String(params.id || '').trim();
    const body = await request.json();

    const newEntry = {
      id: Date.now().toString(),
      text: String(body.text || '').trim(),
      image: body.image ? String(body.image).trim() : '',
      createdAt: new Date().toISOString(),
    };

    const newRef = db.collection('group_orders').doc(id);
    const newSnap = await newRef.get();
    if (newSnap.exists) {
      const current = newSnap.data()?.updates || [];
      await newRef.update({ updates: [...current, newEntry] });
      return NextResponse.json({ ok: true });
    }

    const oldSnap = await db
      .collection('gos')
      .where('id', 'in', idCandidates(id))
      .limit(1)
      .get();
    if (!oldSnap.empty) {
      const docRef = oldSnap.docs[0].ref;
      const current = oldSnap.docs[0].data()?.updates || [];
      await docRef.update({ updates: [...current, newEntry] });
    }

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'No autorizado' }, { status: 403 });
  }
}
