import { NextResponse } from "next/server";
import { db, requireUser } from "@/lib/firebaseAdmin";
import { SHIPPING_RATES, type ShippingZone } from "@/lib/types";

export const dynamic = "force-dynamic";

const PAID_STATUSES = new Set([
  "pagado",
  "pagado completo",
  "en bodega",
  "listo para envío",
]);

function normalize(value: unknown): string {
  return String(value ?? "").trim().toLowerCase();
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    const email = normalize(user.email);

    if (!email) {
      return NextResponse.json(
        { error: "Tu cuenta no tiene un correo asociado." },
        { status: 401 }
      );
    }

    const body = await request.json();

    const claimIds = Array.from(
      new Set(
        (Array.isArray(body.claimIds) ? body.claimIds : [])
          .map((id: unknown) => String(id ?? "").trim())
          .filter(Boolean)
      )
    );

    if (claimIds.length > 100) {
      return NextResponse.json(
        { error: "Seleccionaste demasiados artículos." },
        { status: 400 }
      );
    }

    const zone = String(body.zone || "") as ShippingZone;

    if (!Object.prototype.hasOwnProperty.call(SHIPPING_RATES, zone)) {
      return NextResponse.json(
        { error: "Selecciona una zona de envío válida." },
        { status: 400 }
      );
    }

    const recipientName = String(body.recipientName || "").trim();
    const cedula = String(body.cedula || "").trim();
    const phone = String(body.phone || "").trim();
    const recipientEmail = normalize(body.email);
    const address = String(body.address || "").trim();
    const notes = String(body.notes || "").trim();

    if (
      !recipientName ||
      !cedula ||
      !phone ||
      !recipientEmail ||
      !address
    ) {
      return NextResponse.json(
        { error: "Completa todos los datos del destinatario." },
        { status: 400 }
      );
    }

    if (claimIds.length === 0 && !notes) {
      return NextResponse.json(
        { error: "Selecciona artículos o describe tus pedidos externos." },
        { status: 400 }
      );
    }

    const profileSnap = await db.collection("users").doc(user.uid).get();
    const profile = profileSnap.exists ? profileSnap.data() || {} : {};

    const joinerName = String(profile.name || recipientName);
    const joinerCode = String(profile.joinerCode || "HYU");

    // Comprobar que los artículos seleccionados pertenecen al Joiner.
    const [claimsByUser, claimsByUid, legacyClaims, pedidosByEmail, pedidosByCorreo] =
      await Promise.all([
        db.collection("claims").where("userId", "==", user.uid).get(),
        db.collection("claims").where("uid", "==", user.uid).get(),
        db.collection("seguimiento_claims")
          .where("user_email", "==", email)
          .get(),
        db.collection("pedidos").where("user_email", "==", email).get(),
        db.collection("pedidos").where("correo_joiner", "==", email).get(),
      ]);

    const ownedItems = new Map<string, string>();

    [...claimsByUser.docs, ...claimsByUid.docs].forEach((doc) => {
      const claim = doc.data();
      ownedItems.set(doc.id, normalize(claim.status));
    });

    legacyClaims.docs.forEach((doc) => {
      const claim = doc.data();
      const key = String(claim.claim_key || doc.id);
      ownedItems.set(key, normalize(claim.estado_pago));
    });

    const orders = new Map<string, any>();
    [...pedidosByEmail.docs, ...pedidosByCorreo.docs].forEach((doc) => {
      orders.set(doc.id, doc);
    });

    orders.forEach((doc) => {
      const order = doc.data();
      const orderId = String(order.id || doc.id);
      ownedItems.set(`shop-${orderId}`, normalize(order.estado_pago));
    });

    for (const claimId of claimIds) {
      const status = ownedItems.get(claimId);

      if (!status) {
        return NextResponse.json(
          { error: "Uno de los artículos seleccionados no pertenece a tu cuenta." },
          { status: 403 }
        );
      }

      if (!PAID_STATUSES.has(status)) {
        return NextResponse.json(
          { error: "Solo puedes solicitar el envío de artículos pagados o listos en bodega." },
          { status: 409 }
        );
      }
    }

    // Evitar que un artículo se incluya en dos solicitudes activas.
    const [activeNew, activeLegacy] = await Promise.all([
      db.collection("shipments").where("userId", "==", user.uid).get(),
      db.collection("solicitudes_envio").where("user_email", "==", email).get(),
    ]);

    const alreadyRequested = new Set<string>();

    [...activeNew.docs, ...activeLegacy.docs].forEach((doc) => {
      const shipment = doc.data();
      const status = normalize(
        shipment.status || shipment.estado_despacho
      );

      if (
        status.includes("enviado") ||
        status.includes("despachado") ||
        status.includes("rechazado")
      ) {
        return;
      }

      const ids = Array.isArray(shipment.claimIds)
        ? shipment.claimIds
        : [];

      ids.forEach((id: unknown) => alreadyRequested.add(String(id)));

      const legacyText = String(shipment.articulos_incluidos || "");
      claimIds.forEach((id) => {
        if (legacyText.includes(`[${id}]`)) {
          alreadyRequested.add(id);
        }
      });
    });

    if (claimIds.some((id) => alreadyRequested.has(id))) {
      return NextResponse.json(
        { error: "Uno de los artículos ya está incluido en una solicitud activa." },
        { status: 409 }
      );
    }

    const sharedWithCode = String(body.sharedWithCode || "")
      .trim()
      .toUpperCase();

    const baseShipping = SHIPPING_RATES[zone];
    const shippingCost = sharedWithCode
      ? Number((baseShipping / 2).toFixed(2))
      : baseShipping;

    const now = new Date().toISOString();
    const shipmentRef = db.collection("shipments").doc();
    const legacyRef = db.collection("solicitudes_envio").doc(shipmentRef.id);

    const selectedDescriptions = claimIds.map(
      (id) => `• [${id}] Artículo seleccionado`
    );

    const externalDescription = notes
      ? [`• [EXTERNO] ${notes}`]
      : [];

    const itemsDescription = [
      ...selectedDescriptions,
      ...externalDescription,
    ].join("\n");

    const methodLabel =
      zone === "Quito"
        ? "Quito ($3.50)"
        : zone === "Provincia"
          ? "Provincias ($6.50)"
          : "Selva o Galápagos ($7.50)";

    const shipment = {
      id: shipmentRef.id,
      userId: user.uid,
      uid: user.uid,
      userEmail: email,
      joinerCode,
      joinerName,
      claimIds,
      waitForAll: body.waitForAll === true,
      zone,
      shippingCost,
      sharedWithCode,
      recipientName,
      cedula,
      recipientIdNumber: cedula,
      phone,
      recipientPhone: phone,
      email: recipientEmail,
      recipientEmail,
      address,
      notes,
      status: "Solicitado",
      createdAt: now,
    };

    // La pantalla de administración existente lee solicitudes_envio.
    const adminShipment = {
      id: shipmentRef.id,
      user_email: email,
      nombre_completo: recipientName,
      instagram: joinerCode,
      ciudad: zone,
      cedula,
      telefono: phone,
      email: recipientEmail,
      direccion: address,
      metodo_envio: methodLabel,
      articulos_incluidos: itemsDescription,
      estado_despacho: "Por revisar",
      notas: notes,
      costo_envio: shippingCost,
      codigo_joiner: joinerCode,
      nombre_joiner: joinerName,
      claimIds,
      waitForAll: body.waitForAll === true,
      sharedWithCode,
      created_at: now,
    };

    const batch = db.batch();
    batch.set(shipmentRef, shipment);
    batch.set(legacyRef, adminShipment);
    await batch.commit();

    return NextResponse.json(
      { ok: true, shipment },
      { status: 201 }
    );
  } catch (error: any) {
    const message = String(error?.message || "");

    const status =
      message === "UNAUTHORIZED"
        ? 401
        : message === "FORBIDDEN"
          ? 403
          : 500;

    return NextResponse.json(
      {
        error:
          status === 401
            ? "Tu sesión expiró. Inicia sesión nuevamente."
            : status === 403
              ? "No tienes permiso para realizar esta solicitud."
              : "No se pudo registrar la solicitud de envío.",
      },
      { status }
    );
  }
}
