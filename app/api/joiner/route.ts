import { NextResponse } from "next/server";
import { db, requireUser } from "@/lib/firebaseAdmin";
import type { JoinerProfile } from "@/lib/types";

export const dynamic = "force-dynamic";

function cleanText(value: unknown, fallback = ""): string {
  const text = String(value ?? fallback);

  return text
    .replace(/Ã/g, "Í")
    .replace(/Ã¡/g, "á")
    .replace(/Ã©/g, "é")
    .replace(/Ã­/g, "í")
    .replace(/Ã³/g, "ó")
    .replace(/Ãº/g, "ú")
    .replace(/Ã±/g, "ñ")
    .replace(/Ã/g, "Á")
    .replace(/Ã‰/g, "É")
    .replace(/Ã“/g, "Ó")
    .replace(/Ãš/g, "Ú")
    .replace(/Ã‘/g, "Ñ")
    .replace(/â/g, "—")
    .replace(/â/g, "–")
    .replace(/Â·/g, "·")
    .replace(/\s+/g, " ")
    .trim();
}

function validImage(value: unknown): string {
  const image = String(value || "").trim();

  if (!image || !/^https?:\/\//i.test(image)) return "";

  if (/postimg\.cc\/?$/i.test(image)) return "";
  if (/example\.com/i.test(image)) return "";

  return image;
}

export async function GET(request: Request) {
  try {
    const decoded = await requireUser(request);
    const { searchParams } = new URL(request.url);
    const povUid = searchParams.get("povUid");

    const isAdminUser =
      (decoded.email || "").toLowerCase() ===
      "liahwang1852@gmail.com";

    let targetUid = decoded.uid;
    let email = (decoded.email || "").trim().toLowerCase();

    if (povUid) {
      if (!isAdminUser) {
        return NextResponse.json(
          { error: "No autorizado para consultar otra cuenta." },
          { status: 403 }
        );
      }

      targetUid = povUid;

      const targetUserSnap = await db
        .collection("users")
        .doc(povUid)
        .get();

      if (targetUserSnap.exists) {
        email = String(
          targetUserSnap.data()?.email || ""
        ).trim().toLowerCase();
      }
    }

    const userRef = db.collection("users").doc(targetUid);
    const userSnap = await userRef.get();

    const [
      newClaimsByUser,
      newClaimsByUid,
      oldPedidosByEmail,
      oldPedidosByCorreo,
      segClaimsSnap,
      prodSnap,
      gosSnap,
      paymentsSnap,
    ] = await Promise.all([
      db.collection("claims").where("userId", "==", targetUid).get(),
      db.collection("claims").where("uid", "==", targetUid).get(),
      email
        ? db.collection("pedidos").where("user_email", "==", email).get()
        : Promise.resolve({ docs: [] } as any),
      email
        ? db.collection("pedidos").where("correo_joiner", "==", email).get()
        : Promise.resolve({ docs: [] } as any),
      email
        ? db.collection("seguimiento_claims")
            .where("user_email", "==", email)
            .get()
        : Promise.resolve({ docs: [] } as any),
      db.collection("productos").get(),
      db.collection("gos").get(),
      db.collection("payments")
        .where("userId", "==", targetUid)
        .get(),
    ]);

    const goMap = new Map<
      string,
      { title: string; image: string }
    >();

    gosSnap.docs.forEach((d) => {
      const go = d.data();

      goMap.set(String(go.id || d.id), {
        title: cleanText(
          go.title || go.titulo || go.group_name,
          "Group Order"
        ),
        image: validImage(
          go.coverImage ||
          go.imagen_general ||
          go.image ||
          go.imagen
        ),
      });
    });

    const prodMap = new Map<string, any>();

    prodSnap.docs.forEach((d) => {
      const p = d.data();
      const goId = String(p.go_id || "");
      const goInfo = goMap.get(goId);

      prodMap.set(String(p.id || d.id), {
        price: Number(p.precio || 0),
        image: validImage(
          p.imagen_producto || p.image || p.imagen
        ),
        title: cleanText(
          p.nombre_producto || p.title || p.nombre
        ),
        goId,
        goTitle: goInfo?.title || "",
        goImage: goInfo?.image || "",
        claims: p.claims_integrantes || {},
      });
    });

    // CLAIMS DEL SISTEMA NUEVO
    const newClaimsMap = new Map<string, any>();

    [...newClaimsByUser.docs, ...newClaimsByUid.docs].forEach((d) => {
      const data = d.data();

      newClaimsMap.set(d.id, {
        id: d.id,
        ...data,
      });
    });

    const newClaims = Array.from(newClaimsMap.values()).map((c) => {
      const goInfo = goMap.get(String(c.goId || c.go_id || ""));
      const title = cleanText(
        c.variantLabel ||
        c.memberName ||
        c.member ||
        c.itemTitle ||
        c.productTitle ||
        c.title ||
        c.name,
        "Artículo de Group Order"
      );

      return {
        ...c,
        id: String(c.id),
        userId: String(c.userId || c.uid || targetUid),
        joinerCode: cleanText(c.joinerCode || ""),
        joinerName: cleanText(c.joinerName || ""),
        source:
          String(c.source || "go").toLowerCase() === "shop"
            ? "shop"
            : "go",
        goId: String(c.goId || c.go_id || "") || undefined,
        goTitle: cleanText(
          c.goTitle || c.groupOrderTitle || goInfo?.title || ""
        ),
        itemTitle: title,
        itemImage:
          validImage(
            c.itemImage ||
            c.image ||
            c.coverImage ||
            c.variantImage ||
            c.productImage
          ) ||
          goInfo?.image ||
          "",
        totalPrice: Number(c.totalPrice || c.total || 0),
        amountPaid: Number(c.amountPaid || c.paid || 0),
        status: cleanText(c.status || "Sin pagar"),
        createdAt: String(
          c.createdAt || c.created_at || ""
        ),
      };
    });

    // PEDIDOS DEL SISTEMA HISTÓRICO
    const oldPedidosMap = new Map<string, any>();

    [
      ...oldPedidosByEmail.docs,
      ...oldPedidosByCorreo.docs,
    ].forEach((d: any) => {
      oldPedidosMap.set(d.id, {
        id: d.id,
        ...d.data(),
      });
    });

    const oldClaims = Array.from(oldPedidosMap.values()).map((p) => {
      const total = Number(
        p.total_pagar || p.precio_total || p.totalPrice || 0
      );

      const estadoPago = cleanText(
        p.estado_pago || p.status || "Sin pagar"
      );

      const paid =
        estadoPago.toLowerCase() === "pagado"
          ? total
          : Number(p.monto_abonado || p.abonado || 0);

      const productId = String(
        p.producto_id || p.itemId || p.id
      );

      const product = prodMap.get(productId);
      const goId = String(p.go_id || product?.goId || "");
      const goInfo = goMap.get(goId);

      const itemTitle = cleanText(
        p.producto_nombre ||
        p.itemTitle ||
        p.nombre_producto ||
        product?.title,
        "Artículo de tienda"
      );

      return {
        id: `shop-${String(p.id || p.docId || productId)}`,
        userId: targetUid,
        joinerCode: cleanText(p.codigo_joiner || ""),
        joinerName: cleanText(p.nombre_joiner || ""),
        source:
          String(p.tipo_servicio || "").toUpperCase() === "GO"
            ? "go"
            : "shop",
        goId: goId || undefined,
        goTitle: goInfo?.title || "",
        itemId: productId,
        itemTitle,
        itemImage:
          validImage(
            p.imagen_producto || p.image || p.itemImage
          ) ||
          product?.image ||
          goInfo?.image ||
          "",
        totalPrice: total,
        amountPaid: paid,
        status: estadoPago,
        createdAt: String(
          p.fecha_pago || p.created_at || p.createdAt || ""
        ),
      };
    });

    // CLAIMS HISTÓRICOS DE GOs
    const segClaims = segClaimsSnap.docs
      .filter(
        (d: any) =>
          String(
            d.data().estado_confirmacion || ""
          ).toLowerCase() !== "cancelado"
      )
      .map((d: any) => {
        const sc = d.data();

        const prodId = String(sc.claim_key || "").split("-")[0];
        const prodInfo = prodMap.get(prodId);

        const goId = String(
          sc.go_id || prodInfo?.goId || ""
        );

        const goInfo = goMap.get(goId);

        const goName = cleanText(
          sc.go_title ||
          sc.go_nombre ||
          prodInfo?.goTitle ||
          goInfo?.title,
          "Group Order"
        );

        const memberName = cleanText(sc.integrante || "");

        const itemName = cleanText(
          sc.producto_nombre || prodInfo?.title,
          "Artículo"
        );

        // El nombre del claim debe mostrar el artículo,
        // no repetir el título completo del GO.
        const fullTitle = memberName
          ? `${memberName} · ${itemName}`
          : itemName;

        const quantity = Math.max(
          1,
          Number(
            prodInfo?.claims?.[memberName]?.[email] || 1
          )
        );

        const total = Number(
          sc.precio_total ||
          Number(sc.precio_unitario || prodInfo?.price || 0) *
            quantity ||
          sc.monto_abonado ||
          0
        );

        const status = cleanText(
          sc.estado_pago || "Sin pagar"
        );

        const paid =
          status.toLowerCase() === "pagado"
            ? total
            : Number(sc.monto_abonado || 0);

        return {
          id: String(sc.claim_key || d.id),
          userId: targetUid,
          joinerCode: cleanText(sc.codigo_joiner || ""),
          joinerName: cleanText(sc.nombre_joiner || ""),
          source: "go" as const,
          goId: goId || undefined,
          goTitle: goName,
          itemId: prodId,
          itemTitle: fullTitle,
          itemImage:
            validImage(sc.imagen_producto) ||
            prodInfo?.image ||
            prodInfo?.goImage ||
            goInfo?.image ||
            "",
          quantity,
          totalPrice: total,
          amountPaid: paid,
          status,
          createdAt: String(
            sc.created_at || sc.createdAt || ""
          ),
        };
      });

    // UNIFICAR Y EVITAR DUPLICADOS
    const allClaims = [
      ...newClaims,
      ...oldClaims,
      ...segClaims,
    ];

    const uniqueClaims = new Map<string, any>();

    allClaims.forEach((claim) => {
      const id = String(claim.id || "");
      if (!id) return;

      const previous = uniqueClaims.get(id);

      // Si el mismo claim aparece en dos fuentes,
      // conservar el registro con más información.
      if (!previous) {
        uniqueClaims.set(id, claim);
      } else {
        uniqueClaims.set(id, {
          ...previous,
          ...claim,
          itemImage:
            claim.itemImage || previous.itemImage || "",
          itemTitle:
            claim.itemTitle || previous.itemTitle || "",
          goId: claim.goId || previous.goId,
          goTitle: claim.goTitle || previous.goTitle || "",
        });
      }
    });

    const claims = Array.from(uniqueClaims.values());

    const payments = paymentsSnap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    }));

    let profile: JoinerProfile | null = userSnap.exists
      ? (userSnap.data() as JoinerProfile)
      : null;

    if (!profile && email) {
      const oldProfileSnap = await db
        .collection("perfiles_joiners")
        .where("correo", "==", email)
        .limit(1)
        .get();

      if (!oldProfileSnap.empty) {
        const oldProfile = oldProfileSnap.docs[0].data();

        profile = {
          uid: targetUid,
          joinerCode: String(oldProfile.codigo || "HYU"),
          name: cleanText(oldProfile.nombre || email),
          email,
          whatsapp: String(
            oldProfile.telefono || oldProfile.whatsapp || ""
          ),
          role: "joiner",
          totalSpent: 0,
          lateFees: 0,
          wishlist: [],
          createdAt: new Date().toISOString(),
        };
      }
    }

    return NextResponse.json(
      { profile, claims, payments },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (err: any) {
    const status =
      err?.message === "UNAUTHORIZED" ? 401 : 500;

    console.error("GET /api/joiner:", err);

    return NextResponse.json(
      { error: err?.message || "Error interno" },
      { status }
    );
  }
}

export async function POST(request: Request) {
  try {
    const decoded = await requireUser(request);
    const body = await request.json();

    const name = String(body.name || "").trim();
    const whatsapp = String(body.whatsapp || "").trim();

    if (!name || !whatsapp) {
      return NextResponse.json(
        { error: "Nombre y WhatsApp son obligatorios" },
        { status: 400 }
      );
    }

    const userRef = db.collection("users").doc(decoded.uid);
    const existing = await userRef.get();

    if (existing.exists) {
      await userRef.update({ name, whatsapp });

      const updated = await userRef.get();

      return NextResponse.json(
        { profile: updated.data() },
        { status: 200 }
      );
    }

    const counterRef = db.collection("counters").doc("joiners");

    const profile = await db.runTransaction(async (tx) => {
      const counterSnap = await tx.get(counterRef);

      const nextNum =
        (counterSnap.exists
          ? Number(counterSnap.data()?.seq || 0)
          : 0) + 1;

      tx.set(
        counterRef,
        { seq: nextNum },
        { merge: true }
      );

      const joinerCode = `HYU-${String(nextNum).padStart(
        3,
        "0"
      )}`;

      const newProfile: JoinerProfile = {
        uid: decoded.uid,
        joinerCode,
        name,
        email: decoded.email || "",
        whatsapp,
        role:
          decoded.email?.toLowerCase() ===
          "liahwang1852@gmail.com"
            ? "admin"
            : "joiner",
        totalSpent: 0,
        lateFees: 0,
        wishlist: [],
        createdAt: new Date().toISOString(),
      };

      tx.set(userRef, newProfile);

      return newProfile;
    });

    return NextResponse.json(
      { profile },
      { status: 201 }
    );
  } catch (err: any) {
    console.error("POST /api/joiner:", err);

    return NextResponse.json(
      { error: err?.message || "Error al registrar" },
      { status: 400 }
    );
  }
}
