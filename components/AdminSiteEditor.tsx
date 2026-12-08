"use client";

import React, { useEffect, useState } from "react";
import {
  BankAccountConfig,
  DEFAULT_SITE_SETTINGS,
  fetchSiteSettings,
  HeroSlideConfig,
  saveSiteSettings,
  SiteSettings,
} from "@/lib/siteSettings";
import {
  Save,
  Plus,
  Trash2,
  CheckCircle2,
  Image as ImageIcon,
  Landmark,
  Type,
  FileText,
} from "lucide-react";

export default function AdminSiteEditor() {
  const [form, setForm] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);

  useEffect(() => {
    fetchSiteSettings().then((data) => {
      setForm(data);
      setLoading(false);
    });
  }, []);

  const updateSlide = (index: number, field: keyof HeroSlideConfig, value: string) => {
    const updated = [...form.heroSlides];
    updated[index] = { ...updated[index], [field]: value };
    setForm({ ...form, heroSlides: updated });
  };

  const updateBank = (index: number, field: keyof BankAccountConfig, value: string) => {
    const updated = [...form.bankAccounts];
    updated[index] = { ...updated[index], [field]: value };
    setForm({ ...form, bankAccounts: updated });
  };

  const addBankAccount = () => {
    setForm({
      ...form,
      bankAccounts: [
        ...form.bankAccounts,
        {
          bankName: "Banco Guayaquil",
          accountType: "Cuenta de Ahorros",
          accountNumber: "",
          holderName: "",
          holderId: "",
          notes: "",
        },
      ],
    });
  };

  const removeBankAccount = (index: number) => {
    const updated = form.bankAccounts.filter((_, i) => i !== index);
    setForm({ ...form, bankAccounts: updated });
  };

  const updateRule = (index: number, value: string) => {
    const updated = [...form.infoRulesList];
    updated[index] = value;
    setForm({ ...form, infoRulesList: updated });
  };

  const addRule = () => {
    setForm({
      ...form,
      infoRulesList: [...form.infoRulesList, "Nueva regla: Escribe aquí el detalle..."],
    });
  };

  const removeRule = (index: number) => {
    const updated = form.infoRulesList.filter((_, i) => i !== index);
    setForm({ ...form, infoRulesList: updated });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(false);
    try {
      await saveSiteSettings(form);
      setSavedMsg(true);
      setTimeout(() => setSavedMsg(false), 4000);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <p className="text-xs text-[#666666] py-6">Cargando configuración del sitio...</p>;
  }

  return (
    <form onSubmit={handleSave} className="space-y-8 text-xs">
      {/* 1. BANNERS HERO DE LA PORTADA */}
      <div className="border border-[#eaeaea] bg-white p-6 space-y-5">
        <div className="flex items-center gap-2 border-b border-[#eaeaea] pb-3">
          <ImageIcon className="w-4 h-4 text-[#e89bb9]" />
          <h3 className="text-sm font-extrabold uppercase tracking-wider">
            1. Fotos y Textos de los 3 Banners Principales (Portada)
          </h3>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {form.heroSlides.map((slide, idx) => (
            <div key={idx} className="border border-[#eaeaea] bg-[#fafafa] p-4 space-y-3">
              <p className="font-extrabold text-[#7a2648] uppercase tracking-wider">
                Banner #{idx + 1}
              </p>

              {slide.image && (
                <div className="aspect-[16/9] w-full overflow-hidden border border-[#eaeaea] bg-white">
                  <img
                    src={slide.image}
                    alt={`Preview ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              <div>
                <label className="block font-bold mb-1">URL de la Foto (Link directo)</label>
                <input
                  type="text"
                  value={slide.image}
                  onChange={(e) => updateSlide(idx, "image", e.target.value)}
                  placeholder="https://imgur.com..."
                  className="w-full border border-[#dcdcdc] bg-white px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-bold mb-1">Etiqueta superior (Tag)</label>
                <input
                  type="text"
                  value={slide.tag}
                  onChange={(e) => updateSlide(idx, "tag", e.target.value)}
                  className="w-full border border-[#dcdcdc] bg-white px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-bold mb-1">Título Principal</label>
                <input
                  type="text"
                  value={slide.title}
                  onChange={(e) => updateSlide(idx, "title", e.target.value)}
                  className="w-full border border-[#dcdcdc] bg-white px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-bold mb-1">Subtítulo</label>
                <textarea
                  rows={2}
                  value={slide.subtitle}
                  onChange={(e) => updateSlide(idx, "subtitle", e.target.value)}
                  className="w-full border border-[#dcdcdc] bg-white px-3 py-2"
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 2. TEXTOS DE PORTADA Y BANNER PROXY */}
      <div className="border border-[#eaeaea] bg-white p-6 space-y-4">
        <div className="flex items-center gap-2 border-b border-[#eaeaea] pb-3">
          <Type className="w-4 h-4 text-[#6ba5d6]" />
          <h3 className="text-sm font-extrabold uppercase tracking-wider">
            2. Textos de Portada y Banner Proxy
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className="block font-bold mb-1">Barra superior rosada (Anuncio)</label>
            <input
              type="text"
              value={form.topBarText}
              onChange={(e) => setForm({ ...form, topBarText: e.target.value })}
              className="w-full border border-[#dcdcdc] px-3 py-2"
            />
          </div>

          <div>
            <label className="block font-bold mb-1">Título sección Group Orders</label>
            <input
              type="text"
              value={form.gosSectionTitle}
              onChange={(e) => setForm({ ...form, gosSectionTitle: e.target.value })}
              className="w-full border border-[#dcdcdc] px-3 py-2"
            />
          </div>

          <div>
            <label className="block font-bold mb-1">Título sección Tienda en Stock</label>
            <input
              type="text"
              value={form.shopSectionTitle}
              onChange={(e) => setForm({ ...form, shopSectionTitle: e.target.value })}
              className="w-full border border-[#dcdcdc] px-3 py-2"
            />
          </div>

          <div>
            <label className="block font-bold mb-1">Etiqueta Banner Proxy</label>
            <input
              type="text"
              value={form.proxyBannerBadge}
              onChange={(e) => setForm({ ...form, proxyBannerBadge: e.target.value })}
              className="w-full border border-[#dcdcdc] px-3 py-2"
            />
          </div>

          <div>
            <label className="block font-bold mb-1">Texto Botón Banner Proxy</label>
            <input
              type="text"
              value={form.proxyBannerCta}
              onChange={(e) => setForm({ ...form, proxyBannerCta: e.target.value })}
              className="w-full border border-[#dcdcdc] px-3 py-2"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block font-bold mb-1">Título Banner Proxy</label>
            <input
              type="text"
              value={form.proxyBannerTitle}
              onChange={(e) => setForm({ ...form, proxyBannerTitle: e.target.value })}
              className="w-full border border-[#dcdcdc] px-3 py-2"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block font-bold mb-1">Descripción Banner Proxy</label>
            <textarea
              rows={2}
              value={form.proxyBannerSubtitle}
              onChange={(e) => setForm({ ...form, proxyBannerSubtitle: e.target.value })}
              className="w-full border border-[#dcdcdc] px-3 py-2"
            />
          </div>
        </div>
      </div>
      {/* 3. CUENTAS BANCARIAS PARA TRANSFERENCIAS */}
      <div className="border border-[#eaeaea] bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eaeaea] pb-3">
          <div className="flex items-center gap-2">
            <Landmark className="w-4 h-4 text-[#68b89e]" />
            <h3 className="text-sm font-extrabold uppercase tracking-wider">
              3. Cuentas Bancarias (Ecuador)
            </h3>
          </div>
          <button
            type="button"
            onClick={addBankAccount}
            className="border border-[#141414] px-3 py-1.5 font-bold uppercase text-[11px] flex items-center gap-1 hover:bg-[#141414] hover:text-white transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Agregar otra cuenta</span>
          </button>
        </div>

        <div className="space-y-4">
          {form.bankAccounts.map((bank, idx) => (
            <div
              key={idx}
              className="border border-[#eaeaea] bg-[#fafafa] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 relative"
            >
              <div>
                <label className="block font-bold mb-1">Banco</label>
                <input
                  type="text"
                  value={bank.bankName}
                  onChange={(e) => updateBank(idx, "bankName", e.target.value)}
                  placeholder="Ej: Banco Pichincha"
                  className="w-full border border-[#dcdcdc] bg-white px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-bold mb-1">Tipo de Cuenta</label>
                <input
                  type="text"
                  value={bank.accountType}
                  onChange={(e) => updateBank(idx, "accountType", e.target.value)}
                  placeholder="Ej: Ahorros / Corriente"
                  className="w-full border border-[#dcdcdc] bg-white px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-bold mb-1">Número de Cuenta</label>
                <input
                  type="text"
                  value={bank.accountNumber}
                  onChange={(e) => updateBank(idx, "accountNumber", e.target.value)}
                  placeholder="Ej: 2201234567"
                  className="w-full border border-[#dcdcdc] bg-white px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-bold mb-1">Titular de la Cuenta</label>
                <input
                  type="text"
                  value={bank.holderName}
                  onChange={(e) => updateBank(idx, "holderName", e.target.value)}
                  placeholder="Nombre completo"
                  className="w-full border border-[#dcdcdc] bg-white px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-bold mb-1">Cédula / RUC</label>
                <input
                  type="text"
                  value={bank.holderId}
                  onChange={(e) => updateBank(idx, "holderId", e.target.value)}
                  placeholder="Ej: 1712345678"
                  className="w-full border border-[#dcdcdc] bg-white px-3 py-2"
                />
              </div>

              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <label className="block font-bold mb-1">Nota opcional</label>
                  <input
                    type="text"
                    value={bank.notes || ""}
                    onChange={(e) => updateBank(idx, "notes", e.target.value)}
                    placeholder="Ej: DeUna disponible"
                    className="w-full border border-[#dcdcdc] bg-white px-3 py-2"
                  />
                </div>
                {form.bankAccounts.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeBankAccount(idx)}
                    className="p-2.5 border border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
                    title="Eliminar cuenta"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
      {/* 4. PÁGINA INFO, REGLAS Y ENVÍOS */}
      <div className="border border-[#eaeaea] bg-white p-6 space-y-5">
        <div className="flex items-center gap-2 border-b border-[#eaeaea] pb-3">
          <FileText className="w-4 h-4 text-[#e89bb9]" />
          <h3 className="text-sm font-extrabold uppercase tracking-wider">
            4. Página Info, Reglas y Tarifas de Envío (/info)
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className="block font-bold mb-1">Título Principal de /info</label>
            <input
              type="text"
              value={form.infoPageTitle}
              onChange={(e) => setForm({ ...form, infoPageTitle: e.target.value })}
              className="w-full border border-[#dcdcdc] px-3 py-2"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block font-bold mb-1">Introducción de /info</label>
            <textarea
              rows={2}
              value={form.infoPageSubtitle}
              onChange={(e) => setForm({ ...form, infoPageSubtitle: e.target.value })}
              className="w-full border border-[#dcdcdc] px-3 py-2"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block font-bold mb-1">Aviso debajo de Cuentas Bancarias</label>
            <textarea
              rows={2}
              value={form.infoBankNote}
              onChange={(e) => setForm({ ...form, infoBankNote: e.target.value })}
              className="w-full border border-[#dcdcdc] px-3 py-2"
            />
          </div>
        </div>

        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <label className="font-bold uppercase tracking-wider text-[#555555]">
              Reglas de Group Orders, Abonos y Cesiones
            </label>
            <button
              type="button"
              onClick={addRule}
              className="border border-[#141414] px-3 py-1 font-bold uppercase text-[11px] flex items-center gap-1 hover:bg-[#141414] hover:text-white"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Agregar regla</span>
            </button>
          </div>

          <div className="space-y-2">
            {form.infoRulesList.map((rule, idx) => (
              <div key={idx} className="flex items-start gap-2">
                <textarea
                  rows={2}
                  value={rule}
                  onChange={(e) => updateRule(idx, e.target.value)}
                  className="flex-1 border border-[#dcdcdc] bg-[#fafafa] focus:bg-white px-3 py-2"
                />
                {form.infoRulesList.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeRule(idx)}
                    className="p-2.5 border border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
                    title="Eliminar regla"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
          <div className="border border-[#eaeaea] bg-[#fafafa] p-3 space-y-2">
            <p className="font-extrabold text-[#1c5946]">QUITO</p>
            <input
              type="text"
              value={form.infoQuitoPrice}
              onChange={(e) => setForm({ ...form, infoQuitoPrice: e.target.value })}
              placeholder="$3.50"
              className="w-full border border-[#dcdcdc] bg-white px-3 py-1.5 font-bold"
            />
            <input
              type="text"
              value={form.infoQuitoDesc}
              onChange={(e) => setForm({ ...form, infoQuitoDesc: e.target.value })}
              className="w-full border border-[#dcdcdc] bg-white px-3 py-1.5"
            />
          </div>

          <div className="border border-[#eaeaea] bg-[#fafafa] p-3 space-y-2">
            <p className="font-extrabold text-[#1e4e79]">PROVINCIA</p>
            <input
              type="text"
              value={form.infoProvinciaPrice}
              onChange={(e) => setForm({ ...form, infoProvinciaPrice: e.target.value })}
              placeholder="$6.50"
              className="w-full border border-[#dcdcdc] bg-white px-3 py-1.5 font-bold"
            />
            <input
              type="text"
              value={form.infoProvinciaDesc}
              onChange={(e) => setForm({ ...form, infoProvinciaDesc: e.target.value })}
              className="w-full border border-[#dcdcdc] bg-white px-3 py-1.5"
            />
          </div>

          <div className="border border-[#eaeaea] bg-[#fafafa] p-3 space-y-2">
            <p className="font-extrabold text-[#7a2648]">SELVA / ORIENTE</p>
            <input
              type="text"
              value={form.infoSelvaPrice}
              onChange={(e) => setForm({ ...form, infoSelvaPrice: e.target.value })}
              placeholder="$7.50"
              className="w-full border border-[#dcdcdc] bg-white px-3 py-1.5 font-bold"
            />
            <input
              type="text"
              value={form.infoSelvaDesc}
              onChange={(e) => setForm({ ...form, infoSelvaDesc: e.target.value })}
              className="w-full border border-[#dcdcdc] bg-white px-3 py-1.5"
            />
          </div>
        </div>

        <div className="space-y-3 pt-2">
          <div>
            <label className="block font-bold mb-1">Título Regla de Bodega</label>
            <input
              type="text"
              value={form.infoWarehouseRuleTitle}
              onChange={(e) =>
                setForm({ ...form, infoWarehouseRuleTitle: e.target.value })
              }
              className="w-full border border-[#dcdcdc] px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">Texto Regla de Bodega</label>
            <textarea
              rows={3}
              value={form.infoWarehouseRuleText}
              onChange={(e) =>
                setForm({ ...form, infoWarehouseRuleText: e.target.value })
              }
              className="w-full border border-[#dcdcdc] px-3 py-2"
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <button
          type="submit"
          disabled={saving}
          className="bg-[#141414] hover:bg-[#333333] text-white font-extrabold uppercase tracking-widest px-8 py-3.5 flex items-center gap-2 transition-colors"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? "Guardando cambios..." : "Guardar Todos los Cambios"}</span>
        </button>

        {savedMsg && (
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1c5946] bg-[#d7f3ea] px-4 py-2.5 rounded-full">
            <CheckCircle2 className="w-4 h-4" />
            <span>¡Cambios guardados y publicados en toda la web! ♡</span>
          </span>
        )}
      </div>
    </form>
  );
}
