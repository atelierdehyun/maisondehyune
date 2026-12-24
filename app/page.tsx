'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { firebaseAuth, googleProvider } from '@/lib/firebaseClient';
import { getAuthHeaders, uploadReceiptImage } from '@/lib/ttalgihyuneClient';

type RegionCode = 'EC' | 'PE' | 'WW';
type LangCode = 'es' | 'en';
type Kind = 'GO' | 'STOCK';
type PaymentMode = 'FULL' | 'P1' | 'P2' | 'P3' | 'PARTIAL';

interface VariantChoice {
name: string;
delta: number;
soldOut?: boolean;
}

interface GallerySlide {
label: string;
bg: string;
fg: string;
accent: string;
imageUrl?: string;
}

interface ProductItem {
id: string;
region: RegionCode;
kind: Kind;
group: string;
era: string;
goSlug: string;
title: string;
badge: string;
boxLabel: string;
releaseDate: string;
estShipping: string;
basePrice: number;
p1Ratio: number;
gallery: GallerySlide[];
option1Label: string;
option1Choices: VariantChoice[];
option2Label: string;
option2Choices: VariantChoice[];
pobDetails: string[];
deadlines: string[];
purchaseNotes: string[];
}

interface MasterRow {
id: string;
region: RegionCode;
kind: Kind;
goSlug: string;
goName: string;
joinerId: string;
joinerName: string;
phone: string;
item: string;
qty: number;
price: number;
paidAmount: number;
p1: boolean;
p2: boolean;
p3: boolean;
shipped: boolean;
box: string;
status: string;
}

interface ReceiptItem {
id: string;
region: RegionCode;
rowId: string;
joinerId: string;
joinerName: string;
phone: string;
goName: string;
item: string;
mode: PaymentMode;
method: string;
ref: string;
amount: number;
total: number;
imageUrl?: string;
proofAccent?: string;
status: 'pending' | 'approved' | 'rejected';
when: string;
}

interface ProofItem {
id: string;
type: 'ITEM_QC' | 'SHIPPING';
title: string;
date: string;
carrier: string;
tracking: string;
note: string;
imageUrl?: string;
}

interface JoinerProfile {
id: string;
region: RegionCode;
name: string;
phone: string;
walletCredit: number;
address: {
recipient: string;
country: string;
city: string;
postal: string;
line1: string;
notes: string;
};
proofs: ProofItem[];
}

interface CartItem {
id: string;
region: RegionCode;
kind: Kind;
goSlug: string;
goName: string;
boxLabel: string;
title: string;
variantLabel: string;
unitPrice: number;
qty: number;
}

const REGIONS: Record<
RegionCode,
{
code: RegionCode;
name: string;
defaultLang: LangCode;
currency: 'USD' | 'PEN';
announcement: string;
payments: string;
shipping: string;
}

= {
EC: {
code: 'EC',
name: 'Ecuador',
defaultLang: 'es',
currency: 'USD',
announcement: 'Korean Merch & Fashion Proxy · Consolidación Ecuador (Caja KR · Kaddy / Korea Post)',
payments: 'Wise · Transferencia KR',
shipping: 'Caja KR · Kaddy / Korea Post',
},
PE: {
code: 'PE',
name: 'Perú',
defaultLang: 'es',
currency: 'PEN',
announcement: 'Korean Merch Proxy Perú · Pagos con Yape / Plin / SIP · Consolidación local PE',
payments: 'Yape · Plin · SIP',
shipping: 'Lote PE · Despacho local',
},
WW: {
code: 'WW',
name: 'Worldwide (WW)',
defaultLang: 'en',
announcement: 'Worldwide K-Merch Proxy · Korea Post · Kaddy · Kfriday · tenso · Direct International Shipping',
payments: 'Wise · KR Bank Transfer',
shipping: 'Korea Post · Kaddy · Kfriday · tenso',
},
};

const I18N: Record<LangCode, Record<string, string>> = {
es: {
home: 'Home',
gos: 'GOs',
stock: 'Stock',
master: 'Master',
account: 'Cuenta',
signIn: 'Entrar',
favor: 'A favor',
owe: 'Debe',
openGos: 'GOs Abiertos',
inStock: 'Stock En Mano',
viewAllGos: 'Ver GOs',
viewAllStock: 'Ver Stock',
buySlot: 'Comprar / Reclamar Slot →',
heroSub: 'Pide como en Shopify, confirma tu slot y revisa tus foto proofs privados y Master List por región.',
proxyBadge: 'TU PROXY COREANO DIRECTO',
addToCart: 'Add to cart',
buyNow: 'Confirmar y reclamar slot directo →',
quantity: 'Cantidad',
youMayLike: 'También te puede gustar',
masterTitle: 'Master List Pública',
masterSub: 'Nombres y teléfonos enmascarados por privacidad (~500 joiners). Inicia sesión para resaltar tu fila.',
allFilter: 'Todos',
allLots: 'Todos los GOs / Lotes',
searchPlaceholder: 'Filtrar ítem o GO...',
loginTitle: 'Inicia sesión como Joiner',
loginSub: 'Consulta tus pedidos confirmados, cuánto debes pagar, tu dinero a favor, tu dirección privada y tus foto proofs.',
loginBtn: 'Entrar a Mi Cuenta →',
accountTitle: 'Mi Cuenta Privada',
logout: 'Cerrar sesión',
totalOrders: 'Total pedidos',
totalPaid: 'Total abonado',
pendingBal: 'Saldo pendiente',
walletCredit: 'Dinero a favor',
myOrders: 'Mis Pedidos Confirmados',
myProofs: 'Foto Proofs de mis Ítems & Envíos',
myAddress: 'Mi Dirección de Envío / Casillero',
saveAddress: 'Guardar dirección privada',
payTitle: 'Registrar Pago / Comprobante',
sendReceipt: 'Enviar Comprobante',
},
en: {
home: 'Home',
gos: 'GOs',
stock: 'In Stock',
master: 'Master',
account: 'Account',
signIn: 'Sign In',
favor: 'Credit',
owe: 'Due',
openGos: 'Open GOs',
inStock: 'Ready In Stock',
viewAllGos: 'Browse GOs',
viewAllStock: 'Browse Stock',
buySlot: 'Claim Slot / Shop Now →',
heroSub: 'Shop like Shopify, confirm your slot, and access private item/shipping photo proofs & regional Master Lists.',
proxyBadge: 'YOUR DIRECT KOREAN PROXY',
addToCart: 'Add to cart',
buyNow: 'Confirm & claim slot directly →',
quantity: 'Quantity',
youMayLike: 'You may also like',
masterTitle: 'Public Master List',
masterSub: 'Names & phones are masked for privacy (~500 joiners). Sign in to highlight your rows.',
allFilter: 'All',
allLots: 'All GOs / Batches',
searchPlaceholder: 'Filter item or GO...',
loginTitle: 'Joiner Sign In',
loginSub: 'Check your confirmed orders, pending balance, wallet credit, private shipping address, and item/shipping proofs.',
loginBtn: 'Sign In to My Account →',
accountTitle: 'My Private Account',
logout: 'Sign out',
totalOrders: 'Total orders',
totalPaid: 'Total paid',
pendingBal: 'Balance due',
walletCredit: 'Wallet Credit',
myOrders: 'My Confirmed Orders',
myProofs: 'My Item & Shipping Photo Proofs',
myAddress: 'My Private Shipping / Forwarder Address',
saveAddress: 'Save private address',
payTitle: 'Submit Payment / Receipt Proof',
sendReceipt: 'Submit Receipt',
},
};

const SEED_JOINERS: JoinerProfile[] = [
{
id: 'j-camila',
region: 'EC',
name: 'Camila R.',
phone: '+593 991 234 567',
walletCredit: 15,
address: {
recipient: 'Camila Rodríguez',
country: 'Ecuador',
city: 'Quito',
postal: '170515',
line1: 'Av. República del Salvador N34-183, Depto 4B',
notes: 'Portería 24h · Avisar por WhatsApp',
},
proofs: [
{
id: 'pr-1',
type: 'ITEM_QC',
title: 'Inspection Proof · LEE KNOW [KNOW] You/Nothing ver. + WM POB',
date: 'Hoy · 14:20',
carrier: 'Kaddy KR · Caja 10',
tracking: 'En bodega KR',
note: 'Álbum sellado + POB en sleeve y toploader rígido.',
},
],
},
{
id: 'j-lucia',
region: 'PE',
name: 'Lucia M.',
phone: '+51 941 111 222',
walletCredit: 0,
address: {
recipient: 'Lucía Mendoza',
country: 'Perú',
city: 'Lima · Miraflores',
postal: '15074',
line1: 'Calle Schell 343, Int. 502',
notes: 'Entrega tardes después de 5pm',
},
proofs: [
{
id: 'pr-2',
type: 'SHIPPING',
title: 'Dispatch & Tracking · ENHYPEN Anniversary Set',
date: 'Ayer · 18:05',
carrier: 'Olva Courier PE',
tracking: 'PE-8841209',
note: 'Empaque burbuja + guía adjunta.',
},
],
},
{
id: 'j-valeria',
region: 'WW',
name: 'Valeria S.',
phone: '+52 55 8833 2211',
walletCredit: 5,
address: {
recipient: 'Valeria Sánchez',
country: 'México',
city: 'CDMX',
postal: '06700',
line1: 'Colima 220, Col. Roma Norte',
notes: 'Forwarder Kaddy / envío directo',
},
proofs: [],
},
];

const SEED_PRODUCTS: ProductItem[] = [
{
id: 'p-ec-know',
region: 'EC',
kind: 'GO',
group: 'Stray Kids',
era: 'Lee Know [KNOW]',
goSlug: 'ec-skz-know',
title: '[PRE-ORDER] LEE KNOW – Special Solo Album [KNOW]',
badge: 'PRE-ORDER · CAJA 10 KR',
boxLabel: 'Caja 10 KR · Kaddy',
releaseDate: '19 January 2027',
estShipping: 'February 2027',
basePrice: 23,
p1Ratio: 0.5,
gallery: [
{ label: 'YOU / NOTHING VER.', bg: '#18181b', fg: '#ffffff', accent: '#ef4444' },
{ label: 'PLAYBACK & LO-FI', bg: '#f4f4f5', fg: '#111111', accent: '#10b981' },
{ label: 'STORE POB CARDS', bg: '#dbeafe', fg: '#111111', accent: '#1d4ed8' },
],
option1Label: 'Album Version',
option1Choices: [
{ name: 'You/Nothing ver.', delta: 0 },
{ name: 'PLAYBACK VER.', delta: 4 },
{ name: 'LO-FI VER.', delta: -2 },
{ name: 'LOVE FIGHT VER.', delta: 4 },
],
option2Label: 'Store POB / Member',
option2Choices: [
{ name: 'NO POB', delta: 0 },
{ name: 'WM', delta: 3 },
{ name: 'MP', delta: 3 },
{ name: 'KKT', delta: 3 },
{ name: 'SW', delta: 3 },
{ name: 'MK', delta: 3 },
{ name: 'FANS SHOP', delta: 3 },
{ name: 'AM', delta: 3 },
{ name: 'DMM', delta: 3 },
{ name: 'KMS', delta: 3 },
{ name: 'SR', delta: 3 },
{ name: 'MS', delta: 3 },
],
pobDetails: [
'All albums include their original inclusions.',
'One store-exclusive POB photocard is included per album when a POB option is selected.',
'MS (A VER.) and DMM POBs are only available with YOU / NOTHING VER.',
'PLAYBACK VER. and LOVE FIGHT VER. are only available without store-exclusive POBs.',
],
deadlines: [
'WM: 6 January 2027',
'MP / KKT / NO POB: 12 January 2027',
'FANS / SW / MK / DMM / AM / SR / MS: 16 January 2027',
],
purchaseNotes: [
'Final Sale. All albums are brand new, unopened and sealed.',
'Consolidación internacional vía Kaddy / Korea Post se calcula en 2do Pago (P2).',
],
},
{
id: 'p-ec-this-that',
region: 'EC',
kind: 'GO',
group: 'Stray Kids',
era: 'THIS & THAT',
goSlug: 'ec-skz-this-that',
title: '[PRE-ORDER] Stray Kids "THIS & THAT" Album',
badge: 'PRE-ORDER · CAJA 10 KR',
boxLabel: 'Caja 10 KR · Kaddy',
releaseDate: '24 January 2027',
estShipping: 'February 2027',
basePrice: 16,
p1Ratio: 0.5,
gallery: [{ label: 'THIS & THAT VER.', bg: '#f4f4f5', fg: '#111111', accent: '#ea580c' }],
option1Label: 'Album Version',
option1Choices: [
{ name: 'Standard Ver.', delta: 0 },
{ name: 'Limited Vinyl Ver.', delta: 12 },
],
option2Label: 'Member / POB',
option2Choices: [
{ name: 'General_Random', delta: 0 },
{ name: 'Bangchan_Wolfchan', delta: 2 },
{ name: 'Leeknow_Leebit', delta: 2 },
{ name: 'Hyunjin_Jiniret', delta: 2, soldOut: true },
{ name: 'Felix_Bbokari', delta: 2 },
],
pobDetails: ['Includes sleeve and rigid toploader protection for POB cards.'],
deadlines: ['Cierre Lote EC: 14 January 2027'],
purchaseNotes: ['Final Sale. No cancellations once slot is claimed.'],
},
{
id: 'p-ec-stock',
region: 'EC',
kind: 'STOCK',
group: 'Stray Kids',
era: 'Stock EC',
goSlug: 'ec-stock-ready',
title: 'SKZOO & POBs En Mano — Stock Ecuador',
badge: 'IN STOCK · ENTREGA INMEDIATA EC',
boxLabel: 'En mano · Ecuador',
releaseDate: 'Disponible ahora',
estShipping: '2–4 días hábiles en Ecuador',
basePrice: 18,
p1Ratio: 1,
gallery: [{ label: 'EC IN STOCK', bg: '#dbeafe', fg: '#111111', accent: '#1d4ed8' }],
option1Label: 'Select Item',
option1Choices: [
{ name: 'SKZOO Keyring En Mano', delta: 0 },
{ name: 'Official POB Set (2 PCs)', delta: 6 },
],
option2Label: 'Character',
option2Choices: [
{ name: 'Leeknow_Leebit', delta: 0 },
{ name: 'Felix_Bbokari', delta: 0 },
{ name: 'I.N_Foxin.y', delta: 0 },
],
pobDetails: ['Ítems físicos verificados listos para despacho local.'],
deadlines: ['Stock limitado · Reserva al confirmar pedido.'],
purchaseNotes: ['Final Sale. Foto inspection proof subida a tu cuenta tras reservar.'],
},
{
id: 'p-pe-know',
region: 'PE',
kind: 'GO',
group: 'Stray Kids',
era: 'Lee Know [KNOW]',
goSlug: 'pe-skz-know',
title: '[PRE-ORDER PE] LEE KNOW – Solo Album [KNOW] (Soles)',
badge: 'PRE-ORDER PE · YAPE / PLIN',
boxLabel: 'Lote PE · Yape/Plin/SIP',
releaseDate: '19 January 2027',
estShipping: 'February 2027',
basePrice: 85,
p1Ratio: 0.5,
gallery: [{ label: 'KNOW SOLO PE', bg: '#18181b', fg: '#ffffff', accent: '#ef4444' }],
option1Label: 'Versión',
option1Choices: [
{ name: 'You/Nothing ver.', delta: 0 },
{ name: 'PLAYBACK VER.', delta: 35 },
{ name: 'LO-FI VER.', delta: -5 },
],
option2Label: 'Store POB',
option2Choices: [
{ name: 'NO POB', delta: 0 },
{ name: 'WM', delta: 15 },
{ name: 'SW', delta: 15 },
],
pobDetails: ['Prioridad pago completo en preventas Perú.'],
deadlines: ['Cierre Preventa PE: 15 January 2027'],
purchaseNotes: ['Pagos vía Yape, Plin o SIP.'],
},
{
id: 'p-pe-enhypen',
region: 'PE',
kind: 'GO',
group: 'ENHYPEN',
era: 'Anniversary',
goSlug: 'pe-en-anniversary',
title: '[PRE-ORDER PE] ENHYPEN — Anniversary Merch Set',
badge: 'LOTE PERÚ · SOLES',
boxLabel: 'Lote PE · Olva / Lima',
releaseDate: 'January 2027',
estShipping: 'February 2027',
basePrice: 115,
p1Ratio: 0.5,
gallery: [{ label: 'ENHYPEN ANNIV PE', bg: '#f4f4f5', fg: '#111111', accent: '#111111' }],
option1Label: 'Set Option',
option1Choices: [
{ name: 'Anniversary Photocard Set', delta: 0 },
{ name: 'Acrylic Stand + PC', delta: 15 },
],
option2Label: 'Member',
option2Choices: [
{ name: 'General_Random', delta: 0 },
{ name: 'Jungwon', delta: 0 },
{ name: 'Heeseung', delta: 0 },
{ name: 'Sunghoon', delta: 0 },
],
pobDetails: ['Empaque con cartón rígido y sleeve protector.'],
deadlines: ['Cierre Lote PE: 18 January 2027'],
purchaseNotes: ['Final Sale.'],
},
{
id: 'p-ww-know',
region: 'WW',
kind: 'GO',
group: 'Stray Kids',
era: 'Lee Know [KNOW]',
goSlug: 'ww-skz-know',
title: '[PRE-ORDER WW] LEE KNOW – Special Solo Album [KNOW]',
badge: 'WORLDWIDE PROXY · KOREA POST / KADDY',
boxLabel: 'Korea Post · Kaddy · Kfriday · tenso',
releaseDate: '19 January 2027',
estShipping: 'February 2027',
basePrice: 21,
p1Ratio: 0.5,
gallery: [{ label: 'WW PROXY · KNOW', bg: '#18181b', fg: '#ffffff', accent: '#3b82f6' }],
option1Label: 'Album Version',
option1Choices: [
{ name: 'You/Nothing ver.', delta: 0 },
{ name: 'PLAYBACK VER.', delta: 4 },
{ name: 'LO-FI VER.', delta: -2 },
],
option2Label: 'Store POB',
option2Choices: [
{ name: 'NO POB', delta: 0 },
{ name: 'WM', delta: 3 },
{ name: 'DMM', delta: 3 },
],
pobDetails: ['Direct forwarding to your Kaddy / Kfriday / tenso address or Korea Post EMS/K-Packet.'],
deadlines: ['WM: 6 January 2027', 'General POBs: 16 January 2027'],
purchaseNotes: ['Final Sale. Inspection photo uploaded to your private account.'],
},
{
id: 'p-ww-stock',
region: 'WW',
kind: 'STOCK',
group: 'Stray Kids',
era: 'Kaddy Box 11',
goSlug: 'ww-stock-box11',
title: 'DOMINATE Seoul Pop-Up PCs — Ready to Ship WW',
badge: 'IN STOCK KR · READY TO DISPATCH',
boxLabel: 'Korea Post / Kaddy Box 11',
releaseDate: 'In Warehouse KR',
estShipping: 'Dispatches in 48h',
basePrice: 24,
p1Ratio: 1,
gallery: [{ label: 'READY STOCK KR', bg: '#dbeafe', fg: '#111111', accent: '#111111' }],
option1Label: 'Select Option',
option1Choices: [
{ name: 'Experience Set PCs', delta: 0 },
{ name: 'SKZOO Plush Keyring', delta: 4 },
],
option2Label: 'Member',
option2Choices: [
{ name: 'Leeknow_Leebit', delta: 0 },
{ name: 'Felix_Bbokari', delta: 0 },
{ name: 'Hyunjin_Jiniret', delta: 0, soldOut: true },
],
pobDetails: ['In hand at KR proxy warehouse.'],
deadlines: ['Ships immediately upon payment confirmation.'],
purchaseNotes: ['Final Sale.'],
},
];

const SEED_ROWS: MasterRow[] = [
{ id: 'r1', region: 'EC', kind: 'GO', goSlug: 'ec-skz-know', goName: 'LEE KNOW [KNOW] · EC', joinerId: 'j-camila', joinerName: 'Camila R.', phone: '+593 991 234 567', item: 'You/Nothing ver. / WM', qty: 1, price: 26, paidAmount: 13, p1: true, p2: false, p3: false, shipped: false, box: 'Caja 10 KR · Kaddy', status: 'Abonado P1' },
{ id: 'r2', region: 'EC', kind: 'GO', goSlug: 'ec-skz-this-that', goName: 'THIS & THAT · EC', joinerId: 'j-camila', joinerName: 'Camila R.', phone: '+593 991 234 567', item: 'Standard Ver. / Leeknow_Leebit', qty: 1, price: 18, paidAmount: 0, p1: false, p2: false, p3: false, shipped: false, box: 'Caja 10 KR · Kaddy', status: 'Pendiente' },
{ id: 'r3', region: 'EC', kind: 'STOCK', goSlug: 'ec-stock-ready', goName: 'Stock Ecuador', joinerId: 'j-camila', joinerName: 'Camila R.', phone: '+593 991 234 567', item: 'SKZOO Keyring / I.N_Foxin.y', qty: 1, price: 18, paidAmount: 18, p1: true, p2: true, p3: true, shipped: true, box: 'En mano · Ecuador', status: 'Para entregar' },
{ id: 'r4', region: 'PE', kind: 'GO', goSlug: 'pe-en-anniversary', goName: 'ENHYPEN Anniversary · PE', joinerId: 'j-lucia', joinerName: 'Lucia M.', phone: '+51 941 111 222', item: 'Anniversary Photocard Set / Jungwon', qty: 1, price: 115, paidAmount: 57.5, p1: true, p2: false, p3: false, shipped: false, box: 'Lote PE · Olva / Lima', status: 'Abonado P1' },
{ id: 'r5', region: 'WW', kind: 'GO', goSlug: 'ww-skz-know', goName: 'LEE KNOW [KNOW] · WW', joinerId: 'j-valeria', joinerName: 'Valeria S.', phone: '+52 55 8833 2211', item: 'You/Nothing ver. / DMM', qty: 1, price: 24, paidAmount: 24, p1: true, p2: true, p3: false, shipped: false, box: 'Korea Post / Kaddy', status: 'Purchased' },
];

const SEED_RECEIPTS: ReceiptItem[] = [
{ id: 'rec1', region: 'EC', rowId: 'r2', joinerId: 'j-camila', joinerName: 'Camila R.', phone: '+593 991 234 567', goName: 'THIS & THAT · EC', item: 'Standard Ver. / Leeknow_Leebit', mode: 'P1', method: 'Wise', ref: 'WISE-8841', amount: 9, total: 18, proofAccent: '#ec4899', status: 'pending', when: 'Hace 8 min' },
{ id: 'rec2', region: 'PE', rowId: 'r4', joinerId: 'j-lucia', joinerName: 'Lucia M.', phone: '+51 941 111 222', goName: 'ENHYPEN Anniversary · PE', item: 'Anniversary Photocard Set / Jungwon', mode: 'P2', method: 'Yape', ref: 'YAPE-30291', amount: 57.5, total: 115, proofAccent: '#3b82f6', status: 'pending', when: 'Hace 22 min' },
{ id: 'rec3', region: 'WW', rowId: 'r5', joinerId: 'j-valeria', joinerName: 'Valeria S.', phone: '+52 55 8833 2211', goName: 'LEE KNOW [KNOW] · WW', item: 'You/Nothing ver. / DMM', mode: 'P3', method: 'Wise', ref: 'WISE-9920', amount: 12, total: 24, proofAccent: '#10b981', status: 'pending', when: '12 mins ago' },
];

function money(amount: number, currency: 'USD' | 'PEN') {
const n = Number(amount) || 0;
return currency === 'PEN' ? S/. ${n.toFixed(2)} PEN : $${n.toFixed(2)} USD;
}

function maskName(name: string, isMine: boolean) {
if (isMine) return ${name} (Tú);
const parts = String(name || '').trim().split(/\s+/);
if (parts.length > 1) return ${parts[0].slice(0, 3)}•• ${parts[1][0]}.;
return String(name || '').slice(0, 3) + '•••';
}

function maskPhone(phone: string, isMine: boolean) {
if (isMine) return phone || '—';
const parts = String(phone || '').trim().split(/\s+/);
if (parts.length >= 2) return ${parts[0]} ${parts[1].slice(0, 2)}••••;
return String(phone || '').slice(0, 5) + '••••';
}

export default function Page() {
const [user, setUser] = useState<User | null>(null);
const [view, setView] = useState<'gate' | 'shop' | 'admin'>('gate');
const [region, setRegion] = useState('EC');
const [lang, setLang] = useState('es');
const [page, setPage] = useState<'home' | 'gos' | 'stock' | 'product' | 'master' | 'account'>('home');

const [joiners, setJoiners] = useState<JoinerProfile[]>(SEED_JOINERS);
const [loggedJoinerId, setLoggedJoinerId] = useState<string | null>(null);
const [loginName, setLoginName] = useState('');
const [loginPhone, setLoginPhone] = useState('');
const [loginError, setLoginError] = useState('');

const [products, setProducts] = useState<ProductItem[]>(SEED_PRODUCTS);
const [rows, setRows] = useState<MasterRow[]>(SEED_ROWS);
const [receipts, setReceipts] = useState<ReceiptItem[]>(SEED_RECEIPTS);

const [selectedProductId, setSelectedProductId] = useState('p-ec-know');
const [galleryIdx, setGalleryIdx] = useState(0);
const [opt1Idx, setOpt1Idx] = useState(0);
const [opt2Idx, setOpt2Idx] = useState(0);
const [qty, setQty] = useState(1);

const [groupFilter, setGroupFilter] = useState('ALL');
const [eraFilter, setEraFilter] = useState('ALL');
const [masterKindFilter, setMasterKindFilter] = useState<'ALL' | Kind>('ALL');
const [masterGoFilter, setMasterGoFilter] = useState('ALL');
const [masterSearch, setMasterSearch] = useState('');

const [cart, setCart] = useState<CartItem[]>([]);
const [cartOpen, setCartOpen] = useState(false);
const [checkoutOpen, setCheckoutOpen] = useState(false);
const [checkoutApplyWallet, setCheckoutApplyWallet] = useState(false);
const [checkoutPlan, setCheckoutPlan] = useState<'P1' | 'FULL'>('P1');
const [ack1, setAck1] = useState(false);
const [ack2, setAck2] = useState(false);

const [receiptRowId, setReceiptRowId] = useState('r2');
const [receiptMode, setReceiptMode] = useState('P1');
const [receiptCustomAmt, setReceiptCustomAmt] = useState('');
const [applyWallet, setApplyWallet] = useState(false);
const [receiptMethod, setReceiptMethod] = useState('Wise');
const [receiptRef, setReceiptRef] = useState('');
const [receiptFile, setReceiptFile] = useState<File | null>(null);
const [receiptPreview, setReceiptPreview] = useState('');

const [adminRegion, setAdminRegion] = useState('EC');
const [adminGoFilter, setAdminGoFilter] = useState('ALL');
const [showCreateProd, setShowCreateProd] = useState(false);
const [newProdTitle, setNewProdTitle] = useState('');
const [newProdGroup, setNewProdGroup] = useState('Stray Kids');
const [newProdEra, setNewProdEra] = useState('Nuevo Lote');
const [newProdKind, setNewProdKind] = useState('GO');
const [newProdPrice, setNewProdPrice] = useState('25');
const [newProdBox, setNewProdBox] = useState('Caja 11 KR · Kaddy');

const [proofJoinerId, setProofJoinerId] = useState('j-camila');
const [proofType, setProofType] = useState<'ITEM_QC' | 'SHIPPING'>('ITEM_QC');
const [proofTitle, setProofTitle] = useState('');
const [proofCarrier, setProofCarrier] = useState('Korea Post / Kaddy');
const [proofTracking, setProofTracking] = useState('');
const [proofNote, setProofNote] = useState('');
const [proofFile, setProofFile] = useState<File | null>(null);
const [proofPreview, setProofPreview] = useState('');

const [toastMsg, setToastMsg] = useState('');

function showToast(msg: string) {
setToastMsg(msg);
setTimeout(() => setToastMsg((curr) => (curr === msg ? '' : curr)), 2600);
}

const t = (key: string) => I18N[lang]?.[key] || I18N.es[key] || key;
const reg = REGIONS[region];

const joiner = useMemo(
() => joiners.find((j) => j.id === loggedJoinerId) ?? null,
[joiners, loggedJoinerId]
);

const finance = useMemo(() => {
if (!joiner) return { total: 0, paid: 0, rawPending: 0, netPending: 0, creditInFavor: 0, mine: [] as MasterRow[] };
const mine = rows.filter(
(r) =>
r.joinerId === joiner.id ||
(r.joinerName.toLowerCase() === joiner.name.toLowerCase() &&
r.phone.replace(/\s+/g, '') === joiner.phone.replace(/\s+/g, ''))
);
let total = 0;
let paid = 0;
for (const r of mine) {
total += r.price;
paid += Math.min(r.price, Math.max(0, r.paidAmount || 0));
}
const rawPending = Math.max(0, Number((total - paid).toFixed(2)));
const credit = joiner.walletCredit || 0;
const netPending = Math.max(0, Number((rawPending - credit).toFixed(2)));
const creditInFavor = rawPending === 0 ? credit : Math.max(0, Number((credit - rawPending).toFixed(2)));
return { total, paid, rawPending, netPending, creditInFavor, mine };
}, [joiner, rows]);

const activeProd = useMemo(() => {
const regProds = products.filter((p) => p.region === region);
return regProds.find((p) => p.id === selectedProductId) ?? regProds[0] ?? products[0];
}, [products, region, selectedProductId]);

const unitPrice = useMemo(() => {
if (!activeProd) return 0;
const o1 = activeProd.option1Choices[opt1Idx] ?? activeProd.option1Choices[0];
const o2 = activeProd.option2Choices[opt2Idx] ?? activeProd.option2Choices[0];
return Math.max(1, Number((activeProd.basePrice + (o1?.delta || 0) + (o2?.delta || 0)).toFixed(2)));
}, [activeProd, opt1Idx, opt2Idx]);

const pendingReceipts = useMemo(() => receipts.filter((r) => r.status === 'pending'), [receipts]);

useEffect(() => {
const unsub = onAuthStateChanged(firebaseAuth, (u) => setUser(u));
(async () => {
try {
const res = await fetch('/api/ttalgihyune/workspace?includeLegacy=1', { cache: 'no-store' });
if (!res.ok) return;
const data = await res.json();
if (Array.isArray(data.rows) && data.rows.length) {
setRows((prev) => [
...data.rows.map((r: any) => ({
id: r.id,
region: (r.region || 'EC') as RegionCode,
kind: (r.kind || 'GO') as Kind,
goSlug: r.goSlug || 'legacy-go',
goName: r.goTitle || 'GO',
joinerId: r.joinerId || 'legacy-joiner',
joinerName: r.joinerName || 'Joiner',
phone: r.phoneFull || '',
item: r.itemLabel || '',
qty: 1,
price: Number(r.price) || 0,
paidAmount: r.p1Paid && r.p2Paid ? Number(r.price) : r.p1Paid ? Number(r.price) * 0.5 : 0,
p1: Boolean(r.p1Paid),
p2: Boolean(r.p2Paid),
p3: Boolean(r.p3Paid),
shipped: Boolean(r.shipped),
box: r.boxLabel || 'Caja KR',
status: r.status || 'Pendiente',
})),
...prev,
]);
}
} catch {
// Conserva datos iniciales
}
})();
return () => unsub();
}, []);

function enterRegion(code: RegionCode) {
setRegion(code);
setLang(REGIONS[code].defaultLang);
setView('shop');
setPage('home');
setGroupFilter('ALL');
setEraFilter('ALL');
setMasterGoFilter('ALL');
const first = products.find((p) => p.region === code);
if (first) setSelectedProductId(first.id);
}

function handleAddToCart(openCheckoutDirectly = false) {
if (!activeProd) return;
const o1 = activeProd.option1Choices[opt1Idx] ?? activeProd.option1Choices[0];
const o2 = activeProd.option2Choices[opt2Idx] ?? activeProd.option2Choices[0];
if (o1?.soldOut || o2?.soldOut) return;

const item: CartItem = {
  id: `ci-${Date.now()}`,
  region: activeProd.region,
  kind: activeProd.kind,
  goSlug: activeProd.goSlug,
  goName: `${activeProd.era} · ${activeProd.region}`,
  boxLabel: activeProd.boxLabel,
  title: activeProd.title,
  variantLabel: `${o1.name} / ${o2.name}`,
  unitPrice,
  qty,
};
setCart((prev) => [...prev, item]);
if (openCheckoutDirectly) {
  if (!joiner) {
    setPage('account');
    setLoginError('Inicia sesión con tu nombre y WhatsApp antes de confirmar tu pedido.');
    return;
  }
  setAck1(false);
  setAck2(false);
  setCheckoutOpen(true);
} else {
  setCartOpen(true);
  showToast(lang === 'en' ? 'Added to cart' : 'Agregado al carrito');
}


}

async function handleCommitCheckout() {
if (!joiner) return;
if (!ack1 || !ack2) {
showToast('Marca ambas casillas de confirmación para finalizar.');
return;
}
const items = cart.filter((i) => i.region === region);
if (!items.length) return;

const subtotal = items.reduce((acc, i) => acc + i.unitPrice * i.qty, 0);
const walletUsed = checkoutApplyWallet ? Math.min(subtotal, joiner.walletCredit) : 0;

if (walletUsed > 0) {
  setJoiners((prev) =>
    prev.map((j) =>
      j.id === joiner.id ? { ...j, walletCredit: Math.max(0, Number((j.walletCredit - walletUsed).toFixed(2))) } : j
    )
  );
}

const createdRows: MasterRow[] = items.map((item, idx) => ({
  id: `r-${Date.now()}-${idx}`,
  region: item.region,
  kind: item.kind,
  goSlug: item.goSlug,
  goName: item.goName,
  joinerId: joiner.id,
  joinerName: joiner.name,
  phone: joiner.phone,
  item: `${item.variantLabel} ×${item.qty}`,
  qty: item.qty,
  price: Number((item.unitPrice * item.qty).toFixed(2)),
  paidAmount: 0,
  p1: false,
  p2: false,
  p3: false,
  shipped: false,
  box: item.boxLabel,
  status: 'Pendiente',
}));

setRows((prev) => [...createdRows, ...prev]);
setCart((prev) => prev.filter((i) => i.region !== region));
setCheckoutApplyWallet(false);
setCheckoutOpen(false);
setPage('account');
showToast(lang === 'en' ? 'Order confirmed & logged!' : 'Pedido confirmado y registrado en Master List');

if (user) {
  try {
    const headers = await getAuthHeaders();
    for (const r of createdRows) {
      await fetch('/api/ttalgihyune/claims', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          region: r.region,
          kind: r.kind,
          campaignTitle: r.goName,
          boxLabel: r.box,
          itemLabel: r.item,
          price: r.price,
          joinerName: r.joinerName,
          phoneFull: r.phone,
        }),
      });
    }
  } catch {
    // Reflejado en UI
  }
}


}

function handleJoinerSignIn(e: React.FormEvent) {
e.preventDefault();
const cleanName = loginName.trim();
const cleanPhone = loginPhone.trim();
if (!cleanName || !cleanPhone) {
setLoginError('Ingresa tu nombre y WhatsApp.');
return;
}
const existing = joiners.find(
(j) =>
j.name.toLowerCase() === cleanName.toLowerCase() ||
j.phone.replace(/\s+/g, '') === cleanPhone.replace(/\s+/g, '')
);
if (existing) {
setLoggedJoinerId(existing.id);
setLoginError('');
return;
}
const created: JoinerProfile = {
id: j-${Date.now()},
region,
name: cleanName,
phone: cleanPhone,
walletCredit: 0,
address: { recipient: cleanName, country: reg.name, city: '', postal: '', line1: '', notes: '' },
proofs: [],
};
setJoiners((prev) => [created, ...prev]);
setLoggedJoinerId(created.id);
setLoginError('');
}

async function handleSubmitReceipt(e: React.FormEvent) {
e.preventDefault();
if (!joiner) return;
const recRow = finance.mine.find((r) => r.id === receiptRowId) ?? finance.mine[0];
if (!recRow) return;

const dueOnRow = Math.max(0, Number((recRow.price - (recRow.paidAmount || 0)).toFixed(2)));
let base = recRow.price;
if (receiptMode === 'FULL') base = dueOnRow || recRow.price;
else if (receiptMode === 'P1') base = Number((recRow.price * 0.5).toFixed(2));
else if (receiptMode === 'P2') base = dueOnRow || Number((recRow.price * 0.5).toFixed(2));
else if (receiptMode === 'P3') base = Number(receiptCustomAmt) || 12;
else base = Number(receiptCustomAmt) || 10;

const walletUsed = applyWallet ? Math.min(base, joiner.walletCredit) : 0;
const amount = Math.max(0, Number((base - walletUsed).toFixed(2)));

let uploadedUrl = receiptPreview;
if (receiptFile && user) {
  try {
    uploadedUrl = await uploadReceiptImage(receiptFile, user.uid);
  } catch {
    // Conserva preview local
  }
}

if (walletUsed > 0) {
  setJoiners((prev) =>
    prev.map((j) =>
      j.id === joiner.id ? { ...j, walletCredit: Math.max(0, Number((j.walletCredit - walletUsed).toFixed(2))) } : j
    )
  );
}

const newRec: ReceiptItem = {
  id: `rec-${Date.now()}`,
  region: recRow.region,
  rowId: recRow.id,
  joinerId: joiner.id,
  joinerName: joiner.name,
  phone: joiner.phone,
  goName: recRow.goName,
  item: recRow.item,
  mode: receiptMode,
  method: receiptMethod || 'Wise',
  ref: receiptRef.trim() || 'SIN-REF',
  amount,
  total: recRow.price,
  imageUrl: uploadedUrl,
  proofAccent: '#ec4899',
  status: 'pending',
  when: 'Ahora',
};

setReceipts((prev) => [newRec, ...prev]);
setReceiptRef('');
setReceiptCustomAmt('');
setReceiptFile(null);
setReceiptPreview('');
setApplyWallet(false);
showToast(lang === 'en' ? 'Receipt submitted!' : 'Comprobante enviado');


}

async function handleApproveReceipt(rec: ReceiptItem, decision: 'approved' | 'rejected') {
setReceipts((prev) => prev.map((r) => (r.id === rec.id ? { ...r, status: decision } : r)));
if (decision === 'approved') {
setRows((prev) =>
prev.map((row) => {
if (row.id !== rec.rowId) return row;
const prevPaid = Number(row.paidAmount) || 0;
const newPaid = Number((prevPaid + (Number(rec.amount) || 0)).toFixed(2));
const cappedPaid = Math.min(row.price, newPaid);

      if (newPaid > row.price && rec.mode !== 'P3') {
        const surplus = Number((newPaid - row.price).toFixed(2));
        setJoiners((jPrev) =>
          jPrev.map((j) =>
            j.id === rec.joinerId ? { ...j, walletCredit: Number((j.walletCredit + surplus).toFixed(2)) } : j
          )
        );
      }

      const p1 = rec.mode === 'FULL' || rec.mode === 'P1' || rec.mode === 'P2' || rec.mode === 'PARTIAL' || cappedPaid >= row.price ? true : row.p1;
      const p2 = rec.mode === 'FULL' || rec.mode === 'P2' || cappedPaid >= row.price ? true : row.p2;
      const p3 = rec.mode === 'P3' ? true : row.p3;

      const status = p3
        ? 'Envío P3 Pagado'
        : p1 && p2
          ? 'Comprado (100%)'
          : p1
            ? `Abonado (${money(cappedPaid, REGIONS[row.region].currency)})`
            : row.status;

      return { ...row, paidAmount: cappedPaid, p1, p2, p3, status };
    })
  );
}
showToast(decision === 'approved' ? 'Pago verificado y aplicado' : 'Comprobante rechazado');


}

// ==================== REGION GATE ====================
if (view === 'gate') {
return (



ttalgihyune ♡ · App Oficial (@ttalgihyunjin)





ttalgihyune

@ttalgihyunjin



Elige tu tienda regional para abrir tus GOs, Stock, Master List y Cuenta.


<button
type="button"
onClick={() => setView('admin')}
className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-900 bg-white px-3 py-2 text-xs font-bold"
>
Admin

{pendingReceipts.length}




        <section className="space-y-3">
          {(['EC', 'PE', 'WW'] as RegionCode[]).map((code) => {
            const r = REGIONS[code];
            const goCount = products.filter((p) => p.region === code && p.kind === 'GO').length;
            const stkCount = products.filter((p) => p.region === code && p.kind === 'STOCK').length;
            const pill =
              code === 'PE'
                ? 'bg-[#fce7f3] text-[#9d174d]'
                : code === 'WW'
                  ? 'bg-gradient-to-r from-[#dbeafe] to-[#fce7f3] text-zinc-900'
                  : 'bg-[#dbeafe] text-[#1e40af]';
            return (
              <button
                key={code}
                type="button"
                onClick={() => enterRegion(code)}
                className="w-full rounded-2xl border border-zinc-200 bg-white p-4 text-left transition hover:border-pink-300 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold ${pill}`}>
                    {r.code} · {r.currency} · {r.defaultLang.toUpperCase()}
                  </span>
                  <span className="text-[11px] font-semibold text-zinc-500">
                    {goCount} GOs · {stkCount} Stock
                  </span>
                </div>
                <div className="mt-2.5 flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-extrabold tracking-tight">{r.name}</h2>
                    <p className="text-[11px] text-zinc-500">
                      {r.payments} · {r.shipping}
                    </p>
                  </div>
                  <span className="rounded-full bg-zinc-900 px-3 py-1.5 text-[11px] font-bold text-white">
                    Entrar →
                  </span>
                </div>
              </button>
            );
          })}
        </section>
      </div>
    </div>
  </div>
);


}

// ==================== ADMIN VIEW ====================
if (view === 'admin') {
const adminReg = REGIONS[adminRegion];
const regionRows = rows.filter((r) => r.region === adminRegion);
const goOptions = Array.from(new Map(regionRows.map((r) => [r.goSlug, r.goName])).entries());
const visibleRows = adminGoFilter === 'ALL' ? regionRows : regionRows.filter((r) => r.goSlug === adminGoFilter);
const proofJoiner = joiners.find((j) => j.id === proofJoinerId) ?? joiners[0];

return (
  <div className="min-h-screen bg-[#f4f5f8] text-[#111111]">
    <div className="mx-auto min-h-dvh max-w-[480px] bg-white pb-10 shadow-xl">
      <div className="bg-gradient-to-r from-[#dbeafe] to-[#fce7f3] py-1.5 px-3 text-center text-[11px] font-bold">
        Admin · Masterlists ({adminRegion}) + Verificación Pagos
      </div>

      <div className="px-3.5 py-4 space-y-5">
        <header className="flex items-center justify-between gap-2 border-b border-zinc-200 pb-3">
          <div>
            <h1 className="text-lg font-extrabold">Panel Admin · ttalgihyune ♡</h1>
            <p className="text-[11px] text-zinc-500">Comprobantes (Total / Mitad / P2 / P3 / Parcial) & Proofs privados.</p>
          </div>
          <div className="flex gap-1.5">
            {user ? (
              <button type="button" onClick={() => signOut(firebaseAuth)} className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-bold">
                Salir
              </button>
            ) : (
              <button type="button" onClick={() => signInWithPopup(firebaseAuth, googleProvider)} className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-bold">
                Google
              </button>
            )}
            <button type="button" onClick={() => setView('gate')} className="rounded-lg border border-zinc-900 px-2.5 py-1.5 text-[11px] font-bold">
              ← App
            </button>
          </div>
        </header>

        {/* VERIFICATION QUEUE */}
        <section className="rounded-2xl border border-pink-200 bg-gradient-to-br from-[#eff6ff]/60 via-white to-[#fdf2f8]/70 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold">Comprobantes por Verificar ({pendingReceipts.length})</h2>
            <button
              type="button"
              onClick={() => setShowCreateProd((v) => !v)}
              className="rounded-lg bg-zinc-900 px-2.5 py-1 text-[11px] font-bold text-white"
            >
              + Nuevo GO/Stock
            </button>
          </div>

          {showCreateProd && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const created: ProductItem = {
                  id: `p-${Date.now()}`,
                  region: adminRegion,
                  kind: newProdKind,
                  group: newProdGroup,
                  era: newProdEra,
                  goSlug: `${adminRegion.toLowerCase()}-${Date.now()}`,
                  title: newProdTitle.trim() || `Nuevo ${newProdKind}`,
                  badge: `${newProdKind} · ${adminRegion}`,
                  boxLabel: newProdBox,
                  releaseDate: '2027',
                  estShipping: '2027',
                  basePrice: Number(newProdPrice) || 25,
                  p1Ratio: newProdKind === 'STOCK' ? 1 : 0.5,
                  gallery: [{ label: newProdEra.toUpperCase(), bg: '#dbeafe', fg: '#111111', accent: '#ec4899' }],
                  option1Label: 'Version / Option',
                  option1Choices: [{ name: 'Standard Ver.', delta: 0 }],
                  option2Label: 'Member / POB',
                  option2Choices: [{ name: 'General_Random', delta: 0 }, { name: 'Leeknow_Leebit', delta: 0 }],
                  pobDetails: ['Published from Admin'],
                  deadlines: ['Open'],
                  purchaseNotes: ['Final Sale.'],
                };
                setProducts((prev) => [created, ...prev]);
                setShowCreateProd(false);
                setNewProdTitle('');
                showToast(`Publicado en ${adminRegion}`);
              }}
              className="rounded-xl border border-zinc-200 bg-white p-3 space-y-2 text-xs"
            >
              <input required value={newProdTitle} onChange={(e) => setNewProdTitle(e.target.value)} placeholder="Título del GO o Stock" className="w-full rounded-lg border px-2.5 py-1.5" />
              <div className="grid grid-cols-2 gap-2">
                <input value={newProdGroup} onChange={(e) => setNewProdGroup(e.target.value)} placeholder="Grupo" className="rounded-lg border px-2.5 py-1.5" />
                <input value={newProdEra} onChange={(e) => setNewProdEra(e.target.value)} placeholder="Era / Lote" className="rounded-lg border px-2.5 py-1.5" />
                <select value={newProdKind} onChange={(e) => setNewProdKind(e.target.value as Kind)} className="rounded-lg border px-2 py-1.5">
                  <option value="GO">GO</option>
                  <option value="STOCK">STOCK</option>
                </select>
                <input type="number" value={newProdPrice} onChange={(e) => setNewProdPrice(e.target.value)} placeholder="Precio" className="rounded-lg border px-2.5 py-1.5" />
              </div>
              <input value={newProdBox} onChange={(e) => setNewProdBox(e.target.value)} placeholder="Caja / Envío" className="w-full rounded-lg border px-2.5 py-1.5" />
              <button type="submit" className="w-full rounded-lg bg-zinc-900 py-2 font-bold text-white">Publicar</button>
            </form>
          )}

          <div className="space-y-3">
            {pendingReceipts.length === 0 ? (
              <p className="text-xs text-zinc-500">Sin comprobantes pendientes.</p>
            ) : (
              pendingReceipts.map((rec) => {
                const row = rows.find((r) => r.id === rec.rowId);
                const recCur = REGIONS[rec.region].currency;
                return (
                  <div key={rec.id} className="rounded-xl border border-zinc-200 bg-white p-3.5 text-xs space-y-2.5">
                    <div className="flex justify-between">
                      <span className="rounded-full bg-gradient-to-r from-[#dbeafe] to-[#fce7f3] px-2.5 py-0.5 font-extrabold">
                        {rec.region} · {rec.method}
                      </span>
                      <span className="text-zinc-400">{rec.when}</span>
                    </div>

                    {rec.imageUrl ? (
                      <img src={rec.imageUrl} alt="Comprobante" className="h-36 w-full rounded-xl object-cover border" />
                    ) : (
                      <div className="rounded-xl border border-zinc-200 bg-gradient-to-br from-[#eff6ff] via-white to-[#fdf2f8] p-3 space-y-1">
                        <div className="flex justify-between font-bold text-[10px]">
                          <span className="rounded bg-pink-600 px-2 py-0.5 text-white">{rec.method} PROOF</span>
                          <span className="font-mono text-zinc-500">{rec.ref}</span>
                        </div>
                        <div className="text-base font-black">{money(rec.amount, recCur)}</div>
                        <div className="text-zinc-600">{rec.joinerName} · {rec.goName}</div>
                      </div>
                    )}

                    <div className="font-extrabold">{rec.joinerName} · {rec.phone}</div>
                    <div className="text-zinc-600">{rec.item}</div>
                    <div className="rounded-lg bg-zinc-50 px-2.5 py-1.5 text-[11px] flex justify-between">
                      <span>Total: <strong>{money(row?.price || rec.total, recCur)}</strong></span>
                      <span>Abonado: <strong>{money(row?.paidAmount || 0, recCur)}</strong></span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={rec.mode}
                        onChange={(e) => {
                          const mode = e.target.value as PaymentMode;
                          setReceipts((prev) => prev.map((x) => (x.id === rec.id ? { ...x, mode } : x)));
                        }}
                        className="rounded-lg border border-zinc-300 px-2 py-1.5 font-bold"
                      >
                        <option value="FULL">Pago Total (100%)</option>
                        <option value="P1">Mitad / 1er Pago (P1)</option>
                        <option value="P2">2do Pago (P2)</option>
                        <option value="P3">3er Pago / Envío (P3)</option>
                        <option value="PARTIAL">Abono Parcial (en parte)</option>
                      </select>
                      <input
                        type="number"
                        step="0.01"
                        value={rec.amount}
                        onChange={(e) => {
                          const amount = Math.max(0, Number(e.target.value) || 0);
                          setReceipts((prev) => prev.map((x) => (x.id === rec.id ? { ...x, amount } : x)));
                        }}
                        className="rounded-lg border border-zinc-300 px-2 py-1.5 font-bold"
                      />
                    </div>

                    <div className="flex gap-2">
                      <button type="button" onClick={() => handleApproveReceipt(rec, 'approved')} className="flex-1 rounded-lg bg-zinc-900 py-2 font-bold text-white">
                        ✓ Aprobar y Sumar
                      </button>
                      <button type="button" onClick={() => handleApproveReceipt(rec, 'rejected')} className="rounded-lg border border-zinc-300 px-3 py-2 font-bold">
                        ✕
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* PRIVATE PROOF UPLOADER & ADDRESS */}
        <section className="rounded-2xl border border-zinc-200 p-4 space-y-3 text-xs">
          <span className="rounded bg-gradient-to-r from-[#dbeafe] to-[#fce7f3] px-2 py-0.5 text-[10px] font-bold">Privado por Joiner</span>
          <h2 className="text-sm font-extrabold">Subir Foto Proof & Ver Dirección</h2>
          <select value={proofJoinerId} onChange={(e) => setProofJoinerId(e.target.value)} className="w-full rounded-xl border border-zinc-300 px-3 py-2 font-semibold">
            {joiners.map((j) => (
              <option key={j.id} value={j.id}>{j.name} ({j.region}) · {j.phone}</option>
            ))}
          </select>

          {proofJoiner && (
            <div className="rounded-xl bg-zinc-50 p-3 space-y-1 text-[11px]">
              <div><strong>Destinatario:</strong> {proofJoiner.address.recipient}</div>
              <div><strong>Destino:</strong> {proofJoiner.address.country} · {proofJoiner.address.city} ({proofJoiner.address.postal})</div>
              <div><strong>Dirección:</strong> {proofJoiner.address.line1}</div>
              <div><strong>Notas:</strong> {proofJoiner.address.notes}</div>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!proofJoiner) return;
              const item: ProofItem = {
                id: `pr-${Date.now()}`,
                type: proofType,
                title: proofTitle.trim() || 'Inspection / Shipping Proof',
                date: 'Ahora',
                carrier: proofCarrier,
                tracking: proofTracking || 'En preparación',
                note: proofNote,
                imageUrl: proofPreview,
              };
              setJoiners((prev) =>
                prev.map((j) => (j.id === proofJoiner.id ? { ...j, proofs: [item, ...j.proofs] } : j))
              );
              setProofTitle('');
              setProofTracking('');
              setProofNote('');
              setProofFile(null);
              setProofPreview('');
              showToast(`Proof enviado en privado a ${proofJoiner.name}`);
            }}
            className="space-y-2"
          >
            <select value={proofType} onChange={(e) => setProofType(e.target.value as 'ITEM_QC' | 'SHIPPING')} className="w-full rounded-xl border border-zinc-300 px-3 py-2">
              <option value="ITEM_QC">Inspection Proof (Ítem KR)</option>
              <option value="SHIPPING">Shipping Proof (Empaque / Guía)</option>
            </select>
            <input required value={proofTitle} onChange={(e) => setProofTitle(e.target.value)} placeholder="Título del proof" className="w-full rounded-xl border border-zinc-300 px-3 py-2" />
            <div className="grid grid-cols-2 gap-2">
              <input value={proofCarrier} onChange={(e) => setProofCarrier(e.target.value)} placeholder="Courier" className="rounded-xl border border-zinc-300 px-3 py-2" />
              <input value={proofTracking} onChange={(e) => setProofTracking(e.target.value)} placeholder="Tracking / Guía" className="rounded-xl border border-zinc-300 px-3 py-2" />
            </div>
            <input value={proofNote} onChange={(e) => setProofNote(e.target.value)} placeholder="Nota privada" className="w-full rounded-xl border border-zinc-300 px-3 py-2" />
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                setProofFile(f);
                if (f) setProofPreview(URL.createObjectURL(f));
              }}
            />
            <button type="submit" className="w-full rounded-xl bg-zinc-900 py-2.5 font-bold text-white">
              Enviar Foto Proof Privado
            </button>
          </form>
        </section>

        {/* REGIONAL MASTERLIST */}
        <section className="space-y-2.5">
          <div className="flex gap-1.5 text-xs">
            {(['EC', 'PE', 'WW'] as RegionCode[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setAdminRegion(c);
                  setAdminGoFilter('ALL');
                }}
                className={`flex-1 rounded-xl border py-2 font-bold ${
                  adminRegion === c ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-200 bg-white'
                }`}
              >
                Masterlist_{c}
              </button>
            ))}
          </div>
          <select value={adminGoFilter} onChange={(e) => setAdminGoFilter(e.target.value)} className="w-full rounded-xl border border-zinc-300 px-3 py-2 text-xs font-semibold">
            <option value="ALL">Todos los GOs / Stock ({adminRegion})</option>
            {goOptions.map(([slug, name]) => (
              <option key={slug} value={slug}>{name}</option>
            ))}
          </select>

          <div className="overflow-x-auto rounded-2xl border border-zinc-200">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead>
                <tr className="border-b bg-gradient-to-r from-[#eff6ff] to-[#fdf2f8] font-bold">
                  <th className="p-2">GO</th>
                  <th className="p-2">Joiner</th>
                  <th className="p-2">Pedido</th>
                  <th className="p-2">Total</th>
                  <th className="p-2">Abonado</th>
                  <th className="p-2">P1</th>
                  <th className="p-2">P2</th>
                  <th className="p-2">P3</th>
                  <th className="p-2">Envío</th>
                  <th className="p-2">Estado</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((r) => (
                  <tr key={r.id} className="border-b last:border-b-0">
                    <td className="p-2 font-bold">{r.goName}</td>
                    <td className="p-2 font-semibold">{r.joinerName}</td>
                    <td className="p-2">{r.item}</td>
                    <td className="p-2 font-bold">{money(r.price, adminReg.currency)}</td>
                    <td className="p-2 text-emerald-700 font-bold">{money(r.paidAmount, adminReg.currency)}</td>
                    {(['p1', 'p2', 'p3', 'shipped'] as const).map((field) => (
                      <td key={field} className="p-2">
                        <input
                          type="checkbox"
                          checked={r[field]}
                          onChange={() =>
                            setRows((prev) =>
                              prev.map((x) => (x.id === r.id ? { ...x, [field]: !x[field] } : x))
                            )
                          }
                        />
                      </td>
                    ))}
                    <td className="p-2 font-semibold">{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  </div>
);


}

// ==================== MOBILE APP SHELL (SHOP) ====================
const regGos = products.filter((p) => p.region === region && p.kind === 'GO');
const regStock = products.filter((p) => p.region === region && p.kind === 'STOCK');
const regionCart = cart.filter((i) => i.region === region);
const cartSubtotal = regionCart.reduce((acc, i) => acc + i.unitPrice * i.qty, 0);

return (


{/* Announcement */}

{reg.announcement}


    {/* Sticky App Top Bar */}
    <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/95 backdrop-blur">
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setView('gate')} className="rounded-lg border border-pink-200 bg-[#fdf2f8] px-2 py-1 text-[11px] font-extrabold">
            {reg.code} ▾
          </button>
          <button type="button" onClick={() => setPage('home')} className="text-xl font-black italic tracking-tight">
            ttalgihyune
          </button>
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setLang((l) => (l === 'en' ? 'es' : 'en'))}
            className="rounded-full border border-blue-200 bg-[#eff6ff] px-2 py-1 text-[10px] font-extrabold"
          >
            {lang.toUpperCase()}
          </button>
          <button type="button" onClick={() => setCartOpen(true)} className="relative rounded-full p-1.5 hover:bg-pink-50">
            🛍️
            {regionCart.length > 0 && (
              <span className="ml-0.5 rounded-full bg-zinc-900 px-1.5 py-0.5 text-[9px] font-bold text-white">
                {regionCart.reduce((acc, i) => acc + i.qty, 0)}
              </span>
            )}
          </button>
          <button type="button" onClick={() => setView('admin')} className="rounded-lg border border-zinc-300 px-2 py-1 text-[10px] font-bold">
            Admin <span className="rounded bg-pink-100 px-1">{pendingReceipts.length}</span>
          </button>
        </div>
      </div>

      {joiner && (
        <div className="flex items-center justify-between border-t border-zinc-100 bg-gradient-to-r from-[#eff6ff]/70 to-[#fdf2f8]/70 px-3.5 py-1 text-[11px]">
          <span className="font-bold truncate">♡ {joiner.name}</span>
          <span>
            {t('favor')}: <strong>{money(finance.creditInFavor, reg.currency)}</strong> · {t('owe')}:{' '}
            <strong>{money(finance.netPending, reg.currency)}</strong>
          </span>
        </div>
      )}
    </header>

    {/* HOME */}
    {page === 'home' && (
      <main className="px-3.5 pt-4 space-y-6">
        {(regGos[0] || regStock[0]) && (() => {
          const feat = regGos[0] || regStock[0];
          return (
            <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-950 text-white">
              <div className="bg-gradient-to-br from-[#eff6ff] via-white to-[#fdf2f8] p-4 text-zinc-900">
                <div className="flex h-44 flex-col items-center justify-center rounded-xl border border-zinc-200 p-4 text-center" style={{ background: feat.gallery[0].bg, color: feat.gallery[0].fg }}>
                  <span className="rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white" style={{ background: feat.gallery[0].accent }}>
                    {feat.badge}
                  </span>
                  <div className="mt-2 text-base font-black">{feat.gallery[0].label}</div>
                </div>
              </div>
              <div className="p-5 space-y-3">
                <span className="inline-block rounded bg-gradient-to-r from-[#dbeafe] to-[#fce7f3] px-2.5 py-0.5 text-[10px] font-extrabold text-zinc-900">
                  {reg.code} · {reg.name} Proxy
                </span>
                <h1 className="text-xl font-black uppercase leading-snug">{feat.title}</h1>
                <p className="text-xs text-zinc-300">{t('heroSub')}</p>
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProductId(feat.id);
                      setOpt1Idx(0);
                      setOpt2Idx(0);
                      setQty(1);
                      setPage('product');
                    }}
                    className="rounded-xl bg-white px-4 py-2.5 text-[11px] font-extrabold uppercase text-zinc-900"
                  >
                    {t('buySlot')}
                  </button>
                  <button type="button" onClick={() => setPage('gos')} className="rounded-xl border border-white/35 px-3.5 py-2.5 text-[11px] font-bold uppercase text-white">
                    {t('viewAllGos')} ({regGos.length})
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        <div className="space-y-4">
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-base font-extrabold">{t('openGos')} — {reg.name}</h2>
              <button type="button" onClick={() => setPage('gos')} className="text-[11px] font-bold underline">
                {t('viewAllGos')} →
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {regGos.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedProductId(p.id);
                    setOpt1Idx(0);
                    setOpt2Idx(0);
                    setQty(1);
                    setPage('product');
                  }}
                  className="rounded-2xl border border-zinc-200 p-2.5 text-left space-y-2"
                >
                  <div className="flex h-36 items-center justify-center rounded-xl p-2 text-center" style={{ background: p.gallery[0].bg, color: p.gallery[0].fg }}>
                    <span className="text-xs font-black">{p.gallery[0].label}</span>
                  </div>
                  <div className="text-[10px] font-bold uppercase text-zinc-500">{p.group} · {p.era}</div>
                  <div className="text-xs font-bold leading-snug line-clamp-2">{p.title}</div>
                  <div className="text-xs font-extrabold">{money(p.basePrice, reg.currency)}</div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-base font-extrabold">{t('inStock')} — {reg.name}</h2>
              <button type="button" onClick={() => setPage('stock')} className="text-[11px] font-bold underline">
                {t('viewAllStock')} →
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {regStock.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedProductId(p.id);
                    setOpt1Idx(0);
                    setOpt2Idx(0);
                    setQty(1);
                    setPage('product');
                  }}
                  className="rounded-2xl border border-zinc-200 p-2.5 text-left space-y-2"
                >
                  <div className="flex h-36 items-center justify-center rounded-xl p-2 text-center" style={{ background: p.gallery[0].bg, color: p.gallery[0].fg }}>
                    <span className="text-xs font-black">{p.gallery[0].label}</span>
                  </div>
                  <div className="text-[10px] font-bold uppercase text-zinc-500">{p.group} · {p.era}</div>
                  <div className="text-xs font-bold leading-snug line-clamp-2">{p.title}</div>
                  <div className="text-xs font-extrabold">{money(p.basePrice, reg.currency)}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </main>
    )}

    {/* CATALOG (GOs or STOCK separated + Group/Era filter) */}
    {(page === 'gos' || page === 'stock') && (() => {
      const kind: Kind = page === 'stock' ? 'STOCK' : 'GO';
      const allInKind = products.filter((p) => p.region === region && p.kind === kind);
      const groups = Array.from(new Set(allInKind.map((p) => p.group)));
      const byGroup = groupFilter === 'ALL' ? allInKind : allInKind.filter((p) => p.group === groupFilter);
      const eras = Array.from(new Set(byGroup.map((p) => p.era)));
      const list = eraFilter === 'ALL' ? byGroup : byGroup.filter((p) => p.era === eraFilter);

      return (
        <main className="px-3.5 py-5 space-y-4">
          <div className="space-y-3 border-b border-zinc-200 pb-3.5">
            <h1 className="text-xl font-black">{kind === 'GO' ? `${t('openGos')} (${reg.code})` : `${t('inStock')} (${reg.code})`}</h1>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {['ALL', ...groups].map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    setGroupFilter(g);
                    setEraFilter('ALL');
                  }}
                  className={`rounded-full border px-3 py-1 font-bold ${
                    groupFilter === g ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-200 bg-white'
                  }`}
                >
                  {g === 'ALL' ? t('allFilter') : g}
                </button>
              ))}
              {eras.length > 1 && (
                <select value={eraFilter} onChange={(e) => setEraFilter(e.target.value)} className="rounded-full border border-zinc-300 px-3 py-1 font-semibold">
                  <option value="ALL">All eras</option>
                  {eras.map((e) => (
                    <option key={e} value={e}>{e}</option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {list.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setSelectedProductId(p.id);
                  setOpt1Idx(0);
                  setOpt2Idx(0);
                  setQty(1);
                  setPage('product');
                }}
                className="rounded-2xl border border-zinc-200 p-2.5 text-left space-y-2"
              >
                <div className="flex h-36 items-center justify-center rounded-xl p-2 text-center" style={{ background: p.gallery[0].bg, color: p.gallery[0].fg }}>
                  <span className="text-xs font-black">{p.gallery[0].label}</span>
                </div>
                <div className="text-[10px] font-bold uppercase text-zinc-500">{p.group} · {p.era}</div>
                <div className="text-xs font-bold leading-snug">{p.title}</div>
                <div className="text-xs font-extrabold">{money(p.basePrice, reg.currency)}</div>
              </button>
            ))}
          </div>
        </main>
      );
    })()}

    {/* SHOPIFY PDP */}
    {page === 'product' && activeProd && (
      <main className="px-3.5 py-4 space-y-5">
        <div className="flex h-60 flex-col items-center justify-center rounded-2xl border border-zinc-200 p-5 text-center" style={{ background: (activeProd.gallery[galleryIdx] || activeProd.gallery[0]).bg, color: (activeProd.gallery[galleryIdx] || activeProd.gallery[0]).fg }}>
          <span className="rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white" style={{ background: (activeProd.gallery[galleryIdx] || activeProd.gallery[0]).accent }}>
            {activeProd.badge}
          </span>
          <div className="mt-2 text-lg font-black">{(activeProd.gallery[galleryIdx] || activeProd.gallery[0]).label}</div>
        </div>

        <div className="space-y-1 border-b border-zinc-200 pb-3">
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase text-zinc-500">
            <span>{activeProd.group} · {activeProd.era}</span>
            <button
              type="button"
              onClick={() => {
                setMasterGoFilter(activeProd.goSlug);
                setPage('master');
              }}
              className="text-zinc-900 underline"
            >
              Master List ({activeProd.kind})
            </button>
          </div>
          <h1 className="text-xl font-extrabold">{activeProd.title}</h1>
          <div className="text-lg font-black">{money(unitPrice, reg.currency)}</div>
        </div>

        <div className="space-y-1.5">
          <div className="text-xs font-bold">{activeProd.option1Label}</div>
          <div className="grid grid-cols-2 gap-2">
            {activeProd.option1Choices.map((c, idx) => (
              <button
                key={c.name}
                type="button"
                disabled={c.soldOut}
                onClick={() => setOpt1Idx(idx)}
                className={`rounded-xl border px-3 py-2 text-[11px] font-semibold ${
                  c.soldOut
                    ? 'border-zinc-100 bg-zinc-50 text-zinc-300 line-through'
                    : opt1Idx === idx
                      ? 'border-zinc-900 bg-zinc-900 text-white'
                      : 'border-zinc-300 bg-white'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-xs font-bold">{activeProd.option2Label}</div>
          <div className="grid grid-cols-3 gap-1.5">
            {activeProd.option2Choices.map((c, idx) => (
              <button
                key={c.name}
                type="button"
                disabled={c.soldOut}
                onClick={() => setOpt2Idx(idx)}
                className={`rounded-xl border px-2 py-2 text-[11px] font-semibold ${
                  c.soldOut
                    ? 'border-zinc-100 bg-zinc-50 text-zinc-300 line-through'
                    : opt2Idx === idx
                      ? 'border-zinc-900 bg-zinc-900 text-white'
                      : 'border-zinc-300 bg-white'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-xl border border-zinc-300">
              <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} className="px-3 py-2 font-bold">−</button>
              <span className="px-2.5 text-xs font-bold">{qty}</span>
              <button type="button" onClick={() => setQty((q) => q + 1)} className="px-3 py-2 font-bold">+</button>
            </div>
            <button type="button" onClick={() => handleAddToCart(false)} className="flex-1 rounded-xl bg-zinc-900 py-3 text-xs font-bold uppercase text-white">
              {t('addToCart')} · {money(unitPrice * qty, reg.currency)}
            </button>
          </div>
          <button type="button" onClick={() => handleAddToCart(true)} className="w-full rounded-xl border border-pink-200 bg-[#fdf2f8] py-2.5 text-xs font-bold">
            {t('buyNow')}
          </button>
        </div>
      </main>
    )}

    {/* MASTER LIST BY REGION & GO */}
    {page === 'master' && (() => {
      const regRows = rows.filter((r) => r.region === region);
      const goOptions = Array.from(new Map(regRows.map((r) => [r.goSlug, r.goName])).entries());
      const filtered = regRows.filter((r) => {
        if (masterKindFilter !== 'ALL' && r.kind !== masterKindFilter) return false;
        if (masterGoFilter !== 'ALL' && r.goSlug !== masterGoFilter) return false;
        const q = masterSearch.trim().toLowerCase();
        return !q || r.goName.toLowerCase().includes(q) || r.item.toLowerCase().includes(q);
      });

      return (
        <main className="px-3.5 py-5 space-y-4">
          <div>
            <span className="rounded bg-gradient-to-r from-[#dbeafe] to-[#fce7f3] px-2.5 py-0.5 text-[10px] font-bold">
              Masterlist_{reg.code}
            </span>
            <h1 className="mt-1 text-xl font-extrabold">{t('masterTitle')} — {reg.name}</h1>
            <p className="text-xs text-zinc-500">{t('masterSub')}</p>
          </div>

          <div className="flex flex-wrap gap-1.5 text-xs">
            {(['ALL', 'GO', 'STOCK'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setMasterKindFilter(k)}
                className={`rounded-lg border px-2.5 py-1 font-bold ${
                  masterKindFilter === k ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-200'
                }`}
              >
                {k === 'ALL' ? t('allFilter') : k}
              </button>
            ))}
            <select value={masterGoFilter} onChange={(e) => setMasterGoFilter(e.target.value)} className="rounded-lg border border-zinc-300 px-2.5 py-1 font-semibold">
              <option value="ALL">{t('allLots')}</option>
              {goOptions.map(([slug, name]) => (
                <option key={slug} value={slug}>{name}</option>
              ))}
            </select>
            <input value={masterSearch} onChange={(e) => setMasterSearch(e.target.value)} placeholder={t('searchPlaceholder')} className="w-full rounded-lg border border-zinc-300 px-3 py-1.5" />
          </div>

          <div className="overflow-x-auto rounded-2xl border border-zinc-200">
            <table className="w-full min-w-[740px] text-left text-xs">
              <thead>
                <tr className="border-b bg-gradient-to-r from-[#eff6ff] to-[#fdf2f8] font-bold text-[11px]">
                  <th className="p-2.5">GO / Batch</th>
                  <th className="p-2.5">Joiner</th>
                  <th className="p-2.5">Phone</th>
                  <th className="p-2.5">Item</th>
                  <th className="p-2.5">Total</th>
                  <th className="p-2.5">Paid</th>
                  <th className="p-2.5">P1</th>
                  <th className="p-2.5">P2</th>
                  <th className="p-2.5">P3</th>
                  <th className="p-2.5">Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => {
                  const isMine = Boolean(joiner && r.joinerId === joiner.id);
                  return (
                    <tr key={r.id} className={`border-b last:border-b-0 ${isMine ? 'bg-[#fce7f3]/45' : ''}`}>
                      <td className="p-2.5 font-bold">{r.goName}</td>
                      <td className="p-2.5 font-semibold">{maskName(r.joinerName, isMine)}</td>
                      <td className="p-2.5 font-mono text-[11px] text-zinc-500">{maskPhone(r.phone, isMine)}</td>
                      <td className="p-2.5">{r.item}</td>
                      <td className="p-2.5 font-bold">{money(r.price, reg.currency)}</td>
                      <td className="p-2.5 font-semibold text-emerald-700">{money(r.paidAmount, reg.currency)}</td>
                      <td className="p-2.5">{r.p1 ? '✓' : '—'}</td>
                      <td className="p-2.5">{r.p2 ? '✓' : '—'}</td>
                      <td className="p-2.5">{r.p3 ? '✓' : '—'}</td>
                      <td className="p-2.5 font-semibold">{r.status}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </main>
      );
    })()}

    {/* PRIVATE ACCOUNT, ADDRESS VAULT, PROOFS & RECEIPTS */}
    {page === 'account' && (
      <main className="px-3.5 py-5 space-y-5">
        {!joiner ? (
          <div className="rounded-2xl border border-zinc-200 p-5 space-y-4">
            <span className="rounded bg-gradient-to-r from-[#dbeafe] to-[#fce7f3] px-2.5 py-0.5 text-[10px] font-bold">
              Private Account · {reg.name}
            </span>
            <h1 className="text-xl font-extrabold">{t('loginTitle')}</h1>
            <p className="text-xs text-zinc-600">{t('loginSub')}</p>
            <form onSubmit={handleJoinerSignIn} className="space-y-3 text-xs">
              <input value={loginName} onChange={(e) => setLoginName(e.target.value)} placeholder="Name or @X" className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5" />
              <input value={loginPhone} onChange={(e) => setLoginPhone(e.target.value)} placeholder="WhatsApp / Phone" className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5" />
              {loginError && <p className="font-semibold text-red-600">{loginError}</p>}
              <button type="submit" className="w-full rounded-xl bg-zinc-900 py-3 font-bold uppercase text-white">
                {t('loginBtn')}
              </button>
            </form>
            <div className="flex flex-wrap gap-1.5 border-t pt-3 text-[11px]">
              {SEED_JOINERS.map((j) => (
                <button
                  key={j.id}
                  type="button"
                  onClick={() => {
                    setLoggedJoinerId(j.id);
                    setRegion(j.region);
                    setLang(REGIONS[j.region].defaultLang);
                  }}
                  className="rounded-lg border border-pink-200 bg-[#fdf2f8] px-2.5 py-1 font-bold"
                >
                  {j.name} ({j.region})
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between border-b border-zinc-200 pb-3">
              <div>
                <h1 className="text-lg font-extrabold">{t('accountTitle')} · {joiner.name}</h1>
                <p className="text-xs text-zinc-500">{joiner.phone}</p>
              </div>
              <button type="button" onClick={() => setLoggedJoinerId(null)} className="rounded-xl border border-zinc-300 px-3 py-1.5 text-xs font-bold">
                {t('logout')}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-2xl border border-zinc-200 p-3.5">
                <div className="text-zinc-500">{t('totalOrders')}</div>
                <div className="mt-1 text-base font-extrabold">{money(finance.total, reg.currency)}</div>
              </div>
              <div className="rounded-2xl border border-blue-200 bg-[#eff6ff]/70 p-3.5">
                <div className="text-zinc-600">{t('totalPaid')}</div>
                <div className="mt-1 text-base font-extrabold text-blue-900">{money(finance.paid, reg.currency)}</div>
              </div>
              <div className="rounded-2xl border border-pink-200 bg-[#fdf2f8]/70 p-3.5">
                <div className="text-zinc-600">{t('pendingBal')}</div>
                <div className="mt-1 text-base font-extrabold text-pink-900">{money(finance.netPending, reg.currency)}</div>
              </div>
              <div className="rounded-2xl border border-zinc-200 bg-gradient-to-r from-[#dbeafe] to-[#fce7f3] p-3.5">
                <div className="text-zinc-700">{t('walletCredit')}</div>
                <div className="mt-1 text-base font-extrabold">{money(finance.creditInFavor, reg.currency)}</div>
              </div>
            </div>

            {/* MY ORDERS */}
            <div className="rounded-2xl border border-zinc-200 p-4 space-y-2.5 text-xs">
              <h2 className="text-sm font-extrabold">{t('myOrders')}</h2>
              {finance.mine.map((r) => (
                <div key={r.id} className="rounded-xl border border-zinc-200 p-3 space-y-1">
                  <div className="flex justify-between font-bold">
                    <span>{r.goName} · {r.status}</span>
                    <span>{t('owe')}: {money(Math.max(0, r.price - r.paidAmount), reg.currency)}</span>
                  </div>
                  <div className="font-semibold">{r.item}</div>
                  <div className="text-zinc-500">
                    Total: {money(r.price, reg.currency)} · Abonado: {money(r.paidAmount, reg.currency)} · P1:{r.p1 ? '✓' : '—'} · P2:{r.p2 ? '✓' : '—'} · P3:{r.p3 ? '✓' : '—'}
                  </div>
                </div>
              ))}
            </div>

            {/* PRIVATE PHOTO PROOFS */}
            <div className="rounded-2xl border border-zinc-200 p-4 space-y-2.5 text-xs">
              <h2 className="text-sm font-extrabold">{t('myProofs')}</h2>
              {joiner.proofs.length === 0 ? (
                <p className="text-zinc-500">No photo proofs uploaded yet.</p>
              ) : (
                joiner.proofs.map((p) => (
                  <div key={p.id} className="rounded-xl border border-zinc-200 p-3 space-y-1.5">
                    <div className="flex justify-between text-[10px] font-bold">
                      <span className="rounded bg-zinc-900 px-2 py-0.5 text-white">{p.type}</span>
                      <span className="text-zinc-400">{p.date}</span>
                    </div>
                    {p.imageUrl && <img src={p.imageUrl} alt={p.title} className="h-36 w-full rounded-lg object-cover" />}
                    <div className="font-bold">{p.title}</div>
                    <div className="text-zinc-500">Tracking: <strong>{p.tracking}</strong> ({p.carrier})</div>
                    <p className="text-zinc-600">{p.note}</p>
                  </div>
                ))
              )}
            </div>

            {/* SUBMIT PAYMENT RECEIPT */}
            <form onSubmit={handleSubmitReceipt} className="rounded-2xl border border-zinc-200 p-4 space-y-3 text-xs">
              <h2 className="text-sm font-extrabold">{t('payTitle')}</h2>
              <select value={receiptRowId} onChange={(e) => setReceiptRowId(e.target.value)} className="w-full rounded-xl border border-zinc-300 px-3 py-2">
                {finance.mine.map((r) => (
                  <option key={r.id} value={r.id}>[{r.goName}] {r.item}</option>
                ))}
              </select>
              <div className="grid grid-cols-3 gap-1.5">
                {([
                  ['FULL', 'Total 100%'],
                  ['P1', 'Mitad P1'],
                  ['P2', '2do Pago P2'],
                  ['P3', '3er Pago P3'],
                  ['PARTIAL', 'En parte'],
                ] as const).map(([m, lbl]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setReceiptMode(m)}
                    className={`rounded-xl border py-2 font-bold ${
                      receiptMode === m ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-300'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              {(receiptMode === 'PARTIAL' || receiptMode === 'P3') && (
                <input
                  type="number"
                  step="0.01"
                  value={receiptCustomAmt}
                  onChange={(e) => setReceiptCustomAmt(e.target.value)}
                  placeholder={`Monto (${reg.currency})`}
                  className="w-full rounded-xl border border-zinc-300 px-3 py-2"
                />
              )}
              <label className="flex items-center justify-between rounded-xl border border-zinc-200 px-3 py-2">
                <span className="flex items-center gap-2">
                  <input type="checkbox" checked={applyWallet} onChange={(e) => setApplyWallet(e.target.checked)} />
                  Wallet ({money(joiner.walletCredit, reg.currency)})
                </span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input value={receiptMethod} onChange={(e) => setReceiptMethod(e.target.value)} placeholder="Wise / Yape / Plin" className="rounded-xl border border-zinc-300 px-3 py-2" />
                <input value={receiptRef} onChange={(e) => setReceiptRef(e.target.value)} placeholder="Reference #" className="rounded-xl border border-zinc-300 px-3 py-2" />
              </div>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  setReceiptFile(f);
                  if (f) setReceiptPreview(URL.createObjectURL(f));
                }}
              />
              <button type="submit" className="w-full rounded-xl bg-zinc-900 py-3 font-bold uppercase text-white">
                {t('sendReceipt')}
              </button>
            </form>

            {/* PRIVATE SHIPPING ADDRESS VAULT */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                showToast('Dirección privada guardada');
              }}
              className="rounded-2xl border border-zinc-200 p-4 space-y-2.5 text-xs"
            >
              <h2 className="text-sm font-extrabold">{t('myAddress')}</h2>
              <input
                value={joiner.address.recipient}
                onChange={(e) =>
                  setJoiners((prev) =>
                    prev.map((j) => (j.id === joiner.id ? { ...j, address: { ...j.address, recipient: e.target.value } } : j))
                  )
                }
                placeholder="Recipient"
                className="w-full rounded-xl border border-zinc-300 px-3 py-2"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={joiner.address.country}
                  onChange={(e) =>
                    setJoiners((prev) =>
                      prev.map((j) => (j.id === joiner.id ? { ...j, address: { ...j.address, country: e.target.value } } : j))
                    )
                  }
                  placeholder="Country"
                  className="rounded-xl border border-zinc-300 px-3 py-2"
                />
                <input
                  value={joiner.address.city}
                  onChange={(e) =>
                    setJoiners((prev) =>
                      prev.map((j) => (j.id === joiner.id ? { ...j, address: { ...j.address, city: e.target.value } } : j))
                    )
                  }
                  placeholder="City"
                  className="rounded-xl border border-zinc-300 px-3 py-2"
                />
              </div>
              <input
                value={joiner.address.line1}
                onChange={(e) =>
                  setJoiners((prev) =>
                    prev.map((j) => (j.id === joiner.id ? { ...j, address: { ...j.address, line1: e.target.value } } : j))
                  )
                }
                placeholder="Street Address"
                className="w-full rounded-xl border border-zinc-300 px-3 py-2"
              />
              <input
                value={joiner.address.notes}
                onChange={(e) =>
                  setJoiners((prev) =>
                    prev.map((j) => (j.id === joiner.id ? { ...j, address: { ...j.address, notes: e.target.value } } : j))
                  )
                }
                placeholder="Kaddy / Kfriday / tenso / delivery notes"
                className="w-full rounded-xl border border-zinc-300 px-3 py-2"
              />
              <button type="submit" className="rounded-xl bg-zinc-900 px-4 py-2.5 font-bold text-white">
                {t('saveAddress')}
              </button>
            </form>
          </>
        )}
      </main>
    )}

    {/* BOTTOM APP TAB BAR */}
    <nav className="fixed bottom-0 inset-x-0 z-40 mx-auto max-w-[480px] border-t border-zinc-200 bg-white/95 backdrop-blur">
      <div className="grid grid-cols-5 py-1.5 text-[10px] font-bold">
        {([
          ['home', t('home'), '⌂'],
          ['gos', t('gos'), '◫'],
          ['stock', t('stock'), '🛍'],
          ['master', t('master'), '☰'],
          ['account', joiner ? t('account') : t('signIn'), '☺'],
        ] as const).map(([id, label, icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setPage(id)}
            className={`flex flex-col items-center gap-0.5 py-1 ${page === id ? 'text-zinc-900' : 'text-zinc-400'}`}
          >
            <span className={`flex h-6 w-10 items-center justify-center rounded-full text-sm ${page === id ? 'bg-gradient-to-r from-[#dbeafe] to-[#fce7f3] text-zinc-900' : ''}`}>
              {icon}
            </span>
            <span>{label}</span>
          </button>
        ))}
      </div>
    </nav>
  </div>

  {/* SLIDE-OVER CART DRAWER */}
  {cartOpen && (
    <div className="fixed inset-0 z-50 bg-black/45">
      <div className="mx-auto flex h-full w-full max-w-[480px] flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b px-4 py-3.5">
          <h3 className="text-sm font-extrabold uppercase">Cart · {reg.name} ({regionCart.length})</h3>
          <button type="button" onClick={() => setCartOpen(false)} className="rounded-lg border px-2.5 py-1 text-xs font-bold">✕</button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {regionCart.length === 0 ? (
            <p className="text-xs text-zinc-500">Tu carrito está vacío.</p>
          ) : (
            regionCart.map((item) => (
              <div key={item.id} className="flex justify-between rounded-xl border p-3 text-xs">
                <div>
                  <div className="font-bold">{item.title}</div>
                  <div className="text-zinc-500">{item.variantLabel} ×{item.qty}</div>
                  <div className="font-extrabold">{money(item.unitPrice * item.qty, reg.currency)}</div>
                </div>
                <button type="button" onClick={() => setCart((prev) => prev.filter((x) => x.id !== item.id))} className="text-zinc-400 font-bold">
                  Quitar
                </button>
              </div>
            ))
          )}
        </div>
        <div className="border-t bg-zinc-50 p-4 space-y-2.5">
          <div className="flex justify-between text-sm font-extrabold">
            <span>Subtotal</span>
            <span>{money(cartSubtotal, reg.currency)}</span>
          </div>
          <button
            type="button"
            disabled={regionCart.length === 0}
            onClick={() => {
              setCartOpen(false);
              if (!joiner) {
                setPage('account');
                setLoginError('Inicia sesión antes de confirmar tu pedido.');
                return;
              }
              setAck1(false);
              setAck2(false);
              setCheckoutOpen(true);
            }}
            className="w-full rounded-xl bg-zinc-900 py-3 text-xs font-bold uppercase text-white disabled:bg-zinc-300"
          >
            Confirmar Pedido / Checkout →
          </button>
        </div>
      </div>
    </div>
  )}

  {/* MANDATORY ORDER CONFIRMATION BOTTOM SHEET */}
  {checkoutOpen && joiner && (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50">
      <div className="w-full max-w-[480px] rounded-t-3xl bg-white p-5 shadow-2xl space-y-3.5 text-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-extrabold">Confirmar Pedido · {reg.name}</h3>
          <button type="button" onClick={() => setCheckoutOpen(false)} className="rounded-lg border px-2.5 py-1 font-bold">✕</button>
        </div>
        <div className="rounded-xl bg-zinc-50 p-3 space-y-1">
          {regionCart.map((i) => (
            <div key={i.id} className="flex justify-between">
              <span>{i.title} ({i.variantLabel}) ×{i.qty}</span>
              <span className="font-bold">{money(i.unitPrice * i.qty, reg.currency)}</span>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setCheckoutPlan('P1')} className={`rounded-xl border py-2 font-bold ${checkoutPlan === 'P1' ? 'border-zinc-900 bg-zinc-900 text-white' : ''}`}>
            2 partes (P1 50%)
          </button>
          <button type="button" onClick={() => setCheckoutPlan('FULL')} className={`rounded-xl border py-2 font-bold ${checkoutPlan === 'FULL' ? 'border-zinc-900 bg-zinc-900 text-white' : ''}`}>
            Completo (100%)
          </button>
        </div>
        <label className="flex items-center justify-between rounded-xl border px-3 py-2">
          <span className="flex items-center gap-2">
            <input type="checkbox" checked={checkoutApplyWallet} onChange={(e) => setCheckoutApplyWallet(e.target.checked)} />
            Aplicar Billetera ({money(joiner.walletCredit, reg.currency)})
          </span>
        </label>
        <label className="flex items-start gap-2">
          <input type="checkbox" checked={ack1} onChange={(e) => setAck1(e.target.checked)} className="mt-0.5" />
          <span>Confirmo versión, POB/member y cantidad. <strong>Final Sale (sin cancelaciones).</strong></span>
        </label>
        <label className="flex items-start gap-2">
          <input type="checkbox" checked={ack2} onChange={(e) => setAck2(e.target.checked)} className="mt-0.5" />
          <span>Confirmo mi dirección privada ({joiner.address.city}, {joiner.address.country}).</span>
        </label>
        <button type="button" onClick={handleCommitCheckout} className="w-full rounded-xl bg-zinc-900 py-3 font-bold uppercase text-white">
          Confirmar y Registrar en Master List →
        </button>
      </div>
    </div>
  )}

  {toastMsg && (
    <div className="fixed top-14 inset-x-0 z-50 mx-auto max-w-[440px] px-4 pointer-events-none">
      <div className="rounded-xl bg-zinc-900 px-4 py-2.5 text-center text-xs font-semibold text-white shadow-lg">
        {toastMsg}
      </div>
    </div>
  )}
</div>


);
}
