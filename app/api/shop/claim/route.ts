import { NextResponse } from "next/server";
import { db, requireUser, requireAdmin } from "@/lib/firebaseAdmin";
import type { ClaimRecord, JoinerProfile } from "@/lib/types";

export const dynamic = "force-dynamic";

function money(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : 0;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const itemId = String(body.itemId ?? "").trim();
    const fairMode = body.fairMode === true;
    const fairBuyerName = String(body.fairBuyerName ?? "").trim();

    if (!itemId) {
      return NextResponse.json(
        { error: "Ítem no especificado." },
        { status: 400 }
      );
    }

    let buyerUid = "";
    let buyerCode = "";
    let buyerName = "";

    if (fairMode) {
      await requireAdmin(request);
      buyerUid = "FAIR_SALE";
      buyerCode = "FERIA";
      buyerName = fairBuyerName || "Cliente Feria";
    } else {
      const decoded = await requireUser(request);
      const userSnap = await db.collection("users").doc(decoded.uid).get();

      if (!userSnap.exists) {
        return NextResponse.json(
          { error: "Completa tu perfil de Joiner primero." },
          { status: 404 }
        );
      }

      const profile = userSnap.data() as JoinerProfile;

      buyerUid = decoded.uid;
      buyerCode = String(profile.joinerCode || "HYU");
      buyerName = String(profile.name || decoded.name || decoded.email || "Joiner");
    }

    const claimRef = db.collection("claims").doc();

    const result = await db.runTransaction(async (tx) => {
      // Primero buscamos el formato principal de la tienda.
      const tiendaRef = db.collection("tienda_productos").doc(itemId);
      let productRef: FirebaseFirestore.DocumentReference | null = null;
      let productData: Record<string, any> | null = null;
      let productSource: "tienda_productos" | "shop_items" | null = null;

      const tiendaSnap = await tx.get(tiendaRef);

      if (tiendaSnap.exists) {
        productRef = tiendaRef;
        productData = tiendaSnap.data() as Record<string, any>;
        productSource = "tienda_productos";
      } else {
        // Algunos productos antiguos tienen ID numérico guardado como campo.
        const numericId = Number(itemId);

        if (Number.isFinite(numericId)) {
          const legacyQuery = db
            .collection("tienda_productos")
            .where("id", "==", numericId)
            .limit(1);

          const legacySnap = await tx.get(legacyQuery);

          if (!legacySnap.empty) {
            productRef = legacySnap.docs[0].ref;
            productData = legacySnap.docs[0].data();
            productSource = "tienda_productos";
          }
        }
      }

      // Compatibilidad con los productos del sistema nuevo.
      if (!productRef || !productData) {
        const shopRef = db.collection("shop_items").doc(itemId);
        const shopSnap = await tx.get(shopRef);

        if (shopSnap.exists) {
          productRef = shopRef;
          productData = shopSnap.data() as Record<string, any>;
          productSource = "shop_items";
        }
      }

      if (!productRef || !productData || !productSource) {
        throw new Error("NOT_FOUND");
      }

      const product = productData;

      const currentStock = Number(
        productSource === "tienda_productos"
          ? product.cantidad_disponible ?? product.stock ?? 0
          : product.stock ?? 0
      );

      if (!Number.isFinite(currentStock) || currentStock <= 0) {
        throw new Error("OUT_OF_STOCK");
      }

      const unitPrice = money(
        productSource === "tienda_productos"
          ? product.precio ?? product.price
          : product.price ?? product.precio
      );

      if (unitPrice < 0) {
        throw new Error("INVALID_PRICE");
      }

      const group = String(
        product.group || product.grupo || product.group_name || "K-POP"
      ).trim();

      const title = String(
        product.title || product.nombre_producto || "Producto"
      ).trim();

      const image = String(
        product.image ||
          product.imagen_producto ||
          product.imagen_url ||
          ""
      ).trim();

      const stableItemId = String(product.id ?? productRef.id);

      const newClaim: ClaimRecord = {
        id: claimRef.id,
        userId: buyerUid,
        joinerCode: buyerCode,
        joinerName: buyerName,
        source: "shop",
        itemId: stableItemId,
        itemTitle: `${group} — ${title}`,
        itemImage: image,
        totalPrice: unitPrice,
        amountPaid: fairMode ? unitPrice : 0,
        status: fairMode ? "Pagado completo" : "Pendiente de pago",
        createdAt: new Date().toISOString(),
      };

      if (productSource === "tienda_productos") {
        tx.update(productRef, {
          cantidad_disponible: currentStock - 1,
          updated_at: new Date().toISOString(),
        });
      } else {
        tx.update(productRef, {
          stock: currentStock - 1,
        });
      }

      tx.create(claimRef, newClaim);

      return {
        claimId: claimRef.id,
        remainingStock: currentStock - 1,
        itemTitle: newClaim.itemTitle,
      };
    });

    return NextResponse.json(
      { ok: true, ...result },
      { status: 201 }
    );
  } catch (error: any) {
    const message = String(error?.message || "");

    const errors: Record<string, { message: string; status: number }> = {
      UNAUTHORIZED: {
        message: "Inicia sesión para reclamar este producto.",
        status: 401,
      },
      FORBIDDEN: {
        message: "No tienes permiso para realizar esta acción.",
        status: 403,
      },
      NOT_FOUND: {
        message: "No encontramos este producto. Actualiza la tienda e inténtalo otra vez.",
        status: 404,
      },
      OUT_OF_STOCK: {
        message: "Este producto acaba de agotarse.",
        status: 409,
      },
      INVALID_PRICE: {
        message: "El precio de este producto necesita revisión administrativa.",
        status: 409,
      },
    };

    const mapped = errors[message];

    return NextResponse.json(
      {
        error: mapped?.message || "No se pudo procesar el reclamo. Inténtalo nuevamente.",
      },
      { status: mapped?.status || 500 }
    );
  }
}
