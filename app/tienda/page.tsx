function getBaseSetTitle(rawTitle: string): string {
  const clean = String(rawTitle || "").trim();
  if (!clean) return "";
  const withoutDash = clean.includes(" — ")
    ? clean.split(" — ")[0].trim()
    : clean.includes(" - ")
    ? clean.split(" - ")[0].trim()
    : clean;
  return withoutDash.replace(/\s*#\d+\s*$/i, "").trim();
}

function extractOptionLabel(raw: any, fallbackTitle = "", fallbackMember = ""): string {
  if (typeof raw === "string") return raw.trim();
  const direct = String(
    raw?.label ||
      raw?.name ||
      raw?.nombre ||
      raw?.option ||
      raw?.opcion ||
      raw?.selectedOption ||
      raw?.claimOption ||
      raw?.variant ||
      raw?.title ||
      raw?.member ||
      ""
  ).trim();
  if (direct) return direct;
  if (fallbackMember.trim()) return fallbackMember.trim();
  const cleanTitle = String(fallbackTitle || "").trim();
  if (cleanTitle.includes(" — ")) return cleanTitle.split(" — ").slice(1).join(" — ").trim();
  if (cleanTitle.includes(" - ")) return cleanTitle.split(" - ").slice(1).join(" - ").trim();
  return cleanTitle || "Opción";
}

function extractItemOptions(item: any, allItems: any[] = []): ParsedShopOption[] {
  const fallbackImg = String(item?.image || "").trim();
  const fallbackPrice = Number(item?.price ?? 0);
  const fallbackStock = Math.max(0, Number(item?.stock ?? 0));

  const rawList =
    Array.isArray(item?.options) && item.options.length > 0
      ? item.options
      : Array.isArray(item?.variants) && item.variants.length > 0
      ? item.variants
      : Array.isArray(item?.items) && item.items.length > 0
      ? item.items
      : [];

  if (rawList.length > 0) {
    const mapped = rawList
      .map((opt: any) => {
        const lbl = extractOptionLabel(opt, item?.title, item?.member);
        if (!lbl) return null;
        return {
          label: lbl,
          price:
            typeof opt === "object" && opt !== null && opt.price !== undefined
              ? Number(opt.price)
              : typeof opt === "object" && opt !== null && opt.precio !== undefined
              ? Number(opt.precio)
              : fallbackPrice,
          stock:
            typeof opt === "object" && opt !== null && opt.stock !== undefined
              ? Math.max(0, Number(opt.stock))
              : fallbackStock > 0
              ? fallbackStock
              : 1,
          image:
            typeof opt === "object" && opt !== null
              ? String(opt.image || opt.imagen || fallbackImg || "").trim()
              : fallbackImg,
        };
      })
      .filter(Boolean) as ParsedShopOption[];

    if (mapped.length > 0) return mapped;
  }

  const baseTitle = getBaseSetTitle(String(item?.title || "")).toLowerCase();
  const groupStr = String(item?.group || "").trim().toLowerCase();
  const siblings = allItems.filter((other: any) => {
    const otherBase = getBaseSetTitle(String(other?.title || "")).toLowerCase();
    const otherGroup = String(other?.group || "").trim().toLowerCase();
    return Boolean(baseTitle && otherBase === baseTitle && otherGroup === groupStr);
  });

  if (siblings.length > 1) {
    return siblings.map((sib: any) => {
      const lbl = extractOptionLabel(sib, sib?.title, sib?.member);
      return {
        label: lbl,
        price: Number(sib?.price ?? fallbackPrice),
        stock: Math.max(0, Number(sib?.stock ?? 0)),
        image: String(sib?.image || fallbackImg || "").trim(),
      };
    });
  }

  const memberStr = String(item?.member || "").trim();
  if (memberStr.includes(",")) {
    const parts = memberStr
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length > 0) {
      return parts.map((p) => ({
        label: p,
        price: fallbackPrice,
        stock: fallbackStock,
        image: fallbackImg,
      }));
    }
  }

  const singleLabel = memberStr || String(item?.title || "Opción única").trim();
  return [
    {
      label: singleLabel,
      price: fallbackPrice,
      stock: fallbackStock,
      image: fallbackImg,
    },
  ];
}
