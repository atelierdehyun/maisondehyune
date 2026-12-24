'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { firebaseAuth, googleProvider } from '@/lib/firebaseClient';
import { getAuthHeaders, uploadReceiptImage } from '@/lib/ttalgihyuneClient';
import { RegionGate } from '@/components/ttalgihyune/RegionGate';
import {
  formatRegionMoney,
  parseRegionParam,
  REGION_CONFIG,
  type RegionCode,
} from '@/lib/ttalgihyune/regions';

type Kind = 'GO' | 'STOCK';
type PaymentMode = 'P1' | 'P2' | 'FULL';
type OrderStatus = 'Pendiente' | 'Abonado P1' | 'Comprado' | 'Para entregar';

interface ProductItem {
  code: string;
  name: string;
  price: number;
  soldOutMembers?: string[];
}

interface Campaign {
  id: string;
  region: RegionCode;
  kind: Kind;
  title: string;
  closingLabel: string;
  boxLabel: string;
  optionsCount: number;
  minPrice: number;
  p1Amount: number;
  p2Amount: number;
  images: string[];
  products: ProductItem[];
  members: string[];
  bonusEvent: string;
  productNotice: string;
  shippingSchedule: string;
  importantNotes: string[];
  sheetUrl?: string;
}

interface MasterRow {
  id: string;
  region: RegionCode;
  kind: Kind;
  goTitle: string;
  setLabel: string;
  setPhotoLabel: string;
  joinerName: string;
  phoneMasked: string;
  phoneFull: string;
  itemLabel: string;
  price: number;
  p1Paid: boolean;
  p2Paid: boolean;
  shipped: boolean;
  boxLabel: string;
  status: OrderStatus;
}

interface ReceiptItem {
  id: string;
  region: RegionCode;
  rowId: string;
  joinerName: string;
  phoneFull: string;
  goTitle: string;
  itemLabel: string;
  mode: PaymentMode;
  method: string;
  reference: string;
  amount: number;
  totalPrice: number;
  walletUsed: number;
  receiptUrl?: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

interface JoinerAccount {
  id: string;
  region: RegionCode;
  name: string;
  phoneDisplay: string;
  walletCredit: number; // dinero a favor / billetera virtual
  pinOrEmailHint: string;
}

const JOINERS_SEED: JoinerAccount[] = [
  { id: 'j-camila', region: 'EC', name: 'Camila R.', phoneDisplay: '+593 991 234 567', walletCredit: 15, pinOrEmailHint: 'camila@ejemplo.com' },
  { id: 'j-lucia', region: 'PE', name: 'Lucia M.', phoneDisplay: '+51 941 111 222', walletCredit: 0, pinOrEmailHint: 'lucia@ejemplo.com' },
  { id: 'j-valeria', region: 'WW', name: 'Valeria S.', phoneDisplay: '+52 55 8833 2211', walletCredit: 5, pinOrEmailHint: 'valeria@ejemplo.com' },
];

const CAMPAIGNS_SEED: Campaign[] = [
  {
    id: 'winter-village',
    region: 'EC',
    kind: 'GO',
    title: '[Preorder] Stray Kids RUN IT & STAY in Winter Village',
    closingLabel: 'CIERRE: 28 DIC · LOTE OFICIAL KR',
    boxLabel: 'Caja 10 KR · Kaddy',
    optionsCount: 4,
    minPrice: 18,
    p1Amount: 16,
    p2Amount: 16,
    images: [],
    products: [
      { code: '01', name: 'Long Sleeve', price: 48, soldOutMembers: ['Hyunjin_Jiniret'] },
      { code: '02', name: 'Soon-Doong-Dori Cutlery', price: 22 },
      { code: '03', name: 'SKZOO Plush Dancing Ver.', price: 32, soldOutMembers: ['Hyunjin_Jiniret'] },
      { code: '04', name: 'SKZOO Secret Clicker Keyring', price: 18 },
    ],
    members: [
      'General_Random',
      'Bangchan_Wolfchan',
      'Leeknow_Leebit',
      'Changbin_Dwaekki',
      'Hyunjin_Jiniret',
      'Han_Han quokka',
      'Felix_Bbokari',
      'Seungmin_PuppyM',
      'I.N_Foxin.y',
    ],
    bonusEvent: 'Por cada $38 USD en Winter Village recibes 1 SET (2 photocards) random bonus card de 4 tipos disponibles. Múltiples bonus se acumulan automáticamente.',
    productNotice: 'Los artículos tipo card (ej. photocards / POBs) pueden venir sin sello individual para mayor protección: se colocan en sleeves y refuerzo rígido.',
    shippingSchedule: 'Envío estimado desde Corea: Enero vía Korea Post / Kaddy (Caja 10 KR). Todos tus items del lote se consolidan juntos.',
    importantNotes: [
      'Los pedidos no pueden cancelarse ni reembolsarse una vez reclamado el slot.',
      'Defectos menores de fábrica en empaques exteriores no están cubiertos.',
    ],
    sheetUrl: 'https://docs.google.com/spreadsheets',
  },
  {
    id: 'dominate-stock',
    region: 'WW',
    kind: 'STOCK',
    title: 'DOMINATE Experience Set PCs — Seoul Pop-Up',
    closingLabel: 'EN MANO · CAJA 11 KR',
    boxLabel: 'Caja 11 KR · Korea Post',
    optionsCount: 3,
    minPrice: 14,
    p1Amount: 24,
    p2Amount: 0,
    images: [],
    products: [
      { code: '01', name: 'Experience Set PCs', price: 24 },
      { code: '02', name: 'SKZOO Keyring', price: 28 },
      { code: '03', name: 'Mini Photocard Pack', price: 14 },
    ],
    members: ['General_Random', 'Leeknow_Leebit', 'Hyunjin_Jiniret', 'Felix_Bbokari', 'I.N_Foxin.y'],
    bonusEvent: 'Stock listo para consolidar en caja internacional.',
    productNotice: 'Fotos reales disponibles por DM antes de enviar.',
    shippingSchedule: 'Despacho inmediato tras confirmar pago completo.',
    importantNotes: ['Stock limitado; se reserva al registrar comprobante.'],
    sheetUrl: 'https://docs.google.com/spreadsheets',
  },
  {
    id: 'know-pe-go',
    region: 'PE',
    kind: 'GO',
    title: 'Lee Know — KNOW (GO Perú · Soles)',
    closingLabel: 'CIERRE: 15 ENE · LOTE PERÚ',
    boxLabel: 'Lote PE · Yape/Plin/SIP',
    optionsCount: 3,
    minPrice: 37,
    p1Amount: 20,
    p2Amount: 17,
    images: [],
    products: [
      { code: '01', name: 'LO-FI VER.', price: 37 },
      { code: '02', name: 'YOU / NOTHING VER.', price: 56 },
      { code: '03', name: 'SET REGULARS', price: 107 },
    ],
    members: ['General_Random', 'Leeknow_Leebit', 'Felix_Bbokari', 'Hyunjin_Jiniret'],
    bonusEvent: 'Compra inmediata al confirmar pago completo.',
    productNotice: 'Empaque reforzado para photocards y álbumes.',
    shippingSchedule: 'Consolidación local Perú (~S/.30 estimado).',
    importantNotes: ['No backouts sin reemplazo.'],
    sheetUrl: 'https://docs.google.com/spreadsheets',
  },
];

const ROWS_SEED: MasterRow[] = [
  { id: 'r1', region: 'EC', kind: 'GO', goTitle: 'Winter Village', setLabel: 'WINTER VILLAGE — SET 1', setPhotoLabel: 'Set 1', joinerName: 'Camila R.', phoneMasked: '+593 991••••', phoneFull: '+593 991 234 567', itemLabel: '03. SKZOO Plush · Leeknow_Leebit', price: 32, p1Paid: false, p2Paid: false, shipped: false, boxLabel: 'Caja 10 KR · Kaddy', status: 'Pendiente' },
  { id: 'r2', region: 'PE', kind: 'GO', goTitle: 'Winter Village', setLabel: 'WINTER VILLAGE — SET 1', setPhotoLabel: 'Set 1', joinerName: 'Lucia M.', phoneMasked: '+51 941••••', phoneFull: '+51 941 111 222', itemLabel: '01. Long Sleeve · Hyunjin_Jiniret', price: 48, p1Paid: false, p2Paid: false, shipped: false, boxLabel: 'Caja 10 KR · Kaddy', status: 'Pendiente' },
  { id: 'r3', region: 'WW', kind: 'GO', goTitle: 'Winter Village', setLabel: 'WINTER VILLAGE — SET 1', setPhotoLabel: 'Set 1', joinerName: 'Valeria S.', phoneMasked: '+52 55 8••••', phoneFull: '+52 55 8833 2211', itemLabel: '03. SKZOO Plush · Felix_Bbokari', price: 32, p1Paid: true, p2Paid: true, shipped: true, boxLabel: 'Caja 10 KR · Kaddy', status: 'Comprado' },
  { id: 'r4', region: 'EC', kind: 'GO', goTitle: 'Winter Village', setLabel: 'WINTER VILLAGE — SET 1', setPhotoLabel: 'Set 1', joinerName: 'Sofia A.', phoneMasked: '+57 310••••', phoneFull: '+57 310 089 4412', itemLabel: '02. Cutlery Set · Bangchan_Wolfchan', price: 22, p1Paid: true, p2Paid: false, shipped: false, boxLabel: 'Caja 10 KR · Kaddy', status: 'Abonado P1' },
  { id: 'r5', region: 'WW', kind: 'STOCK', goTitle: 'DOMINATE Experience Set', setLabel: 'DOMINATE STOCK — SET 1', setPhotoLabel: 'Stock 1', joinerName: 'Camila R.', phoneMasked: '+593 991••••', phoneFull: '+593 991 234 567', itemLabel: '02. SKZOO Keyring · I.N_Foxin.y', price: 24, p1Paid: true, p2Paid: true, shipped: false, boxLabel: 'Caja 11 KR · Korea Post', status: 'Comprado' },
];

const RECEIPTS_SEED: ReceiptItem[] = [
  { id: 'rec1', region: 'EC', rowId: 'r1', joinerName: 'Camila R.', phoneFull: '+593 991 234 567', goTitle: 'Winter Village', itemLabel: '03. SKZOO Plush · Leeknow_Leebit', mode: 'P1', method: 'Wise', reference: 'WISE-8841', amount: 16, totalPrice: 32, walletUsed: 0, status: 'pending', createdAt: 'Hace 8 min' },
  { id: 'rec2', region: 'PE', rowId: 'r2', joinerName: 'Lucia M.', phoneFull: '+51 941 111 222', goTitle: 'Winter Village', itemLabel: '01. Long Sleeve · Hyunjin_Jiniret', mode: 'FULL', method: 'Banco KR', reference: 'KR-30291', amount: 48, totalPrice: 48, walletUsed: 0, status: 'pending', createdAt: 'Hace 22 min' },
];

export default function Page() {
  const [user, setUser] = useState<User | null>(null);
  const [showRegionGate, setShowRegionGate] = useState<boolean>(false);
  const [regionFilter, setRegionFilter] = useState<'ALL' | RegionCode>('ALL');

  const [mode, setMode] = useState<'client' | 'admin'>('client');
  const [catalogKind, setCatalogKind] = useState<Kind>('GO'); // Separa GOs de Stock
  const [tab, setTab] = useState<'gos' | 'master' | 'account'>('gos');

  const [joiners, setJoiners] = useState<JoinerAccount[]>(JOINERS_SEED);
  const [activeJoinerId, setActiveJoinerId] = useState<string>('j-camila');
  const [loginName, setLoginName] = useState<string>('Camila R.');
  const [loginPhone, setLoginPhone] = useState<string>('+593 991 234 567');
  const [loginMsg, setLoginMsg] = useState<string>('');

  const [campaigns, setCampaigns] = useState<Campaign[]>(CAMPAIGNS_SEED);
  const [rows, setRows] = useState<MasterRow[]>(ROWS_SEED);
  const [receipts, setReceipts] = useState<ReceiptItem[]>(RECEIPTS_SEED);

  const [selectedCampaignId, setSelectedCampaignId] = useState<string>('winter-village');
  const [carouselIdx, setCarouselIdx] = useState<number>(0);
  const [selectedProductCode, setSelectedProductCode] = useState<string>('03');
  const [selectedMember, setSelectedMember] = useState<string>('Leeknow_Leebit');
  const [qty, setQty] = useState<number>(1);

  const [masterGoFilter, setMasterGoFilter] = useState<string>('ALL');
  const [masterSearch, setMasterSearch] = useState<string>('');

  const [receiptRowId, setReceiptRowId] = useState<string>('r1');
  const [receiptMode, setReceiptMode] = useState<PaymentMode>('P1');
  const [useWalletCredit, setUseWalletCredit] = useState<boolean>(false);
  const [method, setMethod] = useState<string>('Wise');
  const [reference, setReference] = useState<string>('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string>('');

  const [showCreateForm, setShowCreateForm] = useState<boolean>(false);
  const [newKind, setNewKind] = useState<Kind>('GO');
  const [newRegion, setNewRegion] = useState<RegionCode>('EC');
  const [newTitle, setNewTitle] = useState<string>('');
  const [newBox, setNewBox] = useState<string>('Cierre: 30 Dic · Caja 11 KR');
  const [newProductsRaw, setNewProductsRaw] = useState<string>('01. SKZOO 10cm Plush:$26, 02. Trading Card Set:$15');
  const [newBonus, setNewBonus] = useState<string>('Por cada $35 USD recibes 1 photocard POB aleatoria.');
  const [banner, setBanner] = useState<string>('');

  const activeJoiner = useMemo(
    () => joiners.find((j) => j.id === activeJoinerId) ?? joiners[0],
    [joiners, activeJoinerId]
  );

  const filteredCampaigns = useMemo(() => {
    return campaigns.filter((c) => {
      const okKind = c.kind === catalogKind;
      const okRegion = regionFilter === 'ALL' ? true : c.region === regionFilter;
      return okKind && okRegion;
    });
  }, [campaigns, catalogKind, regionFilter]);

  const selectedCampaign = useMemo(() => {
    return (
      filteredCampaigns.find((c) => c.id === selectedCampaignId) ??
      filteredCampaigns[0] ??
      campaigns[0]
    );
  }, [filteredCampaigns, selectedCampaignId, campaigns]);

  const currentProduct =
    selectedCampaign?.products.find((p) => p.code === selectedProductCode) ??
    selectedCampaign?.products[0];

  const myRows = useMemo(
    () => rows.filter((r) => r.joinerName.toLowerCase() === activeJoiner.name.toLowerCase()),
    [rows, activeJoiner.name]
  );

  // Cálculo de saldo pendiente y dinero a favor del joiner
  const joinerFinance = useMemo(() => {
    let totalOrders = 0;
    let totalPaid = 0;
    for (const r of myRows) {
      totalOrders += r.price;
      const paidForRow =
        r.p1Paid && r.p2Paid
          ? r.price
          : r.p1Paid
            ? Number((r.price * 0.5).toFixed(2))
            : 0;
      totalPaid += paidForRow;
    }
    const rawDue = Math.max(0, Number((totalOrders - totalPaid).toFixed(2)));
    const credit = activeJoiner.walletCredit;
    const netDue = Math.max(0, Number((rawDue - credit).toFixed(2)));
    const creditInFavor =
      rawDue === 0 ? credit : Math.max(0, Number((credit - rawDue).toFixed(2)));
    return { totalOrders, totalPaid, rawDue, netDue, creditInFavor };
  }, [myRows, activeJoiner.walletCredit]);

  const pendingReceipts = useMemo(
    () => receipts.filter((r) => r.status === 'pending'),
    [receipts]
  );

  const visibleMasterRows = useMemo(() => {
    return rows.filter((r) => {
      const okRegion = regionFilter === 'ALL' ? true : r.region === regionFilter;
      const okGo = masterGoFilter === 'ALL' ? true : r.goTitle === masterGoFilter;
      const q = masterSearch.trim().toLowerCase();
      const okSearch =
        !q ||
        r.joinerName.toLowerCase().includes(q) ||
        r.phoneFull.toLowerCase().includes(q) ||
        r.itemLabel.toLowerCase().includes(q) ||
        r.goTitle.toLowerCase().includes(q);
      return okRegion && okGo && okSearch;
    });
  }, [rows, regionFilter, masterGoFilter, masterSearch]);

  const selectedReceiptRow = useMemo(
    () => myRows.find((r) => r.id === receiptRowId) ?? myRows[0] ?? rows[0],
    [myRows, receiptRowId, rows]
  );

  const computedReceiptAmount = useMemo(() => {
    if (!selectedReceiptRow) return 0;
    const base =
      receiptMode === 'FULL'
        ? selectedReceiptRow.price
        : Number((selectedReceiptRow.price / 2).toFixed(2));
    const discount = useWalletCredit ? Math.min(base, activeJoiner.walletCredit) : 0;
    return Math.max(0, Number((base - discount).toFixed(2)));
  }, [selectedReceiptRow, receiptMode, useWalletCredit, activeJoiner.walletCredit]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = parseRegionParam(params.get('region'));
    if (fromUrl) setRegionFilter(fromUrl);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(firebaseAuth, (u) => setUser(u));
    (async () => {
      try {
        const res = await fetch('/api/ttalgihyune/workspace?includeLegacy=1', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.campaigns) && data.campaigns.length) {
          setCampaigns((prev) => [
            ...data.campaigns.map((c: any) => ({ ...c, kind: c.kind || 'GO', region: c.region || 'EC' })),
            ...prev.filter((p) => !data.campaigns.some((d: any) => d.id === p.id)),
          ]);
        }
        if (Array.isArray(data.rows) && data.rows.length) {
          setRows((prev) => [
            ...data.rows.map((r: any) => ({ ...r, kind: r.kind || 'GO', region: r.region || 'EC' })),
            ...prev.filter((p) => !data.rows.some((d: any) => d.id === p.id)),
          ]);
        }
        if (Array.isArray(data.receipts) && data.receipts.length) {
          setReceipts((prev) => [
            ...data.receipts.map((r: any) => ({ ...r, region: r.region || 'EC' })),
            ...prev.filter((p) => !data.receipts.some((d: any) => d.id === p.id)),
          ]);
        }
      } catch {
        // Mantiene datos visibles
      }
    })();
    return () => unsub();
  }, []);

  function handleJoinerLogin(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = loginName.trim();
    const cleanPhone = loginPhone.trim();
    if (!cleanName || !cleanPhone) {
      setLoginMsg('Escribe tu nombre y celular/WhatsApp para ver tu cuenta.');
      return;
    }
    const found = joiners.find(
      (j) =>
        j.name.toLowerCase() === cleanName.toLowerCase() ||
        j.phoneDisplay.replace(/\s+/g, '') === cleanPhone.replace(/\s+/g, '')
    );
    if (found) {
      setActiveJoinerId(found.id);
      setLoginMsg(`Sesión iniciada como ${found.name}.`);
      return;
    }
    const created: JoinerAccount = {
      id: `j-${Date.now()}`,
      region: regionFilter === 'ALL' ? 'EC' : regionFilter,
      name: cleanName,
      phoneDisplay: cleanPhone,
      walletCredit: 0,
      pinOrEmailHint: user?.email || 'sin correo',
    };
    setJoiners((prev) => [created, ...prev]);
    setActiveJoinerId(created.id);
    setLoginMsg(`Perfil creado para ${cleanName} (joiner nuevo).`);
  }

  function exportMasterCsv() {
    const headers = ['Region', 'Tipo', 'GO', 'Set', 'Nombre', 'Celular', 'Pedido', 'Precio', 'P1', 'P2', 'Envio', 'Caja', 'Estado'];
    const lines = [
      headers.join(','),
      ...visibleMasterRows.map((r) =>
        [
          r.region,
          r.kind,
          `"${r.goTitle}"`,
          `"${r.setLabel}"`,
          `"${r.joinerName}"`,
          `"${r.phoneFull}"`,
          `"${r.itemLabel}"`,
          r.price,
          r.p1Paid ? 'SI' : 'NO',
          r.p2Paid ? 'SI' : 'NO',
          r.shipped ? 'SI' : 'NO',
          `"${r.boxLabel}"`,
          `"${r.status}"`,
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ttalgihyune-masterlist-${catalogKind.toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleClaimSlot() {
    if (!selectedCampaign || !currentProduct) return;
    const total = Number((currentProduct.price * qty).toFixed(2));
    const itemLabel = `${currentProduct.code}. ${currentProduct.name} · ${selectedMember}`;
    const newRow: MasterRow = {
      id: `r-${Date.now()}`,
      region: selectedCampaign.region,
      kind: selectedCampaign.kind,
      goTitle: selectedCampaign.title.replace(/^\[.*?\]\s*/, '').slice(0, 28),
      setLabel: `${selectedCampaign.title.slice(0, 16).toUpperCase()} — SET 1`,
      setPhotoLabel: 'Set 1',
      joinerName: activeJoiner.name,
      phoneMasked: activeJoiner.phoneDisplay.slice(0, 8) + '••••',
      phoneFull: activeJoiner.phoneDisplay,
      itemLabel,
      price: total,
      p1Paid: false,
      p2Paid: false,
      shipped: false,
      boxLabel: selectedCampaign.boxLabel,
      status: 'Pendiente',
    };
    setRows((prev) => [newRow, ...prev]);
    setReceiptRowId(newRow.id);
    setBanner(`Slot reclamado en ${selectedCampaign.kind}: ${itemLabel} (${formatRegionMoney(total, selectedCampaign.region)}).`);

    if (user) {
      try {
        const headers = await getAuthHeaders();
        await fetch('/api/ttalgihyune/claims', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            region: selectedCampaign.region,
            kind: selectedCampaign.kind,
            campaignId: selectedCampaign.id,
            campaignTitle: selectedCampaign.title,
            boxLabel: selectedCampaign.boxLabel,
            itemLabel,
            price: total,
            joinerName: activeJoiner.name,
            phoneFull: activeJoiner.phoneDisplay,
          }),
        });
      } catch {
        // Reflejado en UI
      }
    }
  }

  async function handleReceiptSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedReceiptRow) return;
    const base =
      receiptMode === 'FULL'
        ? selectedReceiptRow.price
        : Number((selectedReceiptRow.price / 2).toFixed(2));
    const walletUsed = useWalletCredit ? Math.min(base, activeJoiner.walletCredit) : 0;
    const amount = Math.max(0, Number((base - walletUsed).toFixed(2)));

    let receiptUrl = receiptPreview;
    if (receiptFile && user) {
      try {
        receiptUrl = await uploadReceiptImage(receiptFile, user.uid);
      } catch {
        // Conserva preview local si storage no está listo
      }
    }

    if (walletUsed > 0) {
      setJoiners((prev) =>
        prev.map((j) =>
          j.id === activeJoiner.id
            ? { ...j, walletCredit: Math.max(0, Number((j.walletCredit - walletUsed).toFixed(2))) }
            : j
        )
      );
    }

    const rec: ReceiptItem = {
      id: `rec-${Date.now()}`,
      region: selectedReceiptRow.region,
      rowId: selectedReceiptRow.id,
      joinerName: activeJoiner.name,
      phoneFull: activeJoiner.phoneDisplay,
      goTitle: selectedReceiptRow.goTitle,
      itemLabel: selectedReceiptRow.itemLabel,
      mode: receiptMode,
      method,
      reference: reference.trim() || 'SIN-REF',
      amount,
      totalPrice: selectedReceiptRow.price,
      walletUsed,
      receiptUrl,
      status: 'pending',
      createdAt: 'Ahora',
    };
    setReceipts((prev) => [rec, ...prev]);
    setReference('');
    setReceiptFile(null);
    setReceiptPreview('');
    setUseWalletCredit(false);
    setBanner(`Comprobante enviado por ${formatRegionMoney(amount, selectedReceiptRow.region)}.`);

    if (user) {
      try {
        const headers = await getAuthHeaders();
        await fetch('/api/ttalgihyune/receipts', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            region: selectedReceiptRow.region,
            rowId: selectedReceiptRow.id,
            mode: receiptMode,
            method,
            reference: rec.reference,
            walletUsed,
            receiptUrl,
          }),
        });
      } catch {
        // Reflejado en UI
      }
    }
  }

  async function handleAdminAction(payload: Record<string, unknown>) {
    if (payload.action === 'create_campaign') {
      const parsedProducts: ProductItem[] = String(newProductsRaw || '')
        .split(',')
        .map((chunk, i) => {
          const [left, right] = chunk.split(':');
          const price = Number((right || '25').replace(/[^0-9.]/g, '')) || 25;
          const rawLabel = (left || `Set ${i + 1}`).trim();
          const code = String(i + 1).padStart(2, '0');
          return { code, name: rawLabel.replace(/^\d+\.\s*/, ''), price };
        });

      const created: Campaign = {
        id: `camp-${Date.now()}`,
        region: newRegion,
        kind: newKind,
        title: newTitle.trim() || `Nuevo ${newKind}`,
        closingLabel: newBox.toUpperCase(),
        boxLabel: newBox,
        optionsCount: parsedProducts.length,
        minPrice: Math.min(...parsedProducts.map((p) => p.price)),
        p1Amount: Number(((parsedProducts[0]?.price || 25) / 2).toFixed(2)),
        p2Amount: Number(((parsedProducts[0]?.price || 25) / 2).toFixed(2)),
        images: [],
        products: parsedProducts,
        members: ['General_Random', 'Bangchan_Wolfchan', 'Leeknow_Leebit', 'Hyunjin_Jiniret', 'Felix_Bbokari'],
        bonusEvent: newBonus,
        productNotice: 'Empaque reforzado en sleeves y cartón.',
        shippingSchedule: REGION_CONFIG[newRegion].shippingLabel,
        importantNotes: ['Sin cancelaciones tras reclamar slot.'],
      };
      setCampaigns((prev) => [created, ...prev]);
      setCatalogKind(newKind);
      setSelectedCampaignId(created.id);
      setShowCreateForm(false);
      setNewTitle('');
      setBanner(`Publicado en ${newKind} (${newRegion}).`);
    }

    if (payload.action === 'review_receipt') {
      const receiptId = String(payload.receiptId);
      const decision = payload.decision as 'approved' | 'rejected';
      const rec = receipts.find((r) => r.id === receiptId);
      setReceipts((prev) => prev.map((r) => (r.id === receiptId ? { ...r, status: decision } : r)));
      if (decision === 'approved' && rec) {
        setRows((prev) =>
          prev.map((row) => {
            if (row.id !== rec.rowId) return row;
            const p1Paid = rec.mode === 'P1' || rec.mode === 'FULL' ? true : row.p1Paid;
            const p2Paid = rec.mode === 'P2' || rec.mode === 'FULL' ? true : row.p2Paid;
            return {
              ...row,
              p1Paid,
              p2Paid,
              status: p1Paid && p2Paid ? 'Comprado' : p1Paid ? 'Abonado P1' : row.status,
            };
          })
        );
      }
    }

    if (payload.action === 'toggle_row') {
      const rowId = String(payload.rowId);
      const field = payload.field as 'p1Paid' | 'p2Paid' | 'shipped';
      setRows((prev) =>
        prev.map((r) => {
          if (r.id !== rowId) return r;
          const next = { ...r, [field]: !r[field] };
          const status: OrderStatus = next.shipped
            ? 'Para entregar'
            : next.p1Paid && next.p2Paid
              ? 'Comprado'
              : next.p1Paid
                ? 'Abonado P1'
                : 'Pendiente';
          return { ...next, status };
        })
      );
    }

    if (payload.action === 'set_status') {
      const rowId = String(payload.rowId);
      const status = payload.status as OrderStatus;
      setRows((prev) => prev.map((r) => (r.id === rowId ? { ...r, status } : r)));
    }

    if (user) {
      try {
        const headers = await getAuthHeaders();
        await fetch('/api/ttalgihyune/admin', {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        });
      } catch {
        // Reflejado en UI
      }
    }
  }

  if (showRegionGate) {
    return (
      <RegionGate
        onSelectRegion={(reg) => {
          setRegionFilter(reg);
          setShowRegionGate(false);
          setMode('client');
        }}
        onOpenAdmin={() => {
          setShowRegionGate(false);
          setMode('admin');
        }}
        pendingReceiptsCount={pendingReceipts.length}
      />
    );
  }

  const displayRegion: RegionCode = regionFilter === 'ALL' ? activeJoiner.region : regionFilter;

  return (
    <div className="min-h-screen bg-[#f8f8fa] text-[#111827]">
      <div className="mx-auto max-w-5xl space-y-4 px-4 py-5">
        {/* CABECERA ESTILO MAQUETA */}
        <header className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight">hyuneatelier ♡</h1>
                <a
                  href="https://x.com/ttalgihyunjin"
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-medium text-indigo-600 hover:underline"
                >
                  X @ttalgihyunjin
                </a>
                <button
                  type="button"
                  onClick={() => setShowRegionGate(true)}
                  className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700"
                >
                  Región: {regionFilter === 'ALL' ? 'EC · PE · WW' : regionFilter}
                </button>
              </div>
              <p className="text-xs text-slate-500">
                @ttalgihyunjin · Korea Post & Kaddy · GOs y Stock separados
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setMode('client')}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
                  mode === 'client' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                Vista Cliente
              </button>
              <button
                type="button"
                onClick={() => setMode('admin')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
                  mode === 'admin' ? 'bg-slate-900 text-white' : 'bg-amber-50 text-amber-950'
                }`}
              >
                Panel Admin
                <span className="rounded-full bg-amber-200 px-1.5 py-0.5 text-[11px] font-bold">
                  {pendingReceipts.length}
                </span>
              </button>
              {user ? (
                <button
                  type="button"
                  onClick={() => signOut(firebaseAuth)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                >
                  Salir
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => signInWithPopup(firebaseAuth, googleProvider)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium"
                >
                  Google
                </button>
              )}
            </div>
          </div>

          {/* INICIO DE SESIÓN / ACCESO RÁPIDO DEL JOINER + SALDOS */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <form onSubmit={handleJoinerLogin} className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[11px] font-semibold uppercase text-slate-400">
                Acceso rápido:
              </span>
              {joiners.slice(0, 3).map((j) => (
                <button
                  key={j.id}
                  type="button"
                  onClick={() => {
                    setActiveJoinerId(j.id);
                    setLoginName(j.name);
                    setLoginPhone(j.phoneDisplay);
                  }}
                  className={`rounded-md px-2 py-0.5 font-medium ${
                    j.id === activeJoiner.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {j.name}
                </button>
              ))}
              <input
                value={loginName}
                onChange={(e) => setLoginName(e.target.value)}
                placeholder="Tu nombre"
                className="w-28 rounded-lg border border-slate-200 px-2.5 py-1 text-xs"
              />
              <input
                value={loginPhone}
                onChange={(e) => setLoginPhone(e.target.value)}
                placeholder="+593 / +51 / WhatsApp"
                className="w-36 rounded-lg border border-slate-200 px-2.5 py-1 text-xs"
              />
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-3 py-1 font-semibold text-white"
              >
                Entrar
              </button>
            </form>

            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded-full border border-sky-200 bg-sky-50 px-3 py-1 font-semibold text-sky-900">
                Billetera Virtual: {formatRegionMoney(joinerFinance.creditInFavor, displayRegion)}
              </span>
              <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 font-semibold text-amber-900">
                Saldo pendiente: {formatRegionMoney(joinerFinance.netDue, displayRegion)}
              </span>
            </div>
          </div>

          {loginMsg && <p className="text-[11px] text-emerald-700">{loginMsg}</p>}

          {/* PESTAÑAS PRINCIPALES */}
          {mode === 'client' && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
              <div className="flex items-center gap-5 text-sm font-medium">
                <button
                  type="button"
                  onClick={() => setTab('gos')}
                  className={`pb-1 ${tab === 'gos' ? 'border-b-2 border-slate-900 font-semibold' : 'text-slate-500'}`}
                >
                  GOs & Stock
                </button>
                <button
                  type="button"
                  onClick={() => setTab('master')}
                  className={`pb-1 ${tab === 'master' ? 'border-b-2 border-slate-900 font-semibold' : 'text-slate-500'}`}
                >
                  Master List (Excel)
                </button>
                <button
                  type="button"
                  onClick={() => setTab('account')}
                  className={`inline-flex items-center gap-1.5 pb-1 ${tab === 'account' ? 'border-b-2 border-slate-900 font-semibold' : 'text-slate-500'}`}
                >
                  Mi Cuenta & Pagos
                  <span className="rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                    {myRows.length}
                  </span>
                </button>
              </div>

              {/* SEPARADOR EXPLÍCITO: GOs vs STOCK */}
              <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs">
                {(['GO', 'STOCK'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      setCatalogKind(k);
                      setCarouselIdx(0);
                    }}
                    className={`rounded-lg px-3 py-1 font-semibold ${
                      catalogKind === k ? 'bg-slate-900 text-white' : 'text-slate-600'
                    }`}
                  >
                    {k === 'GO' ? 'GOs Abiertos' : 'Stock En Mano'}
                  </button>
                ))}
              </div>
            </div>
          )}
        </header>

        {banner && (
          <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs font-medium text-sky-900">
            {banner}
          </div>
        )}

        {/* VISTA CLIENTE: GOs & STOCK SEPARADOS */}
        {mode === 'client' && tab === 'gos' && selectedCampaign && currentProduct && (
          <section className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              {filteredCampaigns.map((c) => {
                const active = c.id === selectedCampaign.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedCampaignId(c.id);
                      setSelectedProductCode(c.products[0]?.code || '01');
                      setCarouselIdx(0);
                    }}
                    className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
                      active ? 'border-slate-900 bg-white ring-1 ring-slate-900' : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-[10px] font-bold uppercase text-rose-600">
                        <span>{c.closingLabel}</span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">{c.region}</span>
                      </div>
                      <div className="text-sm font-bold text-slate-900">{c.title}</div>
                      <div className="text-xs text-slate-500">
                        {c.optionsCount} opciones · Desde {formatRegionMoney(c.minPrice, c.region)}
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        active ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {active ? 'Viendo' : 'Abrir →'}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="grid gap-5 rounded-2xl border border-slate-200 bg-white p-5 md:grid-cols-12">
              <div className="space-y-3 md:col-span-5">
                <div className="flex aspect-square items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center text-sm font-medium text-slate-500">
                  {selectedCampaign.images[carouselIdx] ? (
                    <img
                      src={selectedCampaign.images[carouselIdx]}
                      alt={selectedCampaign.title}
                      className="h-full w-full rounded-xl object-cover"
                    />
                  ) : (
                    <span>{selectedCampaign.title}</span>
                  )}
                </div>
                <div className="flex justify-center gap-1.5">
                  {[0, 1, 2].map((i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setCarouselIdx(i)}
                      className={`h-2 rounded-full transition-all ${
                        carouselIdx === i ? 'w-6 bg-slate-900' : 'w-2 bg-slate-300'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="space-y-4 md:col-span-7">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                  <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-rose-700">
                    {selectedCampaign.closingLabel}
                  </span>
                  <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-sky-800">
                    {selectedCampaign.boxLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMasterGoFilter(selectedCampaign.title.replace(/^\[.*?\]\s*/, '').slice(0, 28));
                      setTab('master');
                    }}
                    className="rounded-full border border-slate-200 px-2.5 py-0.5 text-slate-700 hover:bg-slate-50"
                  >
                    Ver Master List (Excel) de este {selectedCampaign.kind}
                  </button>
                </div>

                <div>
                  <h2 className="text-xl font-bold">{selectedCampaign.title}</h2>
                  <div className="mt-1 flex items-baseline gap-3">
                    <span className="text-2xl font-extrabold">
                      {formatRegionMoney(currentProduct.price, selectedCampaign.region)}
                    </span>
                    <span className="text-xs text-slate-500">
                      1er Pago (P1): {formatRegionMoney(selectedCampaign.p1Amount, selectedCampaign.region)} · 2do Pago (P2): {formatRegionMoney(selectedCampaign.p2Amount, selectedCampaign.region)}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase text-slate-400">Products / Ítems</div>
                  {selectedCampaign.products.map((p) => {
                    const active = p.code === currentProduct.code;
                    return (
                      <button
                        key={p.code}
                        type="button"
                        onClick={() => setSelectedProductCode(p.code)}
                        className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm ${
                          active
                            ? 'border-slate-900 bg-slate-900 font-semibold text-white'
                            : 'border-slate-200 bg-white text-slate-800'
                        }`}
                      >
                        <span>{p.code}. {p.name}</span>
                        <span>{formatRegionMoney(p.price, selectedCampaign.region)}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold uppercase text-slate-400">Member / SKZOO</span>
                    <span className="text-slate-400">Tachado = Agotado en este ítem</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {selectedCampaign.members.map((m) => {
                      const soldOut = currentProduct.soldOutMembers?.includes(m);
                      const active = m === selectedMember && !soldOut;
                      return (
                        <button
                          key={m}
                          type="button"
                          disabled={soldOut}
                          onClick={() => setSelectedMember(m)}
                          className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                            soldOut
                              ? 'cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300 line-through'
                              : active
                                ? 'border-slate-900 bg-slate-900 text-white'
                                : 'border-slate-200 bg-white text-slate-800'
                          }`}
                        >
                          {m}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-1">
                  <div className="flex items-center rounded-xl border border-slate-200">
                    <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} className="px-3 py-2 font-bold">-</button>
                    <span className="px-3 text-sm font-semibold">{qty}</span>
                    <button type="button" onClick={() => setQty((q) => q + 1)} className="px-3 py-2 font-bold">+</button>
                  </div>
                  <button
                    type="button"
                    onClick={handleClaimSlot}
                    className="flex-1 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white"
                  >
                    Reclamar Slot / Agregar al Pedido · {formatRegionMoney(currentProduct.price * qty, selectedCampaign.region)}
                  </button>
                </div>

                <div className="space-y-2.5 border-t border-slate-100 pt-4 text-xs text-slate-600">
                  <div className="rounded-xl bg-amber-50/70 p-3">
                    <div className="font-bold text-amber-950">Bonus Event</div>
                    <p className="mt-0.5">{selectedCampaign.bonusEvent}</p>
                  </div>
                  <div>
                    <div className="font-bold text-slate-900">Product Notice</div>
                    <p>{selectedCampaign.productNotice}</p>
                  </div>
                  <div>
                    <div className="font-bold text-slate-900">Shipping Schedule</div>
                    <p>{selectedCampaign.shippingSchedule}</p>
                  </div>
                  <div>
                    <div className="font-bold text-slate-900">Important Notes</div>
                    <ul className="list-disc pl-4">
                      {selectedCampaign.importantNotes.map((n, i) => (
                        <li key={i}>{n}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* VISTA CLIENTE: MASTER LIST (EXCEL / GOOGLE SHEETS) */}
        {mode === 'client' && tab === 'master' && (
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                    Sincronizado con Google Sheets · Solo ver
                  </span>
                  {selectedCampaign?.sheetUrl && (
                    <a
                      href={selectedCampaign.sheetUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      Abrir Excel externo →
                    </a>
                  )}
                </div>
                <h2 className="mt-1 text-lg font-bold">Master List Pública por Sets — hyuneatelier ♡</h2>
                <p className="text-xs text-slate-500">
                  Celulares enmascarados por privacidad (números completos solo visibles en Admin).
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <select
                  value={masterGoFilter}
                  onChange={(e) => setMasterGoFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                >
                  <option value="ALL">Todos los GOs / Stock</option>
                  {Array.from(new Set(rows.map((r) => r.goTitle))).map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
                <input
                  value={masterSearch}
                  onChange={(e) => setMasterSearch(e.target.value)}
                  placeholder="Buscar tu nombre..."
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                />
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-purple-200">
              <table className="w-full min-w-[820px] text-left text-xs">
                <thead>
                  <tr className="border-b bg-purple-50 text-purple-950">
                    <th className="p-2.5">FOTO SET</th>
                    <th className="p-2.5">NOMBRE</th>
                    <th className="p-2.5">CELULAR</th>
                    <th className="p-2.5">PEDIDO</th>
                    <th className="p-2.5">PRECIO</th>
                    <th className="p-2.5">P1</th>
                    <th className="p-2.5">P2</th>
                    <th className="p-2.5">ENVÍO</th>
                    <th className="p-2.5">CAJA</th>
                    <th className="p-2.5">ESTADO</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleMasterRows.map((r) => (
                    <tr key={r.id} className="border-b last:border-b-0">
                      <td className="p-2.5">
                        <span className="rounded-md bg-purple-100 px-2 py-1 font-semibold text-purple-900">
                          {r.setPhotoLabel}
                        </span>
                      </td>
                      <td className="p-2.5 font-semibold">{r.joinerName}</td>
                      <td className="p-2.5 text-slate-500">{r.phoneMasked}</td>
                      <td className="p-2.5">{r.itemLabel}</td>
                      <td className="p-2.5 font-semibold">{formatRegionMoney(r.price, r.region)}</td>
                      <td className="p-2.5">{r.p1Paid ? '✓' : '—'}</td>
                      <td className="p-2.5">{r.p2Paid ? '✓' : '—'}</td>
                      <td className="p-2.5">{r.shipped ? '✓' : '—'}</td>
                      <td className="p-2.5 text-slate-600">{r.boxLabel}</td>
                      <td className="p-2.5">
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700">
                          {r.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* VISTA CLIENTE: MI CUENTA & PAGOS (ESTADO DE CUENTA + BILLETERA + COMPROBANTE) */}
        {mode === 'client' && tab === 'account' && (
          <section className="grid gap-5 md:grid-cols-12">
            <div className="space-y-4 md:col-span-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold">Mis Slots Reclamados & Cajas KR</h2>
                    <p className="text-xs text-slate-500">
                      Cuenta activa: <strong>{activeJoiner.name}</strong> ({activeJoiner.phoneDisplay})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('master')}
                    className="text-xs font-semibold text-indigo-600 hover:underline"
                  >
                    Ver en Excel →
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center text-xs">
                  <div>
                    <div className="text-slate-400">Total pedidos</div>
                    <div className="font-bold">{formatRegionMoney(joinerFinance.totalOrders, displayRegion)}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Saldo pendiente</div>
                    <div className="font-bold text-amber-800">{formatRegionMoney(joinerFinance.netDue, displayRegion)}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Dinero a favor</div>
                    <div className="font-bold text-sky-800">{formatRegionMoney(joinerFinance.creditInFavor, displayRegion)}</div>
                  </div>
                </div>

                <div className="mt-4 space-y-2.5">
                  {myRows.map((r) => {
                    const due =
                      r.p1Paid && r.p2Paid
                        ? 0
                        : r.p1Paid
                          ? Number((r.price * 0.5).toFixed(2))
                          : r.price;
                    return (
                      <div key={r.id} className="rounded-xl border border-slate-200 p-3.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-900">
                            {r.status}
                          </span>
                          <span className="font-bold text-slate-900">
                            SALDO PENDIENTE: {formatRegionMoney(due, r.region)}
                          </span>
                        </div>
                        <div className="mt-1.5 font-bold text-slate-900">{r.itemLabel}</div>
                        <div className="mt-0.5 text-slate-500">
                          Total: {formatRegionMoney(r.price, r.region)} · P1: {r.p1Paid ? 'Pagado ✓' : 'Pendiente'} · P2: {r.p2Paid ? 'Pagado ✓' : 'Pendiente'} · {r.boxLabel}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="text-xs font-bold uppercase text-slate-400">Comprobantes enviados</h3>
                <div className="mt-3 space-y-2">
                  {receipts
                    .filter((rec) => rec.joinerName.toLowerCase() === activeJoiner.name.toLowerCase())
                    .map((rec) => (
                      <div key={rec.id} className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                        <div>
                          <div className="font-bold">
                            {rec.mode} · {formatRegionMoney(rec.amount, rec.region)} via {rec.method}
                          </div>
                          <div className="text-slate-500">
                            [{rec.goTitle}] {rec.itemLabel} · Ref: {rec.reference}
                          </div>
                        </div>
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-semibold text-amber-900">
                          {rec.status}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            </div>

            <form
              onSubmit={handleReceiptSubmit}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 md:col-span-6"
            >
              <div className="text-[11px] font-bold uppercase text-indigo-600">
                Wise · Banco KR · Yape · Plin · SIP
              </div>
              <h2 className="text-base font-bold">Subir Comprobante</h2>

              <div>
                <label className="text-xs font-semibold">1. Pedido / Slot a pagar</label>
                <select
                  value={selectedReceiptRow?.id || ''}
                  onChange={(e) => setReceiptRowId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  {myRows.map((r) => (
                    <option key={r.id} value={r.id}>
                      [{r.goTitle}] {r.itemLabel} ({formatRegionMoney(r.price, r.region)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold">2. Modalidad de pago</label>
                {(
                  [
                    ['P1', '1er Pago (P1 - Abono)', '50% inicial'],
                    ['P2', '2do Pago (P2 - Saldo)', '50% restante'],
                    ['FULL', 'Pago Completo (100%)', 'Liquida P1 + P2'],
                  ] as const
                ).map(([m, title, sub]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setReceiptMode(m)}
                    className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs ${
                      receiptMode === m ? 'border-amber-400 bg-amber-50 font-semibold' : 'border-slate-200'
                    }`}
                  >
                    <div>
                      <div>{title}</div>
                      <div className="text-[11px] text-slate-500">{sub}</div>
                    </div>
                    <span className="rounded bg-white px-2 py-0.5 text-[11px] font-bold">{m}</span>
                  </button>
                ))}
              </div>

              <label className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs">
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={useWalletCredit}
                    onChange={(e) => setUseWalletCredit(e.target.checked)}
                  />
                  Aplicar Billetera Virtual ({formatRegionMoney(activeJoiner.walletCredit, displayRegion)})
                </span>
                <span className="font-semibold text-sky-700">
                  -{formatRegionMoney(useWalletCredit ? activeJoiner.walletCredit : 0, displayRegion)}
                </span>
              </label>

              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs">
                <span className="text-slate-500">Monto a transferir:</span>
                <span className="text-base font-extrabold text-slate-900">
                  {formatRegionMoney(computedReceiptAmount, displayRegion)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                  placeholder="Método (Wise, Yape, Plin, SIP)"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="Ej. WISE-9042"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  setReceiptFile(file);
                  if (file) setReceiptPreview(URL.createObjectURL(file));
                }}
                className="w-full text-xs"
              />

              <button
                type="submit"
                className="w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white"
              >
                Enviar Comprobante
              </button>
            </form>
          </section>
        )}

        {/* PANEL ADMIN */}
        {mode === 'admin' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5">
              <div>
                <h2 className="text-lg font-bold">Panel Admin · Sheet + Web</h2>
                <p className="text-xs text-slate-500">
                  Publica GOs o Stock separados, aprueba comprobantes y edita cada Set en vivo.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateForm((v) => !v)}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
                >
                  + Crear Nuevo GO / Stock
                </button>
                <button
                  type="button"
                  onClick={exportMasterCsv}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
                >
                  ↓ Exportar CSV
                </button>
              </div>
            </div>

            {showCreateForm && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAdminAction({ action: 'create_campaign' });
                }}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5"
              >
                <div className="grid gap-3 sm:grid-cols-3">
                  <input
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Título del GO o Stock"
                    className="rounded-xl border px-3 py-2 text-xs sm:col-span-2"
                  />
                  <div className="flex gap-2">
                    <select value={newKind} onChange={(e) => setNewKind(e.target.value as Kind)} className="flex-1 rounded-xl border px-2 py-2 text-xs">
                      <option value="GO">GO</option>
                      <option value="STOCK">STOCK</option>
                    </select>
                    <select value={newRegion} onChange={(e) => setNewRegion(e.target.value as RegionCode)} className="rounded-xl border px-2 py-2 text-xs">
                      <option value="EC">EC</option>
                      <option value="PE">PE</option>
                      <option value="WW">WW</option>
                    </select>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    value={newBox}
                    onChange={(e) => setNewBox(e.target.value)}
                    placeholder="Cierre & Caja KR"
                    className="rounded-xl border px-3 py-2 text-xs"
                  />
                  <input
                    value={newBonus}
                    onChange={(e) => setNewBonus(e.target.value)}
                    placeholder="Bonus Event"
                    className="rounded-xl border px-3 py-2 text-xs"
                  />
                </div>
                <input
                  value={newProductsRaw}
                  onChange={(e) => setNewProductsRaw(e.target.value)}
                  placeholder="01. SKZOO Plush:$26, 02. PC Set:$15"
                  className="w-full rounded-xl border px-3 py-2 text-xs"
                />
                <button type="submit" className="rounded-xl bg-slate-900 px-5 py-2 text-xs font-semibold text-white">
                  Publicar ahora
                </button>
              </form>
            )}

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-bold">Bandeja de Comprobantes por Aprobar</h3>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                  {pendingReceipts.length} pendientes
                </span>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {pendingReceipts.map((rec) => (
                  <div key={rec.id} className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/40 p-4 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="rounded bg-amber-200/70 px-2 py-0.5 font-bold text-amber-950">
                        {rec.mode} · {rec.region}
                      </span>
                      <span className="text-slate-400">{rec.createdAt}</span>
                    </div>
                    <div className="font-bold text-slate-900">
                      {rec.joinerName} · {rec.phoneFull}
                    </div>
                    <div className="text-slate-600">
                      [{rec.goTitle}] {rec.itemLabel}
                    </div>
                    <div className="font-semibold">
                      {rec.method} · {rec.reference} · Pagó {formatRegionMoney(rec.amount, rec.region)} de {formatRegionMoney(rec.totalPrice, rec.region)}
                    </div>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleAdminAction({ action: 'review_receipt', receiptId: rec.id, decision: 'approved' })}
                        className="flex-1 rounded-lg bg-emerald-600 py-1.5 font-semibold text-white"
                      >
                        ✓ Aprobar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAdminAction({ action: 'review_receipt', receiptId: rec.id, decision: 'rejected' })}
                        className="flex-1 rounded-lg border border-rose-300 bg-white py-1.5 font-semibold text-rose-700"
                      >
                        ✕ Rechazar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="mb-3 font-bold">Master List Editable por Set</h3>
              <table className="w-full min-w-[820px] text-left text-xs">
                <thead>
                  <tr className="border-b bg-slate-50">
                    <th className="p-2">Tipo</th>
                    <th className="p-2">Nombre</th>
                    <th className="p-2">Celular</th>
                    <th className="p-2">Pedido</th>
                    <th className="p-2">Precio</th>
                    <th className="p-2">P1</th>
                    <th className="p-2">P2</th>
                    <th className="p-2">Envío</th>
                    <th className="p-2">Caja</th>
                    <th className="p-2">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleMasterRows.map((r) => (
                    <tr key={r.id} className="border-b last:border-b-0">
                      <td className="p-2 font-semibold">{r.kind}</td>
                      <td className="p-2 font-semibold">{r.joinerName}</td>
                      <td className="p-2">{r.phoneFull}</td>
                      <td className="p-2">{r.itemLabel}</td>
                      <td className="p-2 font-semibold">{formatRegionMoney(r.price, r.region)}</td>
                      <td className="p-2">
                        <input type="checkbox" checked={r.p1Paid} onChange={() => handleAdminAction({ action: 'toggle_row', rowId: r.id, field: 'p1Paid' })} />
                      </td>
                      <td className="p-2">
                        <input type="checkbox" checked={r.p2Paid} onChange={() => handleAdminAction({ action: 'toggle_row', rowId: r.id, field: 'p2Paid' })} />
                      </td>
                      <td className="p-2">
                        <input type="checkbox" checked={r.shipped} onChange={() => handleAdminAction({ action: 'toggle_row', rowId: r.id, field: 'shipped' })} />
                      </td>
                      <td className="p-2">{r.boxLabel}</td>
                      <td className="p-2">
                        <select
                          value={r.status}
                          onChange={(e) => handleAdminAction({ action: 'set_status', rowId: r.id, status: e.target.value })}
                          className="rounded border border-slate-200 px-2 py-1 text-xs"
                        >
                          <option value="Pendiente">Pendiente</option>
                          <option value="Abonado P1">Abonado P1</option>
                          <option value="Comprado">Comprado</option>
                          <option value="Para entregar">Para entregar</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
