"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { collection, addDoc, getDocs, updateDoc, doc, arrayUnion } from "firebase/firestore";
import { firebaseDb, firebaseAuth } from "@/lib/firebaseClient";
import { Sparkles, Heart, Gift, Send, Users, CheckCircle2 } from "lucide-react";

interface Proposal {
  id: string;
  authorName: string;
  authorCode: string;
  group: string;
  ideaTitle: string;
  minVotes: number;
  voters: string[];
  opened?: boolean;
  rewardCode?: string;
}

export default function JoinerGoProposals({
  joinerName,
  joinerCode,
}: {
  joinerName?: string;
  joinerCode?: string;
}) {
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [group, setGroup] = useState("Stray Kids");
  const [ideaTitle, setIdeaTitle] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [votingId, setVotingId] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState(false);

  useEffect(() => {
    loadProposals();
  }, []);

  const loadProposals = async () => {
    try {
      const snap = await getDocs(collection(firebaseDb, "go_proposals"));
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as Proposal[];
      list.sort((a, b) => (b.voters?.length || 0) - (a.voters?.length || 0));
      setProposals(list);
    } catch {}
  };

  const handleCreateProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ideaTitle.trim()) return;
    setSubmitting(true);
    try {
      await addDoc(collection(firebaseDb, "go_proposals"), {
        authorName: joinerName || "Joiner",
        authorCode: joinerCode || "HYU",
        group: group.trim() || "K-Pop",
        ideaTitle: ideaTitle.trim(),
        minVotes: 10,
        voters: firebaseAuth.currentUser ? [firebaseAuth.currentUser.uid] : [],
        opened: false,
      });
      setIdeaTitle("");
      await loadProposals();
    } finally {
      setSubmitting(false);
    }
  };

  const handleVote = async (propId: string) => {
    const uid = firebaseAuth.currentUser?.uid;
    if (!uid) {
      setAuthNotice(true);
      return;
    }
    setVotingId(propId);
    try {
      await updateDoc(doc(firebaseDb, "go_proposals", propId), {
        voters: arrayUnion(uid),
      });
      await loadProposals();
    } finally {
      setVotingId(null);
    }
  };

  return (
    <div className="border border-[#eaeaea] bg-gradient-to-br from-[#fff9fb] via-white to-[#f6fbff] p-6 sm:p-10 space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 pb-6 border-b border-[#f0e6eb]">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 bg-[#f9d8e6] text-[#7a2648] text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full">
            <Sparkles className="w-3 h-3" />
            <span>COMMUNITY WISHLIST · PROPUESTAS DE GO</span>
          </div>
          <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-[#141414]">
            ¿Quieres que abra algún Group Order en especial? ♡
          </h3>
          <p className="text-xs sm:text-sm text-[#555555] leading-relaxed">
            Publica tu idea y compártela con más joiners. Al llegar al mínimo de votos{" "}
            <strong className="text-[#141414]">¡abriremos ese GO!</strong> y recibirás un{" "}
            <span className="font-semibold text-[#7a2648] underline decoration-[#e89bb9] decoration-2 underline-offset-2">
              código de descuento especial
            </span>{" "}
            como recompensa.
          </p>
        </div>

        <div className="flex items-center gap-3 bg-white border border-[#eaeaea] px-4 py-3 rounded-2xl shadow-[0_2px_10px_rgba(0,0,0,0.02)] flex-shrink-0">
          <div className="w-9 h-9 rounded-full bg-[#f9d8e6]/70 flex items-center justify-center text-[#7a2648]">
            <Gift className="w-4 h-4" />
          </div>
          <div className="text-xs">
            <p className="font-bold text-[#141414]">Meta: 10 votos</p>
            <p className="text-[11px] text-[#777777]">Abre GO + Cupón gratis</p>
          </div>
        </div>
      </div>

      <form
        onSubmit={handleCreateProposal}
        className="bg-white border border-[#eaeaea] p-3 sm:p-4 rounded-2xl shadow-[0_4px_20px_rgba(0,0,0,0.02)] flex flex-col md:flex-row items-stretch md:items-center gap-3"
      >
        <div className="md:w-48">
          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#888888] px-2 mb-1">
            Grupo / Artista
          </label>
          <input
            type="text"
            required
            value={group}
            onChange={(e) => setGroup(e.target.value)}
            placeholder="Ej: Stray Kids"
            className="w-full bg-[#fafafa] border border-[#eaeaea] focus:border-[#e89bb9] focus:bg-white outline-none rounded-xl px-3.5 py-2 text-xs font-medium transition-colors"
          />
        </div>

        <div className="flex-1">
          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#888888] px-2 mb-1">
            Álbum, POB o Merch que propones
          </label>
          <input
            type="text"
            required
            value={ideaTitle}
            onChange={(e) => setIdeaTitle(e.target.value)}
            placeholder="Ej: Stray Kids SKZOO Plush Pilot o Enhypen Apple Music POB..."
            className="w-full bg-[#fafafa] border border-[#eaeaea] focus:border-[#e89bb9] focus:bg-white outline-none rounded-xl px-3.5 py-2 text-xs transition-colors"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="md:self-end bg-[#141414] hover:bg-[#333333] disabled:opacity-50 text-white text-xs font-bold uppercase tracking-widest px-6 py-2.5 rounded-xl flex items-center justify-center gap-2 transition-colors h-[38px]"
        >
          <Send className="w-3.5 h-3.5" />
          <span>{submitting ? "Publicando..." : "Proponer GO"}</span>
        </button>
      </form>
// --- FIN BLOQUE 1 ---
      {authNotice && (
        <div className="bg-[#f9d8e6]/50 border border-[#e89bb9] px-4 py-3 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs text-[#7a2648]">
          <span>
            Inicia sesión en tu <strong>Joiner Desk</strong> para registrar tu voto en las
            propuestas.
          </span>
          <Link
            href="/cuenta"
            className="bg-[#141414] text-white text-[11px] font-bold uppercase tracking-wider px-3.5 py-1.5 rounded-full"
          >
            Ingresar ahora
          </Link>
        </div>
      )}

      {proposals.length === 0 ? (
        <div className="text-center py-8 bg-white/70 border border-dashed border-[#e5d5dd] rounded-2xl">
          <p className="text-xs text-[#777777]">
            Aún no hay propuestas publicadas. ¡Sé la primera persona en sugerir un GO arriba! ♡
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {proposals.map((p) => {
            const votes = p.voters?.length || 0;
            const target = p.minVotes || 10;
            const pct = Math.min(100, Math.round((votes / target) * 100));
            const alreadyVoted =
              Boolean(firebaseAuth.currentUser) &&
              p.voters?.includes(firebaseAuth.currentUser!.uid);
            const reachedGoal = votes >= target || p.opened;

            return (
              <div
                key={p.id}
                className="bg-white border border-[#eaeaea] hover:border-[#e89bb9] rounded-2xl p-5 flex flex-col justify-between gap-4 transition-all shadow-[0_2px_12px_rgba(0,0,0,0.02)]"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="bg-[#d8ecfa]/70 text-[#1e4e79] text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full">
                      {p.group}
                    </span>
                    <span className="text-[10px] text-[#888888] font-medium">
                      por {p.authorName} ({p.authorCode})
                    </span>
                  </div>

                  <h4 className="text-sm font-bold text-[#141414] leading-snug line-clamp-2">
                    {p.ideaTitle}
                  </h4>
                </div>

                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#555555]">
                        <Users className="w-3 h-3 text-[#e89bb9]" />
                        {votes} de {target} interesados
                      </span>
                      <span className="font-bold text-[#7a2648]">{pct}%</span>
                    </div>
                    <div className="w-full h-2 bg-[#f5eef1] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          reachedGoal
                            ? "bg-[#68b89e]"
                            : "bg-gradient-to-r from-[#f2b5ce] to-[#e89bb9]"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      disabled={alreadyVoted || votingId === p.id}
                      onClick={() => handleVote(p.id)}
                      className={`w-full py-2 px-3.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                        alreadyVoted
                          ? "bg-[#d7f3ea] text-[#1c5946] cursor-default"
                          : "bg-[#f9d8e6] hover:bg-[#f3c2d7] text-[#7a2648]"
                      }`}
                    >
                      {alreadyVoted ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>¡Voto registrado! ♡</span>
                        </>
                      ) : (
                        <>
                          <Heart className="w-3.5 h-3.5" />
                          <span>
                            {votingId === p.id ? "Registrando..." : "¡Me interesa este GO!"}
                          </span>
                        </>
                      )}
                    </button>
                  </div>

                  {p.rewardCode && (
                    <div className="bg-[#fafafa] border border-[#eaeaea] rounded-lg px-3 py-1.5 text-[11px] font-bold text-[#7a2648] flex items-center justify-center gap-1.5">
                      <Gift className="w-3.5 h-3.5" />
                      <span>Cupón desbloqueado: {p.rewardCode}</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
