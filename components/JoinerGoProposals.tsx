"use client";

import React, { useEffect, useState } from "react";
import { collection, addDoc, getDocs, updateDoc, doc, arrayUnion } from "firebase/firestore";
import { firebaseDb, firebaseAuth } from "@/lib/firebaseClient";
import { Sparkles, Heart, Gift, Send } from "lucide-react";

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
  joinerName: string;
  joinerCode: string;
}) {
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [group, setGroup] = useState("Stray Kids");
  const [ideaTitle, setIdeaTitle] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadProposals();
  }, []);

  const loadProposals = async () => {
    try {
      const snap = await getDocs(collection(firebaseDb, "go_proposals"));
      setProposals(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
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
        group: group.trim(),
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
    if (!uid) return;
    await updateDoc(doc(firebaseDb, "go_proposals", propId), {
      voters: arrayUnion(uid),
    });
    await loadProposals();
  };

  return (
    <div className="space-y-6 text-xs">
      <div className="border border-[#e89bb9] bg-[#f9d8e6]/30 p-5 space-y-2">
        <div className="flex items-center gap-2 text-sm font-extrabold text-[#7a2648]">
          <Sparkles className="w-4 h-4" />
          <span>¡Hola! ♡ ¿Quieres que abra algún Group Order en especial?</span>
        </div>
        <p className="text-[#444444] leading-relaxed">
          Deja tu idea aquí abajo y compártela con tus conocidos o gente interesada. Si llena el
          mínimo de personas interesadas, <strong>¡abriremos ese GO!</strong> Además, cada vez que se
          abra un GO gracias a tu propuesta recibirás un{" "}
          <strong className="text-[#7a2648]">código de descuento especial</strong>.
        </p>
      </div>

      <form
        onSubmit={handleCreateProposal}
        className="border border-[#eaeaea] bg-white p-5 flex flex-wrap items-end gap-3"
      >
        <div className="w-full sm:w-44">
          <label className="block font-bold mb-1">Grupo</label>
          <input
            type="text"
            required
            value={group}
            onChange={(e) => setGroup(e.target.value)}
            placeholder="Ej: ENHYPEN"
            className="w-full border border-[#dcdcdc] px-3 py-2"
          />
        </div>
        <div className="flex-1 min-w-[200px]">
          <label className="block font-bold mb-1">¿Qué álbum, POB o merch propones?</label>
          <input
            type="text"
            required
            value={ideaTitle}
            onChange={(e) => setIdeaTitle(e.target.value)}
            placeholder="Ej: Stray Kids SKZOO Plush Pilot o Enhypen Apple Music POB..."
            className="w-full border border-[#dcdcdc] px-3 py-2"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="bg-[#141414] text-white font-extrabold uppercase px-5 py-2.5 flex items-center gap-1.5"
        >
          <Send className="w-3.5 h-3.5" />
          <span>Publicar idea</span>
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {proposals.map((p) => {
          const votes = p.voters?.length || 0;
          const pct = Math.min(100, Math.round((votes / (p.minVotes || 10)) * 100));
          const alreadyVoted =
            firebaseAuth.currentUser && p.voters?.includes(firebaseAuth.currentUser.uid);

          return (
            <div key={p.id} className="border border-[#eaeaea] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="badge-pink text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                  Propuesto por {p.authorName} ({p.authorCode})
                </span>
                <span className="text-[11px] font-extrabold text-[#1c5946]">
                  {votes} / {p.minVotes || 10} votos
                </span>
              </div>

              <div>
                <p className="text-[10px] font-extrabold uppercase text-[#888888]">{p.group}</p>
                <h4 className="text-sm font-extrabold mt-0.5">{p.ideaTitle}</h4>
              </div>

              <div className="w-full h-2 bg-[#f0f0f0] overflow-hidden">
                <div className="h-full bg-[#e89bb9]" style={{ width: `${pct}%` }} />
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  disabled={Boolean(alreadyVoted)}
                  onClick={() => handleVote(p.id)}
                  className={`px-4 py-1.5 font-extrabold flex items-center gap-1.5 ${
                    alreadyVoted
                      ? "bg-[#d7f3ea] text-[#1c5946]"
                      : "bg-[#f9d8e6] hover:bg-[#f3c2d7] text-[#7a2648]"
                  }`}
                >
                  <Heart className="w-3.5 h-3.5" />
                  <span>{alreadyVoted ? "¡Ya votaste! ♡" : "Votar aquí si te interesa"}</span>
                </button>

                {p.rewardCode && (
                  <span className="text-[11px] font-extrabold text-[#7a2648] flex items-center gap-1">
                    <Gift className="w-3.5 h-3.5" />
                    <span>Cupón: {p.rewardCode}</span>
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
