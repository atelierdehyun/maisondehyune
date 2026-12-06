'use client';

/**
 * Inner admin content wrapper. Global navigation and responsive workspace
 * chrome are owned by AdminAwareShell so routes never render duplicate menus.
 */
export default function AdminShell({ children }: { children: React.ReactNode; pagosPendientes?: number; enviosPendientes?: number }) {
  return <div className="ha-admin-route">{children}</div>;
}
