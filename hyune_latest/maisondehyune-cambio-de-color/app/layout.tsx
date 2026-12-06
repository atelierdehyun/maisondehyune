
import type { Metadata } from "next";
import "./globals.css";
import VerificarPerfilModal from "./VerificarPerfilModal";
import AdminAwareShell from "@/components/AdminAwareShell";

export const metadata: Metadata = {
  title: "Hyuneatelier",
  applicationName: "Hyuneatelier",
  description: "K-pop goods, group orders and collectibles curated with love by Hyuneatelier.",
  manifest: "/manifest.json",
  themeColor: "#FFFFFF",

  icons: {
    icon: [
      {
        url: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        url: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
    apple: [
      {
        url: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
    ],
  },

  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Hyuneatelier",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es">
      <body className="antialiased min-h-screen bg-white text-zinc-700 selection:bg-[#F3DCE6] selection:text-[#493744]">
        <AdminAwareShell>{children}</AdminAwareShell>

        <VerificarPerfilModal />
      </body>
    </html>
  );
}
