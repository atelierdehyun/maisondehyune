'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { firebaseAuth } from '@/lib/firebaseClient';

export default function AdminRouteGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [authorized, setAuthorized] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const verify = async () => {
      try {
        await firebaseAuth.authStateReady();
        const user = firebaseAuth.currentUser;
        if (!user) throw new Error('NO_SESSION');
        const token = await user.getIdToken();
        // This endpoint calls requireAdmin on the server. A normal joiner session is rejected.
        const response = await fetch('/api/admin/operations?collections=comprobantes_pago&limit=1', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        if (!response.ok) throw new Error('NOT_ADMIN');
        if (!cancelled) setAuthorized(true);
      } catch {
        if (!cancelled) router.replace('/');
      } finally {
        if (!cancelled) setChecking(false);
      }
    };
    void verify();
    return () => { cancelled = true; };
  }, [router]);

  if (checking) {
    return <div className="min-h-screen grid place-items-center bg-[#FBF7F5] text-sm font-bold text-[#946477]">Verificando acceso…</div>;
  }
  if (!authorized) return null;
  return <>{children}</>;
}
