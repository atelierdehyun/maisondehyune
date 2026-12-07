"use client";

import React, { useState } from "react";
import { Upload, Loader2 } from "lucide-react";

interface Props {
  label?: string;
  onUploaded: (url: string) => void;
}

export default function PhotoUploader({ label = "Subir foto de mi galería", onUploaded }: Props) {
  const [uploading, setUploading] = useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (res.ok && data.url) {
        onUploaded(data.url);
      } else {
        alert(data.error || "No se pudo subir la foto.");
      }
    } finally {
      setUploading(false);
    }
  };

  return (
    <label className="cursor-pointer inline-flex items-center gap-1.5 bg-[#f9d8e6] hover:bg-[#f4c4d8] text-[#7a2648] font-bold text-[11px] uppercase tracking-wider px-3 py-2 border border-[#e89bb9]">
      {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
      <span>{uploading ? "Subiendo..." : label}</span>
      <input
        type="file"
        accept="image/*"
        onChange={handleFile}
        disabled={uploading}
        className="hidden"
      />
    </label>
  );
}
