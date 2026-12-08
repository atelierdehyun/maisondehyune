import { NextRequest, NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebaseAdmin";
import { DEFAULT_SITE_SETTINGS } from "@/lib/siteSettings";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snap = await adminDb.collection("settings").doc("site").get();
    if (!snap.exists) {
      return NextResponse.json(DEFAULT_SITE_SETTINGS);
    }
    return NextResponse.json({
      ...DEFAULT_SITE_SETTINGS,
      ...snap.data(),
    });
  } catch {
    return NextResponse.json(DEFAULT_SITE_SETTINGS);
  }
}

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization") || "";
    const token = authHeader.replace("Bearer ", "").trim();
    if (!token) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const decoded = await adminAuth.verifyIdToken(token);
    if (decoded.email?.toLowerCase() !== "liahwang1852@gmail.com") {
      return NextResponse.json({ error: "Solo admin" }, { status: 403 });
    }

    const body = await req.json();
    await adminDb.collection("settings").doc("site").set(body, { merge: true });
    return NextResponse.json({ ok: true });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Error al guardar" },
      { status: 500 }
    );
  }
}
