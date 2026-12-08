import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/firebaseAdmin";
import { DEFAULT_SITE_SETTINGS } from "@/lib/siteSettings";

export const dynamic = "force-dynamic";

async function verifyAdminEmail(idToken: string): Promise<string | null> {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!apiKey || !idToken) return null;

  const res = await fetch(
    `https://googleapis.com{apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!res.ok) return null;
  const data = await res.json();
  return data?.users?.[0]?.email?.toLowerCase() || null;
}

export async function GET() {
  try {
    const snap = await db.collection("settings").doc("site").get();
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
    const email = await verifyAdminEmail(token);

    if (email !== "liahwang1852@gmail.com") {
      return NextResponse.json({ error: "Solo admin" }, { status: 403 });
    }

    const body = await req.json();
    await db.collection("settings").doc("site").set(body, { merge: true });
    return NextResponse.json({ ok: true });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Error al guardar" },
      { status: 500 }
    );
  }
}
