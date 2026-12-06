import { NextResponse } from 'next/server';
import { FieldPath } from 'firebase-admin/firestore';
import { db, requireUser, requireAdmin, isAdminEmail } from '@/lib/firebaseAdmin';

const allowed = new Set([
  'gos',
  'productos',
  'seguimiento_claims',
  'perfiles_joiners',
  'integrantes_fotos',
  'tienda_productos',
  'pedidos',
  'solicitudes_envio',
  'wishlist_joiners',
  'comprobantes_pago',
]);


const publicRead = new Set([
  'gos',
  'productos',
  'tienda_productos',
  'integrantes_fotos',
]);



export const dynamic = 'force-dynamic';

const normalizeName = (value: any) =>
  String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');

const parseJsonField = (value: any, fallback: any) => {
  if (value && typeof value === 'object') return value;
  if (typeof value !== 'string' || !value.trim()) return fallback;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
};

const docId = (table: string, row: any) => {
  if (row.id !== undefined && row.id !== null) {
    return String(row.id);
  }

  if (table === 'perfiles_joiners') {
    return encodeURIComponent(String(row.user_email || ''));
  }

  if (table === 'seguimiento_claims') {
    return `${row.claim_key || 'claim'}-${Buffer.from(
      String(row.user_email || 'unknown')
    ).toString('base64url')}`;
  }

  if (table === 'wishlist_joiners') {
    return `${row.user_email || 'user'}-${row.producto_id || 'item'}`;
  }

  if (table === 'integrantes_fotos') {
    const nombre = normalizeName(row.nombre);
    return `nombre-${encodeURIComponent(nombre)}`;
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
};
async function access(request: Request, table: string, write: boolean) {
  if (!allowed.has(table)) {
    throw new Error('TABLE_NOT_ALLOWED');
  }

  const token = request.headers.get('authorization');

  if (
    !write &&
    publicRead.has(table) &&
    (table !== 'productos' || !token)
  ) {
    return { email: null, admin: false };
  }

  const user = await requireUser(request);
  const email = (user.email || '').toLowerCase();
  const admin = isAdminEmail(email);

  if (
    write &&
    !admin &&
    ![
      'perfiles_joiners',
      'wishlist_joiners',
      'solicitudes_envio',
      'pedidos',
    ].includes(table)
  ) {
    throw new Error('FORBIDDEN');
  }

  if (
    !write &&
    !admin &&
    !publicRead.has(table) &&
    ![
      'perfiles_joiners',
      'seguimiento_claims',
      'pedidos',
      'solicitudes_envio',
      'wishlist_joiners',
    ].includes(table)
  ) {
    throw new Error('FORBIDDEN');
  }

  return { email, admin };
}

type CacheEntry = { ts: number; rows: any[] };
const globalForCache = globalThis as unknown as {
  __hyuneTableCache?: Map<string, CacheEntry>;
};
const tableCache =
  globalForCache.__hyuneTableCache ??
  (globalForCache.__hyuneTableCache = new Map<string, CacheEntry>());
const CACHE_TTL_MS = 0;

function clearTableCache(table: string) {
  for (const key of Array.from(tableCache.keys())) {
    if (key.startsWith(`${table}:`)) {
      tableCache.delete(key);
    }
  }
  if (table === 'gos') {
    clearTableCache('productos');
  }
}

export async function GET(
  request: Request,
  { params }: { params: { table: string } }
) {
  try {
    const table = params.table;
    const { email, admin } = await access(request, table, false);
    const url = new URL(request.url);

    const filters = JSON.parse(
      url.searchParams.get('filters') || '[]'
    ) as Array<[string, any, string?]>;

    const cacheKey = `${table}:${admin ? 'admin' : email || 'public'}:${JSON.stringify(filters)}`;
    const cached = tableCache.get(cacheKey);
    let rows: any[] = [];

    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      rows = [...cached.rows];
    } else {
      let query: any = db.collection(table);
      let snap: FirebaseFirestore.QuerySnapshot;
      if (!admin && email && table === 'solicitudes_envio') {
        const [owned, invited] = await Promise.all([
          db.collection(table).where('user_email', '==', email).get(),
          db.collection(table).where('companera_email', '==', email).get(),
        ]);
        const merged = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();
        [...owned.docs, ...invited.docs].forEach((doc) => merged.set(doc.id, doc));
        snap = { docs: Array.from(merged.values()) } as FirebaseFirestore.QuerySnapshot;
      } else {
        if (!admin && email && !publicRead.has(table)) query = query.where('user_email', '==', email);
        for (const [field, value, op] of filters) {
          if (field === 'id') {
            if (op === 'in' && Array.isArray(value)) query = query.where(FieldPath.documentId(), 'in', value.map(String));
            else query = query.where(FieldPath.documentId(), '==', String(value));
          } else query = query.where(field, op === 'in' ? 'in' : '==', value);
        }
        snap = await query.get();
      }

    rows = snap.docs.map((d: any) => ({
      id: Number.isNaN(Number(d.id)) ? d.id : Number(d.id),
      ...d.data(),
    }));


    if (table === 'productos') {
      rows = rows.map((row: any) => ({
        ...row,
        claims_integrantes: parseJsonField(row.claims_integrantes, {}),
        stock_slots: parseJsonField(row.stock_slots, {}),
      }));
    }
    if (table === 'tienda_productos') {
      rows = rows.map((row: any) => ({
        ...row,
        variantes: parseJsonField(row.variantes, []),
        fotos_extra: parseJsonField(row.fotos_extra, []),
      }));
    }

    if (table === 'productos') {
      const goIds = Array.from(
        new Set(
          rows
            .map((r: any) => Number(r.go_id))
            .filter((id: number) => Number.isInteger(id) && id > 0)
        )
      );

      const map = new Map<number, any>();
      if (goIds.length > 0) {
        const goRefs = goIds.map((id) => db.collection('gos').doc(String(id)));
        const goSnaps = await db.getAll(...goRefs);
        for (const d of goSnaps) {
          if (d.exists) {
            map.set(Number(d.id), { id: Number(d.id), ...d.data() });
          }
        }
      }

      rows = rows.map((r: any) => {
        const raw =
          r.claims_integrantes &&
          typeof r.claims_integrantes === 'object'
            ? r.claims_integrantes
            : {};
        const claims = admin
          ? raw
          : Object.fromEntries(
              Object.entries(raw).flatMap(([slot, users]: [string, any]) => {
                if (typeof users === 'string') {
                  return normalizeName(users) === normalizeName(email)
                    ? [[slot, { [email]: 1 }]]
                    : [[slot, { _ocupado: 1 }]];
                }
                if (!users || typeof users !== 'object' || Array.isArray(users)) return [];
                let propios = 0;
                let otros = 0;
                for (const [mail, quantity] of Object.entries(users)) {
                  const qty = Number(quantity) || 0;
                  if (qty <= 0) continue;
                  if (email && normalizeName(mail) === normalizeName(email)) {
                    propios += qty;
                  } else {
                    otros += qty;
                  }
                }
                const resultado: Record<string, number> = {};
                if (propios > 0 && email) resultado[email] = propios;
                if (otros > 0) resultado._ocupado = otros;
                return Object.keys(resultado).length > 0 ? [[slot, resultado]] : [];
              })
            );

                return {
          ...r,
          claims_integrantes: claims,
          gos: map.get(Number(r.go_id)) || null,
        };
      });
    }
      tableCache.set(cacheKey, { ts: Date.now(), rows: [...rows] });
    }
    const ord = url.searchParams.get('order');


    if (ord) {
      const [k, asc] = JSON.parse(ord);

      rows.sort(
        (a: any, b: any) =>
          (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0) *
          (asc ? 1 : -1)
      );
    }

          return NextResponse.json(
    { data: rows },
    {
      headers: {
        'Cache-Control': 'no-store',
      },
    }
  );


  } catch (e: any) {
    const m = e.message || 'ERROR';

    return NextResponse.json(
      { error: m },
      {
        status:
          m === 'UNAUTHORIZED'
            ? 401
            : m === 'FORBIDDEN'
              ? 403
              : 400,
      }
    );
  }
}

export async function POST(
  request: Request,
  { params }: { params: { table: string } }
) {
  clearTableCache(params.table);
  return mutate(request, params.table, 'POST');
}

export async function PATCH(
  request: Request,
  { params }: { params: { table: string } }
) {
  clearTableCache(params.table);
  return mutate(request, params.table, 'PATCH');
}

export async function DELETE(
  request: Request,
  { params }: { params: { table: string } }
) {
  clearTableCache(params.table);
  return mutate(request, params.table, 'DELETE');
}


async function mutate(
  request: Request,
  table: string,
  method: string
) {
  try {
    const { email, admin } = await access(request, table, true);

    const body = await request.json();
    const filters = body.filters || [];
    const records = body.records || [];
    if (
      !admin &&
      table === 'pedidos' &&
      !(
        method === 'PATCH' &&
        Object.keys(body.values || {}).length === 1 &&
        body.values?.estado_envio === 'Envío solicitado'
      )
    ) {
      return NextResponse.json(
        { error: 'FORBIDDEN' },
        { status: 403 }
      );
    }

    if (
      !admin &&
      table === 'solicitudes_envio' &&
      method !== 'GET'
    ) {
      return NextResponse.json(
        { error: 'Las solicitudes de envío deben registrarse mediante el flujo seguro de envíos.' },
        { status: 403 }
      );
    }

    if (
      !admin &&
      table === 'wishlist_joiners' &&
      !['POST', 'DELETE'].includes(method)
    ) {
      return NextResponse.json(
        { error: 'FORBIDDEN' },
        { status: 403 }
      );
    }

    if (method === 'POST') {
      if (!Array.isArray(records) || records.length > 100) {
        return NextResponse.json(
          { error: 'Invalid records' },
          { status: 400 }
        );
      }

      if (table === 'integrantes_fotos') {
        if (!admin) {
          return NextResponse.json(
            { error: 'FORBIDDEN' },
            { status: 403 }
          );
        }

        const existingSnap = await db
          .collection('integrantes_fotos')
          .get();

        const existingByName = new Map<string, any[]>();

        for (const doc of existingSnap.docs) {
          const nombreExistente = normalizeName(
            doc.data().nombre
          );

          if (!nombreExistente) continue;

          const current = existingByName.get(nombreExistente) || [];
          current.push(doc.ref);
          existingByName.set(nombreExistente, current);
        }

        const operations = new Map<string, {
          ref: any;
          data: any;
        }>();

        for (const row of records) {
          if (!row || !normalizeName(row.nombre)) {
            return NextResponse.json(
              { error: 'El nombre del integrante es obligatorio.' },
              { status: 400 }
            );
          }

          const nombreNormalizado = normalizeName(row.nombre);
          const existingRefs =
            existingByName.get(nombreNormalizado) || [];

          const refs =
            existingRefs.length > 0
              ? existingRefs
              : [
                  db
                    .collection('integrantes_fotos')
                    .doc(docId('integrantes_fotos', row)),
                ];

          const data = {
            grupo: String(row.grupo || '').toUpperCase().trim(),
            nombre: String(row.nombre).trim(),
            imagen_url: row.imagen_url || null,
          };

          for (const ref of refs) {
            operations.set(ref.path, { ref, data });
          }
        }
        const pending = Array.from(operations.values());

        for (let i = 0; i < pending.length; i += 450) {
          const batch = db.batch();
          const chunk = pending.slice(i, i + 450);

          for (const operation of chunk) {
            batch.set(operation.ref, operation.data, {
              merge: true,
            });
          }

          await batch.commit();
        }

        return NextResponse.json({ data: records });
      }

      const batch = db.batch();

      for (let index = 0; index < records.length; index++) {
        const row = records[index];
        if (!row || typeof row !== 'object' || Array.isArray(row)) {
          return NextResponse.json({ error: 'Registro inválido.' }, { status: 400 });
        }
        if (!admin && ['perfiles_joiners', 'wishlist_joiners', 'solicitudes_envio'].includes(table)) {
          if (!row.user_email || String(row.user_email).toLowerCase().trim() !== email) {
            return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
          }
        }
        if (!admin && table === 'perfiles_joiners') {
          const allowedProfileFields = new Set(['id', 'user_email', 'nombre', 'nombre_completo', 'usuario_red', 'telefono', 'whatsapp', 'instagram', 'codigo_joiner', 'created_at', 'updated_at']);
          const forbidden = Object.keys(row).some((key) => !allowedProfileFields.has(key));
          if (forbidden) return NextResponse.json({ error: 'No puedes modificar campos administrativos del perfil.' }, { status: 403 });
        }
        if (!admin && table === 'solicitudes_envio') {
          // Joiners may submit a shipping request, but never choose its price,
          // approval state, payment state, or administrative metadata.
          const allowedShippingFields = new Set([
            'user_email', 'companera_email', 'tipo_servicio', 'nombre_completo',
            'instagram', 'telefono', 'ciudad', 'direccion', 'metodo_envio',
            'articulos_incluidos', 'solicitante_nombre', 'solicitante_telefono',
            'solicitante_instagram', 'destinatario_nombre', 'destinatario_telefono',
            'destinatario_cedula', 'direccion_exacta', 'zona_envio',
            'comprobante_envio_url', 'notas_entrega', 'created_at', 'id',
            // Legacy client fields are accepted but overwritten by server values.
            'estado_despacho', 'costo_envio', 'tarifa_aplicada'
          ]);
          if (Object.keys(row).some((key) => !allowedShippingFields.has(key))) {
            return NextResponse.json({ error: 'La solicitud contiene campos no permitidos.' }, { status: 403 });
          }
          const shippingMethod = String(row.metodo_envio || '').trim();
          const shippingFees: Record<string, number> = {
            'Quito ($3.50)': 3.5,
            'Provincias ($6.50)': 6.5,
            'Selva o Galápagos ($7.50)': 7.5,
          };
          if (!(shippingMethod in shippingFees)) {
            return NextResponse.json({ error: 'Selecciona una zona de envío válida.' }, { status: 400 });
          }
          const serviceType = String(row.tipo_servicio || '').toUpperCase();
          if (!['CONSOLIDADO', 'COMPARTIDO'].includes(serviceType)) {
            return NextResponse.json({ error: 'Tipo de envío inválido.' }, { status: 400 });
          }
          row.user_email = email;
          row.tipo_servicio = serviceType;
          row.costo_envio = shippingFees[shippingMethod];
          row.estado_despacho = serviceType === 'COMPARTIDO' ? 'Esperando aceptación de compañera' : 'Pendiente';
          row.estado_pago = 'Pendiente';
          row.tarifa_aplicada = shippingFees[shippingMethod];
          row.created_at = new Date().toISOString();
          delete row.id; // IDs are generated by the server for joiner submissions.
          if (serviceType === 'COMPARTIDO') {
            const companion = String(row.companera_email || '').toLowerCase().trim();
            if (!companion || companion === email) return NextResponse.json({ error: 'Indica un joiner válido para el envío compartido.' }, { status: 400 });
            const companionProfile = await db.collection('perfiles_joiners').where('user_email', '==', companion).limit(1).get();
            if (companionProfile.empty) return NextResponse.json({ error: 'No encontramos el perfil de la compañera.' }, { status: 404 });
            row.companera_email = companion;
          } else {
            row.companera_email = null;
          }
          const warehouse = await db.collection('warehouse_receipts').where('joiner_email', '==', email).get();
          const included = normalizeName(row.articulos_incluidos || '');
          const abandoned = warehouse.docs.map((doc) => doc.data()).filter((receipt: any) => receipt.status === 'Abandonado' || (receipt.status === 'En almacén' && Math.floor((Date.now() - new Date(receipt.received_at).getTime()) / 86400000) >= 30));
          const blocked = abandoned.find((receipt: any) => {
            const item = normalizeName(receipt.item_name);
            const orderId = normalizeName(receipt.order_id || '');
            const claimKey = normalizeName(receipt.claim_key || '');
            // Prefer stable order/claim identifiers; retain a normalized item-name
            // fallback for older warehouse entries that predate explicit linking.
            const hasExactToken = (value: string) => {
              if (!value) return false;
              const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
              return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`, 'i').test(included);
            };
            const linkedById = hasExactToken(orderId) || hasExactToken(claimKey);
            const linkedByName = item.length >= 4 && hasExactToken(item);
            return Boolean(linkedById || linkedByName);
          });
          if (blocked) return NextResponse.json({ error: `No puedes solicitar el envío de “${blocked.item_name}”: alcanzó el límite de 30 días y está marcado como abandonado.` }, { status: 409 });
        }

        if (
          row.id === undefined &&
          !['perfiles_joiners', 'seguimiento_claims'].includes(table)
        ) {
          row.id = Date.now() + index;
        }

        const ref = db
          .collection(table)
          .doc(docId(table, row));

        batch.set(ref, row, {
          merge: body.action === 'upsert',
        });
      }

      await batch.commit();

      return NextResponse.json({ data: records });
    }

    let query: any = db.collection(table);

    for (const [field, value, op] of filters) {
      if (field === 'id') {
        if (op === 'in' && Array.isArray(value)) {
          query = query.where(FieldPath.documentId(), 'in', value.map(String));
        } else {
          query = query.where(FieldPath.documentId(), '==', String(value));
        }
      } else {
        query = query.where(field, op === 'in' ? 'in' : '==', value);
      }
    }

        const snap = await query.get();
    let docs = snap.docs;

    if (docs.length === 0 && filters.length === 1 && filters[0][0] === 'id') {
      const altSnap = await db.collection(table).where('id', '==', filters[0][1]).get();
      docs = altSnap.docs;
    }


    if (!admin) {
      docs = docs.filter(
        (d: any) =>
          String(d.get('user_email') || '').toLowerCase() === email
      );
    }

    if (method === 'PATCH' && admin && table === 'solicitudes_envio') {
      const values = body.values || {};
      const nextStatus = String(values.estado_despacho || '').trim();
      const validStatuses = new Set(['Por revisar', 'Pago verificado', 'Preparando', 'Despachado', 'Rechazado', 'Rechazado por compañera']);
      if (!validStatuses.has(nextStatus)) return NextResponse.json({ error: 'Estado de envío no válido.' }, { status: 400 });
      const now = new Date().toISOString();
      for (const doc of docs) {
        await db.runTransaction(async (tx) => {
          const fresh = await tx.get(doc.ref);
          if (!fresh.exists) return;
          const current: any = fresh.data();
          const ids = Array.isArray(current.warehouse_receipt_ids) ? current.warehouse_receipt_ids : [];
          const receiptRefs = ids.map((id: string) => db.collection('warehouse_receipts').doc(String(id)));
          const receipts = receiptRefs.length ? await tx.getAll(...receiptRefs) : [];
          if (nextStatus === 'Despachado') {
            for (const receipt of receipts) {
              if (!receipt.exists || receipt.get('shipping_request_id') !== doc.id || receipt.get('status') !== 'En almacén') throw new Error('SHIPPING_RECEIPT_UNAVAILABLE');
              const age = Math.floor((Date.now() - new Date(String(receipt.get('received_at'))).getTime()) / 86400000);
              if (!Number.isFinite(age) || age >= 30) throw new Error('SHIPPING_RECEIPT_ABANDONED');
            }
            receipts.forEach((receipt) => tx.update(receipt.ref, { status: 'Despachado', shipping_status: 'Despachado', shipped_at: now, updated_at: now }));
          } else if (nextStatus === 'Rechazado' || nextStatus === 'Rechazado por compañera') {
            receipts.forEach((receipt) => { if (receipt.exists && receipt.get('shipping_request_id') === doc.id && receipt.get('status') === 'En almacén') tx.update(receipt.ref, { shipping_request_id: null, shipping_status: null, updated_at: now }); });
          }
          tx.update(doc.ref, { ...values, updated_at: now, ...(nextStatus === 'Despachado' ? { despachado_at: now } : {}) });
          const audit = db.collection('audit_log').doc();
          tx.create(audit, { action: 'SHIPPING_REQUEST_STATUS_CHANGED', entity: table, entity_id: doc.id, actor: email, previous_status: current.estado_despacho, status: nextStatus, created_at: now });
        });
      }
      return NextResponse.json({ data: { count: docs.length } });
    }

    if (method === 'PATCH') {
      if (!admin) {
        const values = body.values || {};
        const allowedValues = table === 'pedidos' ? new Set(['estado_envio']) : new Set<string>();
        if (Object.keys(values).some((key) => !allowedValues.has(key))) {
          return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
        }
      }
      const batch = db.batch();

      for (const d of docs) {
        batch.set(d.ref, body.values || {}, {
          merge: true,
        });
      }

      await batch.commit();

      return NextResponse.json({
        data: { count: docs.length },
      });
    }

    const batch = db.batch();

    for (const d of docs) {
      batch.delete(d.ref);
    }

    await batch.commit();

    return NextResponse.json({
      data: { count: docs.length },
    });
  } catch (e: any) {
    const m = e.message || 'ERROR';

    return NextResponse.json(
      { error: m },
      {
        status:
          m === 'UNAUTHORIZED'
            ? 401
            : m === 'FORBIDDEN'
              ? 403
              : 400,
      }
    );
  }
}
