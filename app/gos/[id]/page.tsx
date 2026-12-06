import type { Metadata } from "next";
import { db } from "@/lib/firebaseAdmin";
import type { GroupOrder } from "@/lib/types";
import GoDetailClient from "@/components/GoDetailClient";

interface PageProps {
  params: { id: string };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const snap = await db.collection("group_orders").doc(params.id).get();
  if (!snap.exists) {
    return { title: "Group Order no encontrado | hyuneatelier ♡" };
  }
  const go = snap.data() as GroupOrder;

  return {
    title: `${go.group} — ${go.title} | hyuneatelier ♡`,
    description: `${go.description} · Cierre: ${new Date(go.deadline).toLocaleDateString("es-EC")}`,
    openGraph: {
      title: `${go.group} — ${go.title} ♡`,
      description: go.description,
      images: go.coverImage ? [{ url: go.coverImage }] : [],
    },
  };
}

export default function GoDetailPage({ params }: PageProps) {
  return <GoDetailClient goId={params.id} />;
}
