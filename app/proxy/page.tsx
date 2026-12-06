"use client";

import React, { useState } from "react";
import { collection, addDoc } from "firebase/firestore";
import { firebaseDb } from "@/lib/firebaseClient";
import { Send, CheckCircle2, Plane } from "lucide-react";

export default function ProxyPage() {
  const [url, setUrl] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [details, setDetails] = useState("");
  const [contact, setContact] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await addDoc(collection(firebaseDb, "proxy_quotes"), {
      url: url.trim(),
      imageUrl: imageUrl.trim(),
      details: details.trim(),
      contact: contact.trim(),
      status: "Pendiente",
      createdAt: new Date().toISOString(),
    });
    setSubmitted(true);
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-14">
      <div className="border border-[#eaeaea] bg-white p-8 space-y-6">
        <div className="space-y-1.5 border-b border-[#eaeaea] pb-5">
          <span className="badge-sky text-[10px] font-extrabold uppercase tracking-widest px-2.5 py-0.5">
            PROXY EN COREA · PEDIDOS PERSONALIZADOS
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold pt-1">
            Solicitar Cotización de Corea ♡
          </h1>
          <p className="text-xs text-[#666666]">
            Pega el enlace de Weverse, Bunjang, Musinsa, Olive Young o sube la imagen del
            producto. Te responderemos con el precio final puesto en Ecuador.
          </p>
        </div>

        {submitted ? (
          <div className="bg-[#d7f3ea] border border-[#68b89e] text-[#1c5946] p-6 text-center space-y-3">
            <CheckCircle2 className="w-8 h-8 mx-auto" />
            <h2 className="text-base font-extrabold">¡Solicitud enviada!</h2>
            <p className="text-xs">
              Revisaremos tu ítem en Corea y te enviaremos la cotización exacta por
              WhatsApp o correo en menos de 24 horas.
            </p>
            <button
              onClick={() => {
                setSubmitted(false);
                setUrl("");
                setImageUrl("");
                setDetails("");
              }}
              className="bg-[#141414] text-white text-xs font-bold uppercase px-5 py-2.5"
            >
              Cotizar otro producto
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div>
              <label className="font-bold uppercase tracking-wider block mb-1">
                Enlace del producto en Corea (Opcional si subes foto)
              </label>
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://weverse.io... o https://bunjang.co.kr..."
                className="w-full border border-[#dcdcdc] px-3.5 py-2.5"
              />
            </div>

            <div>
              <label className="font-bold uppercase tracking-wider block mb-1">
                URL de imagen de referencia (Opcional)
              </label>
              <input
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://..."
                className="w-full border border-[#dcdcdc] px-3.5 py-2.5"
              />
            </div>

            <div>
              <label className="font-bold uppercase tracking-wider block mb-1">
                Detalles (Grupo, integrante, talla, versión o notas)
              </label>
              <textarea
                required
                rows={3}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Ej: Stray Kids Lee Know photocard Soundwave Lucky Draw..."
                className="w-full border border-[#dcdcdc] p-3.5"
              />
            </div>

            <div>
              <label className="font-bold uppercase tracking-wider block mb-1">
                Tu Código Joiner (HYU-XXX) o WhatsApp para enviarte el precio
              </label>
              <input
                type="text"
                required
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="Ej: HYU-004 / 0991234567"
                className="w-full border border-[#dcdcdc] px-3.5 py-2.5"
              />
            </div>

            <button
              type="submit"
              className="w-full bg-[#141414] text-white hover:bg-[#333333] font-bold uppercase tracking-widest py-3.5 flex items-center justify-center gap-2"
            >
              <Plane className="w-4 h-4" />
              <span>Enviar Cotización a Hyuneatelier</span>
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
