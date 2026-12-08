"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  DEFAULT_SITE_SETTINGS,
  fetchSiteSettings,
  SiteSettings,
} from "@/lib/siteSettings";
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

const BADGE_CYCLE = ["badge-sky", "badge-mint", "badge-pink"];

export default function InfoPage() {
  const [cfg, setCfg] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  useEffect(() => {
    fetchSiteSettings().then((data) => setCfg(data));
  }, []);

  const handleCopy = (text: string, index: number) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  return (
    <div className="bg-white text-[#141414] max-w-5xl mx-auto px-4 sm:px-8 py-12 space-y-14">
      <div className="border-b border-[#eaeaea] pb-8">
        <span className="badge-pink text-[10px] font-bold uppercase tracking-widest px-2.5 py-1">
          GUÍA OFICIAL · HYUNEATELIER
        </span>
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight mt-3">
          {cfg.infoPageTitle}
        </h1>
        <p className="text-sm text-[#666666] mt-2 max-w-2xl">
          {cfg.infoPageSubtitle}
        </p>
      </div>

      <section className="space-y-5">
        <div className="flex items-center gap-2">
          <CreditCard className="w-5 h-5 text-[#e89bb9]" />
          <h2 className="text-xl font-bold">1. Cuentas Oficiales para Transferencias</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {cfg.bankAccounts.map((acc, idx) => (
            <div
              key={idx}
              className="border border-[#eaeaea] bg-[#fafafa] p-6 space-y-3 relative"
            >
              <div className="flex items-center justify-between">
                <span
                  className={`${
                    BADGE_CYCLE[idx % BADGE_CYCLE.length]
                  } text-[10px] font-bold uppercase px-2.5 py-0.5`}
                >
                  {acc.accountType}
                </span>
                <button
                  onClick={() => handleCopy(acc.accountNumber, idx)}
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

              <h3 className="text-lg font-extrabold">{acc.bankName}</h3>
              <div className="text-xs space-y-1 text-[#444444]">
                <p>
                  <strong>Número:</strong> {acc.accountNumber}
                </p>
                <p>
                  <strong>Titular:</strong> {acc.holderName}
                </p>
                <p>
                  <strong>Cédula:</strong> {acc.holderId}
                </p>
                {acc.notes && <p className="text-[#777777] pt-1">{acc.notes}</p>}
              </div>
            </div>
          ))}
        </div>

        <div className="bg-[#f9d8e6]/30 border border-[#f9d8e6] p-4 text-xs text-[#7a2648] flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <p>{cfg.infoBankNote}</p>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Clock className="w-5 h-5 text-[#6ba5d6]" />
          <h2 className="text-xl font-bold">2. Group Orders (GOs), Abonos y Cesiones</h2>
        </div>

        <ul className="border border-[#eaeaea] divide-y divide-[#eaeaea] text-xs sm:text-sm text-[#333333]">
          {cfg.infoRulesList.map((rule, idx) => (
            <li key={idx} className="p-4">
              • {rule}
            </li>
          ))}
        </ul>
      </section>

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
            <p className="text-2xl font-extrabold mt-2">{cfg.infoQuitoPrice}</p>
            <p className="text-xs text-[#666666] mt-1">{cfg.infoQuitoDesc}</p>
          </div>
          <div className="border border-[#eaeaea] p-5 text-center">
            <span className="badge-sky text-[10px] font-bold uppercase px-2 py-0.5">
              PROVINCIA
            </span>
            <p className="text-2xl font-extrabold mt-2">{cfg.infoProvinciaPrice}</p>
            <p className="text-xs text-[#666666] mt-1">{cfg.infoProvinciaDesc}</p>
          </div>
          <div className="border border-[#eaeaea] p-5 text-center">
            <span className="badge-pink text-[10px] font-bold uppercase px-2 py-0.5">
              SELVA / ORIENTE
            </span>
            <p className="text-2xl font-extrabold mt-2">{cfg.infoSelvaPrice}</p>
            <p className="text-xs text-[#666666] mt-1">{cfg.infoSelvaDesc}</p>
          </div>
        </div>

        <div className="bg-[#fafafa] border border-[#eaeaea] p-5 space-y-2 text-xs sm:text-sm">
          <div className="flex items-center gap-2 font-bold text-[#141414]">
            <AlertTriangle className="w-4 h-4 text-[#e89bb9]" />
            <span>{cfg.infoWarehouseRuleTitle}</span>
          </div>
          <p className="text-[#555555] leading-relaxed">{cfg.infoWarehouseRuleText}</p>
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
