"use client";

import React from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Clock,
  Truck,
  CreditCard,
  AlertTriangle,
  ArrowRight,
  Copy,
  Check,
} from "lucide-react";

const BANK_ACCOUNTS = [
  {
    bank: "Banco Pichincha",
    type: "Cuenta de Ahorros",
    number: "0000000000", // Reemplaza con tu número real
    holder: "Nombre del Titular", // Reemplaza con tu nombre
    idNumber: "1700000000", // Reemplaza con tu cédula
    badge: "badge-sky",
  },
  {
    bank: "Banco Guayaquil / Produbanco",
    type: "Cuenta de Ahorros",
    number: "0000000000", // Reemplaza con tu número real
    holder: "Nombre del Titular", // Reemplaza con tu nombre
    idNumber: "1700000000", // Reemplaza con tu cédula
    badge: "badge-mint",
  },
];

export default function InfoPage() {
  const [copiedIndex, setCopiedIndex] = React.useState<number | null>(null);

  const handleCopy = (text: string, index: number) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  return (
    <div className="bg-white text-[#141414] max-w-5xl mx-auto px-4 sm:px-8 py-12 space-y-14">
      {/* Encabezado Editorial */}
      <div className="border-b border-[#eaeaea] pb-8">
        <span className="badge-pink text-[10px] font-bold uppercase tracking-widest px-2.5 py-1">
          GUÍA OFICIAL · HYUNEATELIER
        </span>
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight mt-3">
          Reglas, Envíos y Cuentas Bancarias ♡
        </h1>
        <p className="text-sm text-[#666666] mt-2 max-w-2xl">
          Lee atentamente nuestras condiciones antes de unirte a un Group Order (GO) o
          realizar un pedido en tienda. Al hacer un claim, aceptas automáticamente estas
          reglas.
        </p>
      </div>

      {/* 1. CUENTAS BANCARIAS PARA PAGOS */}
      <section className="space-y-5">
        <div className="flex items-center gap-2">
          <CreditCard className="w-5 h-5 text-[#e89bb9]" />
          <h2 className="text-xl font-bold">1. Cuentas Oficiales para Transferencias</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {BANK_ACCOUNTS.map((acc, idx) => (
            <div
              key={idx}
              className="border border-[#eaeaea] bg-[#fafafa] p-6 space-y-3 relative"
            >
              <div className="flex items-center justify-between">
                <span className={`${acc.badge} text-[10px] font-bold uppercase px-2.5 py-0.5`}>
                  {acc.type}
                </span>
                <button
                  onClick={() => handleCopy(acc.number, idx)}
                  className="text-xs font-semibold text-[#555555] hover:text-[#141414] flex items-center gap-1"
                >
                  {copiedIndex === idx ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#1c5946]" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar cuenta</span>
                    </>
                  )}
                </button>
              </div>

              <h3 className="text-lg font-extrabold">{acc.bank}</h3>
              <div className="text-xs space-y-1 text-[#444444]">
                <p>
                  <strong>Número:</strong> {acc.number}
                </p>
                <p>
                  <strong>Titular:</strong> {acc.holder}
                </p>
                <p>
                  <strong>Cédula:</strong> {acc.idNumber}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="bg-[#f9d8e6]/30 border border-[#f9d8e6] p-4 text-xs text-[#7a2648] flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <p>
            <strong>Regla de Comprobantes Únicos:</strong> Todos los pagos deben
            registrarse desde tu <em>Joiner Desk</em> ingresando el{" "}
            <strong>número exacto de comprobante</strong> y la foto legible. El sistema
            rechazará automáticamente comprobantes duplicados o alterados.
          </p>
        </div>
      </section>

      {/* 2. REGLAS DE GROUP ORDERS (GOs) Y CESIONES */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Clock className="w-5 h-5 text-[#6ba5d6]" />
          <h2 className="text-xl font-bold">2. Group Orders (GOs), Abonos y Cesiones</h2>
        </div>

        <ul className="border border-[#eaeaea] divide-y divide-[#eaeaea] text-xs sm:text-sm text-[#333333]">
          <li className="p-4">
            <strong>• Claims sin cancelación:</strong> Una vez reclamado un ítem en un GO
            o en tienda, no se aceptan cancelaciones ni devoluciones de dinero.
          </li>
          <li className="p-4">
            <strong>• Abonos y plazos:</strong> Puedes realizar abonos parciales desde tu
            perfil, pero el saldo total debe cubrirse antes de la fecha límite indicada en
            cada GO. Los pagos tardíos generan recargo acumulado.
          </li>
          <li className="p-4">
            <strong>• Cesión de ítems (Transfers):</strong> Si ya no deseas un ítem,
            puedes cederlo a otra <em>joiner</em> registrada desde tu perfil. La cesión
            solo se hace efectiva cuando la otra persona la acepta en su cuenta.
          </li>
          <li className="p-4">
            <strong>• Sala privada del GO:</strong> Al unirte a un GO tendrás acceso a su
            sala privada con actualizaciones en tiempo real, pruebas de compra en Corea
            (<em>proofs</em>) y llegadas.
          </li>
        </ul>
      </section>

      {/* 3. BODEGA (30 DÍAS) Y TARIFAS DE ENVÍO */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Truck className="w-5 h-5 text-[#68b89e]" />
          <h2 className="text-xl font-bold">3. Bodega y Envíos en Ecuador</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="border border-[#eaeaea] p-5 text-center">
            <span className="badge-mint text-[10px] font-bold uppercase px-2 py-0.5">
              QUITO
            </span>
            <p className="text-2xl font-extrabold mt-2">$3.50</p>
            <p className="text-xs text-[#666666] mt-1">Entrega local / courier Quito</p>
          </div>
          <div className="border border-[#eaeaea] p-5 text-center">
            <span className="badge-sky text-[10px] font-bold uppercase px-2 py-0.5">
              PROVINCIA
            </span>
            <p className="text-2xl font-extrabold mt-2">$6.50</p>
            <p className="text-xs text-[#666666] mt-1">Servientrega / Courier nacional</p>
          </div>
          <div className="border border-[#eaeaea] p-5 text-center">
            <span className="badge-pink text-[10px] font-bold uppercase px-2 py-0.5">
              SELVA / ORIENTE
            </span>
            <p className="text-2xl font-extrabold mt-2">$7.50</p>
            <p className="text-xs text-[#666666] mt-1">Destinos amazónicos y especiales</p>
          </div>
        </div>

        <div className="bg-[#fafafa] border border-[#eaeaea] p-5 space-y-2 text-xs sm:text-sm">
          <div className="flex items-center gap-2 font-bold text-[#141414]">
            <AlertTriangle className="w-4 h-4 text-[#e89bb9]" />
            <span>Regla estricta de Bodega (Máximo 30 días)</span>
          </div>
          <p className="text-[#555555] leading-relaxed">
            Puedes esperar a que lleguen todos tus pedidos para consolidarlos en un solo
            paquete (o solicitar <strong>envío compartido</strong> con otra joiner). Sin
            embargo, si un ítem permanece en bodega <strong>más de 1 mes (30 días)</strong>{" "}
            desde su llegada sin solicitud de envío, pasará automáticamente a estado{" "}
            <strong>Abandonado</strong> y perderás el derecho de reclamo sin reembolso.
          </p>
        </div>
      </section>

      <div className="pt-4 flex justify-center">
        <Link
          href="/cuenta"
          className="bg-[#141414] text-white hover:bg-[#333333] text-xs font-bold uppercase tracking-widest px-8 py-4 inline-flex items-center gap-2"
        >
          <span>Ir a mi Joiner Desk</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  );
}
