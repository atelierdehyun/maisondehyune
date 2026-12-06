import type { Metadata } from "next";
import "./globals.css";
import Navbar from "@/components/Navbar";

export const metadata: Metadata = {
  title: "hyuneatelier ♡ | K-Pop Goods, Group Orders y Proxy en Corea — Ecuador",
  description:
    "Tu espacio para coleccionar K-pop en Ecuador. Álbumes originales, photocards en stock, Group Orders (GOs) y servicio Proxy directo desde Corea.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es">
      <body className="min-h-screen flex flex-col bg-white text-[#141414]">
        <Navbar />
        <main className="flex-1">{children}</main>
        <footer className="border-t border-[#eaeaea] bg-[#fafafa] mt-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 py-12 grid grid-cols-1 md:grid-cols-3 gap-8 text-xs text-[#666666]">
            <div>
              <p className="text-lg font-extrabold text-[#141414] mb-2">
                hyuneatelier <span className="text-[#e89bb9]">♡</span>
              </p>
              <p className="leading-relaxed">
                Tienda de K-pop, Group Orders y servicio Proxy directo desde Corea
                del Sur hasta la puerta de tu casa en Ecuador.
              </p>
            </div>

            <div>
              <p className="font-bold uppercase tracking-wider text-[#141414] mb-3">
                Navegación rápida
              </p>
              <ul className="space-y-2">
                <li>
                  <a href="/tienda" className="hover:text-[#141414]">
                    Tienda (Stock en Ecuador)
                  </a>
                </li>
                <li>
                  <a href="/gos" className="hover:text-[#141414]">
                    Group Orders Abiertos
                  </a>
                </li>
                <li>
                  <a href="/proxy" className="hover:text-[#141414]">
                    Cotizar Proxy en Corea
                  </a>
                </li>
                <li>
                  <a href="/info" className="hover:text-[#141414]">
                    Reglas, Bodega y Cuentas Bancarias
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <p className="font-bold uppercase tracking-wider text-[#141414] mb-3">
                Tarifas de Envío Ecuador
              </p>
              <ul className="space-y-1.5">
                <li>• Quito: $3.50</li>
                <li>• Provincia: $6.50</li>
                <li>• Oriente / Selva: $7.50</li>
                <li className="pt-2 text-[11px] text-[#888888]">
                  * Tiempo máximo en bodega: 30 días calendario tras llegada.
                </li>
              </ul>
            </div>
          </div>
          <div className="border-t border-[#eaeaea] py-4 text-center text-[11px] text-[#888888]">
            © {new Date().getFullYear()} hyuneatelier ♡ · Ecuador
          </div>
        </footer>
      </body>
    </html>
  );
}
