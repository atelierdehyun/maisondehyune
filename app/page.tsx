"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import styles from "./home.module.css";

type PublicGo = {
  id: number | string;
  title?: string;
  name?: string;
  group_name?: string;
  status?: string;
  imagen_general?: string | null;
  fecha_cierre?: string | null;
  fecha_limite?: string | null;
  deadline?: string | null;
};

const groups = [
  { name: "Stray Kids", mark: "SKZ", tone: "skz" },
  { name: "ENHYPEN", mark: "EN-", tone: "enhypen" },
  { name: "TXT", mark: "✳", tone: "txt" },
  { name: "SEVENTEEN", mark: "SVT", tone: "svt" },
  { name: "ATEEZ", mark: "ATEEZ", tone: "ateez" },
  { name: "RIIZE", mark: "RIIZE", tone: "riize" },
];

function isVisibleGo(go: PublicGo) {
  const status = String(go.status || "").toLowerCase().trim();
  return !status || status === "open";
}

function closingLabel(go: PublicGo) {
  const value = go.fecha_cierre || go.fecha_limite || go.deadline;
  if (!value) return "Consulta los detalles";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return `Cierre: ${date.toLocaleDateString("es-EC", { day: "numeric", month: "short", timeZone: "UTC" })}`;
}

export default function HomePage() {
  const [gos, setGos] = useState<PublicGo[]>([]);
  const [loadingGos, setLoadingGos] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/public/gos", { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error("No se pudieron cargar los GOs");
        return response.json();
      })
      .then((data) => {
        if (active) setGos(Array.isArray(data?.gos) ? data.gos.filter(isVisibleGo).slice(0, 3) : []);
      })
      .catch(() => { if (active) setGos([]); })
      .finally(() => { if (active) setLoadingGos(false); });
    return () => { active = false; };
  }, []);

  return (
    <div className={styles.home}>
      <div className={styles.topline}>♡ K-POP GOODS <i>·</i> GROUP ORDERS <i>·</i> PROXY EN COREA <i>·</i> ENVÍOS A ECUADOR ♡</div>
      <header className={styles.header}>
        <Link href="/" className={styles.logo} aria-label="Hyuneatelier, inicio">hyuneatelier <span>♡</span></Link>
        <nav className={styles.nav} aria-label="Navegación principal">
          <Link className={styles.activeNav} href="/">Inicio</Link><Link href="/shop">Tienda</Link><Link href="/gos">GOs</Link><Link href="/proxy-service">Proxy</Link><Link href="/guia">Guía</Link><Link href="/info-rules">Info</Link>
        </nav>
        <div className={styles.headerActions}><Link href="/shop" aria-label="Buscar" className={styles.iconButton}>⌕</Link><Link href="/joiner-login" aria-label="Mi cuenta" className={styles.iconButton}>♙</Link><Link href="/shop" aria-label="Tienda" className={styles.iconButton}>♡</Link></div>
      </header>

      <main className={styles.content}>
        <section className={styles.hero} aria-labelledby="home-title">
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>TU ESPACIO PARA COLECCIONAR K-POP ♡</p>
            <h1 id="home-title">hyuneatelier <span>♡</span></h1>
            <p className={styles.heroDescription}>Tu tienda de K-pop, group orders y proxy en Corea para conseguir tus álbumes, merch y photocards favoritas.</p>
            <div className={styles.heroButtons}><Link href="/shop" className={styles.primaryButton}>♧ <span>Ir a la tienda</span> →</Link><Link href="/gos" className={styles.secondaryButton}>◇ <span>Ver GOs activos</span> →</Link></div>
            <p className={styles.heroFootnote}>Compras en Corea · Atención personalizada · Envíos a Ecuador</p>
          </div>
          <div className={styles.heroVisual} aria-label="Inspiración de colección K-pop"><div className={styles.photoLeft}><img src="https://i.postimg.cc/FKZt0hDG/441894935b5b1026b720976faa08bc5e.jpg" alt="Hyunjin — de lia para hyune" /></div><div className={styles.photoRight}><img src="https://i.postimg.cc/C5fSGWZs/eca2f6969986d86cf77c8801c39c0026.jpg" alt="Hyunjin — inspiración para tu colección" /></div><span className={styles.sparkleOne}>✧</span><span className={styles.sparkleTwo}>✦</span><span className={styles.ribbon}>୨୧</span></div>
        </section>

        <section className={styles.services} aria-label="Nuestros servicios">
          <div><span className={styles.serviceIcon}>♧</span><p><b>Merch original</b><small>Álbumes, MD, POBs y más</small></p></div>
          <div><span className={styles.serviceIcon}>୨୧</span><p><b>Fanmade</b><small>Diseños exclusivos ♡</small></p></div>
          <div><span className={styles.serviceIcon}>◇</span><p><b>Group Orders (GOs)</b><small>Pedidos en conjunto</small></p></div>
          <div><span className={styles.serviceIcon}>✈</span><p><b>Envíos a Ecuador</b><small>Seguimiento y soporte</small></p></div>
        </section>

        <section className={styles.groupSection}>
          <div className={styles.sectionHeading}><h2>Descubre por grupo <span>♡</span></h2><Link href="/shop">Ver todos →</Link></div>
          <div className={styles.groupGrid}>{groups.map((group) => <Link href="/shop" key={group.name} className={`${styles.groupTile} ${styles[group.tone]}`}><strong>{group.mark}</strong><span>{group.name}</span></Link>)}</div>
        </section>

        <section className={styles.featureGrid}>
          <div className={styles.gosPanel}>
            <div className={styles.sectionHeading}><h2>♡ GOs abiertos</h2><Link href="/gos">Ver todos los GOs →</Link></div>
            {loadingGos ? <div className={styles.goGrid}>{[1,2,3].map((n) => <div className={styles.loadingCard} key={n}/>)}</div> : gos.length ? (
              <div className={styles.goGrid}>{gos.map((go) => <Link href={`/gos?go=${encodeURIComponent(String(go.id))}`} className={styles.goCard} key={go.id}><div className={styles.goImage}>{go.imagen_general ? <img src={go.imagen_general} alt=""/> : <div className={styles.goImageFallback}>୨୧</div>}<span>GO Abierto</span><b>♡</b></div><div className={styles.goInfo}><strong>{go.title || go.name || "Group Order"}</strong><small>{go.group_name || "K-pop"} · {closingLabel(go)}</small></div></Link>)}</div>
            ) : <div className={styles.emptyGos}><span>୨୧</span><p>Pronto encontrarás aquí nuestros próximos GOs.</p><Link href="/gos">Explorar todos los GOs →</Link></div>}
          </div>
          <aside className={styles.newsPanel}><h2>♧ Novedades</h2><Link href="/gos"><span>✧</span><b>Conoce los GOs disponibles</b><small>Ver</small></Link><Link href="/shop"><span>♡</span><b>Descubre el catálogo</b><small>Ver</small></Link><Link href="/proxy-service"><span>✈</span><b>Compras en tiendas coreanas</b><small>Info</small></Link><Link href="/info-rules" className={styles.newsButton}>Ver información y novedades →</Link></aside>
        </section>

      </main>

    </div>
  );
}
