import { NextResponse } from 'next/server';
import crypto from 'crypto';

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ error: 'No seleccionaste ninguna imagen.' }, { status: 400 });
    }

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;

    if (!cloudName || !apiKey || !apiSecret) {
      return NextResponse.json({ error: 'Faltan llaves de Cloudinary en Vercel.' }, { status: 500 });
    }

    const timestamp = Math.round(Date.now() / 1000).toString();
    const signature = crypto
      .createHash('sha1')
      .update(`folder=hyuneatelier&timestamp=${timestamp}${apiSecret}`)
      .digest('hex');

    const cloudForm = new FormData();
    cloudForm.append('file', file);
    cloudForm.append('api_key', apiKey);
    cloudForm.append('timestamp', timestamp);
    cloudForm.append('folder', 'hyuneatelier');
    cloudForm.append('signature', signature);

    const uploadRes = await fetch(
      `https://cloudinary.com{cloudName}/image/upload`,
      { method: 'POST', body: cloudForm }
    );
    const data = await uploadRes.json();

    if (!uploadRes.ok || !data.secure_url) {
      return NextResponse.json({ error: 'Error subiendo a Cloudinary' }, { status: 500 });
    }

    return NextResponse.json({ url: data.secure_url }, { status: 200 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Error interno' }, { status: 500 });
  }
}
