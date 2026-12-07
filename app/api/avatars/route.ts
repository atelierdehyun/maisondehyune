import { NextResponse } from 'next/server';
import { db, requireAdmin } from '@/lib/firebaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const snap = await db.collection('catalog_avatars').get();
    const groups: Record<string, string> = {};
    const members: Record<string, string> = {};

    snap.docs.forEach((d) => {
      const data = d.data();
      if (data.type === 'group' && data.name && data.imageUrl) {
        groups[String(data.name).toUpperCase()] = String(data.imageUrl);
      }
      if (data.type === 'member' && data.name && data.imageUrl) {
        members[String(data.name).toUpperCase()] = String(data.imageUrl);
      }
    });

    return NextResponse.json({ groups, members }, { status: 200 });
  } catch (err: any) {
    return NextResponse.json({ groups: {}, members: {} }, { status: 200 });
  }
}

export async function POST(request: Request) {
  try {
    await requireAdmin(request);
    const body = await request.json();
    const type = body.type === 'group' ? 'group' : 'member';
    const name = String(body.name || '').trim().toUpperCase();
    const imageUrl = String(body.imageUrl || '').trim();

    if (!name || !imageUrl) {
      return NextResponse.json(
        { error: 'Nombre y foto son obligatorios.' },
        { status: 400 }
      );
    }

    const docId = `${type}_${name.replace(/[^A-Z0-9]/g, '_')}`;
    await db.collection('catalog_avatars').doc(docId).set({
      type,
      name,
      imageUrl,
      updatedAt: new Date().toISOString(),
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'No autorizado' }, { status: 403 });
  }
}
