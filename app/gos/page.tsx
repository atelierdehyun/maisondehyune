"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import type { GroupOrder } from "@/lib/types";
import { Clock, Share2, Check, ArrowRight, Users } from "lucide-react";

function formatGoDeadline(deadline: unknown): string {
  if (!deadline) return "Sin fecha";

  let parsed: Date | null = null;

  if (deadline instanceof Date) {
    parsed = deadline;
  } else if (typeof deadline === "number") {
    parsed = new Date(deadline);
  } else if (typeof deadline === "string") {
    const trimmed = deadline.trim();
    if (!trimmed) return "Sin fecha";
    parsed = new Date(trimmed);
  } else if (typeof deadline === "object") {
    const obj = deadline as {
      toDate?: () => Date;
      seconds?: number;
      _seconds?: number;
    };
    if (typeof obj.toDate === "function") {
      parsed = obj.toDate();
    } else if (typeof obj.seconds === "number") {
      parsed = new Date(obj.seconds * 1000);
    } else if (typeof obj._seconds === "number") {
      parsed = new Date(obj._seconds * 1000);
    }
  }

  if (!parsed || Number.isNaN(parsed.getTime())) {
    return "Sin fecha";
  }

  return parsed.toLocaleDateString("es-EC", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function GroupOrdersPage() {
  const [gos, setGos] = useState<GroupOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedGroup, setSelectedGroup] = useState("Todos");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    loadGos();
  }, []);

  const loadGos = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/datos-reales", { cache: "no-store" });
      if (!res.ok) {
        setGos([]);
        return;
      }
      const data = await res.json();
      if (Array.isArray(data.gos)) {
        setGos(data.gos);
      } else {
        setGos([]);
      }
    } catch {
      setGos([]);
    } finally {
      setLoading(false);
    }
  };

  const visiblePublicGos = gos.filter(
    (g) => (g.status as string) !== "Guardado" && (g.status as string) !== "Cancelado"
  );

  const groupsTabs = ["Todos", ...Array.from(new Set(visiblePublicGos.map((g) => g.group)))];

  const filteredGos = visiblePublicGos.filter(
    (g) => selectedGroup === "Todos" || g.group === selectedGroup
  );

  const handleCopyLink = (goId: string) => {
    const url = `${window.location.origin}/gos/${goId}`;
    navigator.clipboard.writeText(url);
    setCopiedId(goId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-10 space-y-8">
      <div className="border-b border-[#eaeaea] pb-6">
        <span className="badge-pink text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5">
          PREÓRDENES DESDE COREA · HYUNEATELIER
        </span>
        <h1 className="text-3xl font-extrabold tracking-tight mt-2">
          Group Orders (GOs) ♡
        </h1>
        <p className="text-xs text-[#666666] mt-1 max-w-2xl">
          Reclama tu ítem al instante sin esperar confirmación manual. Al unirte se
          habilitará automáticamente tu acceso a la sala privada del GO y a tus claims.
        </p>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-2">
        {groupsTabs.map((group) => (
          <button
            key={group}
            onClick={() => setSelectedGroup(group)}
            className={`px-4 py-2 text-xs font-bold uppercase tracking-wider whitespace-nowrap border transition-colors ${
              selectedGroup === group
                ? "bg-[#141414] text-white border-[#141414]"
                : "bg-white text-[#444444] border-[#eaeaea] hover:border-[#141414]"
            }`}
          >
            {group === "Todos" ? `Todos (${visiblePublicGos.length})` : group}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-16 text-center text-xs uppercase tracking-widest text-[#888888]">
          Cargando Group Orders...
        </div>
      ) : filteredGos.length === 0 ? (
        <div className="border border-[#eaeaea] bg-[#fafafa] p-12 text-center text-sm text-[#666666]">
          No hay Group Orders publicados en esta categoría todavía.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredGos.map((go) => (
            <div
              key={go.id}
              className="border border-[#eaeaea] bg-white flex flex-col justify-between group"
            >
              <div>
                <div className="relative aspect-square bg-[#fafafa] border-b border-[#eaeaea] overflow-hidden flex items-center justify-center">
                  <img
                    src={go.coverImage}
                    alt={go.title}
                    className="w-full h-full object-contain p-2 group-hover:scale-105 transition-transform duration-500"
                  />

                  <span className="absolute top-3 left-3 badge-mint text-[10px] font-extrabold uppercase px-2.5 py-1">
                    {go.status}
                  </span>
                  <span className="absolute top-3 right-3 bg-white/95 text-[#141414] text-[10px] font-bold uppercase px-2.5 py-1">
                    {go.group}
                  </span>
                </div>

                <div className="p-5 space-y-3">
                  <h2 className="text-base font-extrabold leading-snug">{go.title}</h2>
                  <p className="text-xs text-[#666666] line-clamp-2">{go.description}</p>

                  <div className="bg-[#f9d8e6]/35 border border-[#f9d8e6] px-3 py-2 flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase text-[#7a2648] flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      <span>Cierre:</span>
                    </span>
                    <span className="text-xs font-extrabold text-[#7a2648]">
                      {formatGoDeadline(go.deadline)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="px-5 pb-5 pt-2 flex items-center gap-2">
                <Link
                  href={`/gos/${go.id}`}
                  className="flex-1 bg-[#141414] text-white hover:bg-[#333333] py-3 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Ver Opciones / Sala del GO</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>

                <button
                  onClick={() => handleCopyLink(go.id)}
                  className="p-3 border border-[#eaeaea] hover:border-[#141414] text-[#444444]"
                  title="Copiar enlace con vista previa"
                >
                  {copiedId === go.id ? (
                    <Check className="w-4 h-4 text-[#1c5946]" />
                  ) : (
                    <Share2 className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
