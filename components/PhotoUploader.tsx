"use client";

import React, { useRef, useState } from "react";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { firebaseStorage } from "@/lib/firebaseClient";
import { Upload, Loader2, CheckCircle2 } from "lucide-react";

interface PhotoUploaderProps {
  label?: string;
  value?: string;
  onChange?: (url: string) => void;
  onUploaded?: (url: string) => void;
}

export default function PhotoUploader({
  label = "Subir foto",
  onChange,
  onUploaded,
}: PhotoUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [done, setDone] = useState(false);

  const notifyParent = (url: string) => {
    if (typeof onChange === "function") onChange(url);
    if (typeof onUploaded === "function") onUploaded(url);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setDone(false);
    try {
      // 1. Intentar subida a tu API de Cloudinary (/api/upload)
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });

      if (res.ok) {
        const data = await res.json();
        const url = data.url || data.secure_url;
        if (url) {
          notifyParent(url);
          setDone(true);
          setTimeout(() => setDone(false), 3000);
          return;
        }
      }

      // 2. Respaldo con Firebase Storage si /api/upload no responde
      const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const storageRef = ref(
        firebaseStorage,
        `uploads/${Date.now()}_${cleanName}`
      );
      await uploadBytes(storageRef, file);
      const downloadUrl = await getDownloadURL(storageRef);
      notifyParent(downloadUrl);
      setDone(true);
      setTimeout(() => setDone(false), 3000);
    } catch (err: any) {
      alert(
        "No se pudo subir la imagen (" +
          (err?.message || "intenta de nuevo") +
          "). También puedes pegar el link directo en la caja de arriba."
      );
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />
      <button
        type="button"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
        className="w-full border border-[#dcdcdc] bg-white hover:border-[#141414] rounded-xl px-3 py-2 text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors"
      >
        {uploading ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#e89bb9]" />
            <span>Subiendo desde galería...</span>
          </>
        ) : done ? (
          <>
            <CheckCircle2 className="w-3.5 h-3.5 text-[#1c5946]" />
            <span className="text-[#1c5946]">¡Foto subida!</span>
          </>
        ) : (
          <>
            <Upload className="w-3.5 h-3.5 text-[#7a2648]" />
            <span>{label}</span>
          </>
        )}
      </button>
    </div>
  );
}
