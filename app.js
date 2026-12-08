/* RadarFin — controle pessoal de finanças (PWA, dados salvos no próprio aparelho) */
'use strict';

/* ================= Dados ================= */
const KEY = 'radarfin-v1';
const DEFAULT_CATS = {
  out: ['Moradia', 'Contas da casa', 'Mercado', 'Alimentação', 'Delivery', 'Transporte', 'Saúde', 'Educação', 'Lazer', 'Assinaturas', 'Cartão de crédito', 'Impostos e taxas', 'Outros'],
  in: ['Salário', 'Freelance', 'Rendimentos', 'Reembolso', 'Outros'],
};
// Ícone padrão de cada categoria. O que o usuário escolher fica em state.icons.
const DEFAULT_ICONS = {
  out: { Moradia: 'home', 'Contas da casa': 'bolt', Mercado: 'cart', Alimentação: 'food', Delivery: 'scooter', Transporte: 'car', Saúde: 'heart', Educação: 'study', Lazer: 'ticket', Assinaturas: 'repeat', 'Cartão de crédito': 'card', 'Impostos e taxas': 'receipt', Outros: 'dots' },
  in: { Salário: 'briefcase', Freelance: 'laptop', Rendimentos: 'growth', Reembolso: 'refund', Outros: 'dots' },
};

/*
 Modelo de conta fixa (rec):
   { id, type, freq: 'mensal'|'anual', month (anual), start 'YYYY-MM', end 'YYYY-MM'|'',
     amount, day, desc, cat,              ← valores iniciais
     versions: [{ from, amount, day, desc, cat }],  ← mudanças "deste mês em diante"
     overrides: { 'YYYY-MM': { amount, day, desc, cat } },  ← ajuste de um mês só
     skips: ['YYYY-MM'] }
 Pagamento de uma ocorrência = lançamento (tx) com recId + ref (mês).
*/
function freshState() {
  return { version: 2, tx: [], rec: [], cats: structuredClone(DEFAULT_CATS), icons: { out: {}, in: {} }, settings: { remindDays: 5 } };
}
function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return freshState();
    return normalize(JSON.parse(raw));
  } catch (e) {
    console.error(e);
    return freshState();
  }
}
function insertCat(list, name, after) {
  if (list.includes(name)) return;
  const i = list.indexOf(after);
  if (i >= 0) { list.splice(i + 1, 0, name); return; }
  const o = list.indexOf('Outros');
  o >= 0 ? list.splice(o, 0, name) : list.push(name);
}
function normalize(s) {
  const base = freshState();
  const n = {
    version: 2,
    tx: Array.isArray(s.tx) ? s.tx : [],
    rec: (Array.isArray(s.rec) ? s.rec : []).map((r) => ({ end: '', skips: [], versions: [], overrides: {}, ...r })),
    cats: { out: s.cats?.out?.length ? [...s.cats.out] : base.cats.out, in: s.cats?.in?.length ? [...s.cats.in] : base.cats.in },
    icons: { out: { ...(s.icons?.out || {}) }, in: { ...(s.icons?.in || {}) } },
    settings: { ...base.settings, ...(s.settings || {}) },
  };
  if ((s.version || 1) < 2) insertCat(n.cats.out, 'Delivery', 'Alimentação');
  return n;
}
// Toda alteração marca lastChange, para o aviso de backup saber se há algo novo.
// { quiet: true } grava sem marcar (usado ao registrar o próprio backup).
function save({ quiet = false } = {}) {
  if (!quiet) state.settings.lastChange = Date.now();
  localStorage.setItem(KEY, JSON.stringify(state));
}

let state = load();

/* ================= Utilidades ================= */
const $ = (sel, el = document) => el.querySelector(sel);
const pad = (n) => String(n).padStart(2, '0');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const YM_RE = /^\d{4}-\d{2}$/;

function todayStr() { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function currentYM() { return todayStr().slice(0, 7); }
function ymAdd(ym, n) { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; }
function daysInMonth(ym) { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); }
function addDays(ds, n) { const [y, m, d] = ds.split('-').map(Number); const x = new Date(y, m - 1, d + n); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; }
function diffDays(a, b) { const p = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); }; return Math.round((p(b) - p(a)) / 86400000); }
function toDate(ds) { const [y, m, d] = ds.split('-').map(Number); return new Date(y, m - 1, d); }

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const fmt = (cents) => BRL.format((cents || 0) / 100);
const fmtSigned = (cents, type) => (type === 'in' ? '+ ' : '− ') + fmt(cents);
function parseMoney(str) {
  let s = String(str || '').replace(/[^\d,.-]/g, '');
  if (!s) return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
  const v = Math.round(parseFloat(s) * 100);
  return Number.isFinite(v) ? Math.abs(v) : NaN;
}
const moneyInput = (cents) => (cents ? (cents / 100).toFixed(2).replace('.', ',') : '');

function monthLabel(ym) { return toDate(ym + '-01').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }); }
function monthName(ym) { return toDate(ym + '-01').toLocaleDateString('pt-BR', { month: 'long' }); }
function monthShort(ym) { return toDate(ym + '-01').toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''); }
function dayLabel(ds) {
  const t = todayStr();
  if (ds === t) return 'hoje';
  if (ds === addDays(t, -1)) return 'ontem';
  if (ds === addDays(t, 1)) return 'amanhã';
  return toDate(ds).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
}
const shortDate = (ds) => toDate(ds).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

const ui = { tab: 'inicio', ym: currentYM(), filter: 'all', showBalance: false };

const EYE_OPEN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_CLOSED = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-2.6 3.6M6.6 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7c1.9 0 3.6-.6 5.1-1.5M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18"/></svg>';

/* ================= Regras: contas fixas ================= */
/** A conta existe neste mês? (ignora "pular") */
function inSeries(r, ym) {
  if (ym < r.start) return false;
  if (r.end && ym > r.end) return false;
  if (r.freq === 'anual' && Number(ym.slice(5)) !== Number(r.month)) return false;
  return true;
}
const isSkipped = (r, ym) => (r.skips || []).includes(ym);
const occurs = (r, ym) => inSeries(r, ym) && !isSkipped(r, ym);
const paymentOf = (r, ym) => state.tx.find((t) => t.recId === r.id && t.ref === ym);

/** Valores vigentes da conta no mês, sem o ajuste avulso daquele mês. */
function seriesAt(r, ym) {
  let v = { amount: r.amount, day: r.day, desc: r.desc, cat: r.cat };
  for (const x of r.versions || []) if (x.from <= ym) v = { amount: x.amount, day: x.day, desc: x.desc, cat: x.cat };
  return v;
}
function occurrence(r, ym) {
  const ov = r.overrides?.[ym];
  const v = { ...seriesAt(r, ym), ...(ov || {}) };
  return { rec: r, ym, type: r.type, ...v, due: `${ym}-${pad(Math.min(v.day, daysInMonth(ym)))}`, paid: paymentOf(r, ym), custom: !!ov };
}
function occurrences(ym) {
  return state.rec.filter((r) => occurs(r, ym)).map((r) => occurrence(r, ym));
}
const sameVals = (a, b) => a.amount === b.amount && Number(a.day) === Number(b.day) && a.desc === b.desc && a.cat === b.cat;

/** Muda a conta deste mês em diante. Meses anteriores ficam como estavam. */
function applySeriesChange(r, from, vals) {
  r.versions = (r.versions || []).filter((x) => x.from < from);
  if (from <= r.start) Object.assign(r, vals);
  else r.versions.push({ from, ...vals });
  r.versions.sort((a, b) => a.from.localeCompare(b.from));
}
/** Ajuste só de um mês. */
function setOverride(r, ym, vals) {
  r.overrides = { ...(r.overrides || {}) };
  if (sameVals(seriesAt(r, ym), vals)) delete r.overrides[ym];
  else r.overrides[ym] = vals;
}

/** Contas vencidas ou vencendo até hoje + N dias (fixas não pagas e lançamentos pendentes). */
function upcoming() {
  const today = todayStr();
  const horizon = addDays(today, Number(state.settings.remindDays) || 0);
  const items = [];
  const cur = currentYM();
  for (let i = -12; i <= 1; i++) {
    for (const o of occurrences(ymAdd(cur, i))) {
      if (!o.paid && o.due <= horizon) items.push({ kind: 'rec', date: o.due, desc: o.desc, amount: o.amount, type: o.type, o });
    }
  }
  for (const t of state.tx) {
    if (t.paid === false && t.date <= horizon) items.push({ kind: 'tx', date: t.date, desc: t.desc, amount: t.amount, type: t.type, tx: t });
  }
  return items.sort((a, b) => a.date.localeCompare(b.date));
}

function monthTotals(ym) {
  let inc = 0, out = 0, pendIn = 0, pendOut = 0;
  for (const t of state.tx) {
    if (!t.date.startsWith(ym)) continue;
    if (t.paid === false) { t.type === 'in' ? (pendIn += t.amount) : (pendOut += t.amount); continue; }
    t.type === 'in' ? (inc += t.amount) : (out += t.amount);
  }
  for (const o of occurrences(ym)) {
    if (o.paid) continue;
    o.type === 'in' ? (pendIn += o.amount) : (pendOut += o.amount);
  }
  return { inc, out, bal: inc - out, pendIn, pendOut, forecast: inc - out + pendIn - pendOut };
}

/** Tudo que aparece em Lançamentos num mês: lançamentos reais + contas fixas ainda não pagas (previstas ou puladas). */
function monthEntries(ym) {
  const items = state.tx.filter((t) => t.date.startsWith(ym)).map((t) => ({ kind: 'tx', date: t.date, type: t.type, key: t.id, t }));
  for (const r of state.rec) {
    if (!inSeries(r, ym)) continue;
    const o = occurrence(r, ym);
    if (o.paid) continue;
    items.push({ kind: isSkipped(r, ym) ? 'skip' : 'occ', date: o.due, type: r.type, key: '', o });
  }
  return items.sort((a, b) => b.date.localeCompare(a.date) || b.key.localeCompare(a.key));
}

/* ================= Categorias ================= */
function catUsage(type, name) {
  return state.tx.filter((t) => t.type === type && t.cat === name).length + state.rec.filter((r) => r.type === type && r.cat === name).length;
}
function renameCat(type, from, to) {
  const list = state.cats[type];
  const i = list.indexOf(from);
  const icons = state.icons[type];
  if (list.includes(to)) list.splice(i, 1); // juntar: fica o ícone da categoria que já existia
  else { list[i] = to; icons[to] = iconKey(type, from); }
  delete icons[from];
  const fix = (o) => { if (o && o.cat === from) o.cat = to; };
  state.tx.forEach((t) => t.type === type && fix(t));
  state.rec.forEach((r) => {
    if (r.type !== type) return;
    fix(r);
    (r.versions || []).forEach(fix);
    Object.values(r.overrides || {}).forEach(fix);
  });
  if (state.settings.lastCat?.[type] === from) state.settings.lastCat[type] = to;
}

/* Ícones de categoria: traço simples em grade 24x24, pintados com a cor do texto. */
const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9v11h14V9"/><path d="M10 20v-6h4v6"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  drop: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
  wifi: '<path d="M2.5 9a14 14 0 0 1 19 0"/><path d="M5.5 12.5a9.5 9.5 0 0 1 13 0"/><path d="M8.7 16a5 5 0 0 1 6.6 0"/><path d="M12 19.5h.01"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18h2"/>',
  cart: '<path d="M3 4h2l2.4 11.2a1 1 0 0 0 1 .8h9.2a1 1 0 0 0 1-.8L20 8H6.2"/><circle cx="9" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/>',
  bag: '<path d="M5 8h14l-1 13H6z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
  food: '<path d="M7 3v18"/><path d="M4 3v5a3 3 0 0 0 6 0V3"/><path d="M17 21V3c-2.2 1.2-3 3.6-3 7v3h3"/>',
  coffee: '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M17 10.5h1.5a2.5 2.5 0 0 1 0 5H17"/><path d="M8 3v3M12 3v3"/>',
  scooter: '<circle cx="6" cy="17.5" r="2.5"/><circle cx="18" cy="17.5" r="2.5"/><path d="M8.5 17.5h5l2-6"/><path d="M18 17.5 15 6h-2.5"/><rect x="3" y="8" width="6" height="5" rx="1"/>',
  car: '<path d="M5 17H3v-5l2-5h14l2 5v5h-2"/><path d="M3 12h18"/><circle cx="7.5" cy="17" r="1.8"/><circle cx="16.5" cy="17" r="1.8"/><path d="M9.3 17h5.4"/>',
  bus: '<rect x="5" y="3" width="14" height="15" rx="2"/><path d="M5 11h14"/><path d="M7 18v3M17 18v3"/><path d="M8.5 14.5h.01M15.5 14.5h.01"/>',
  fuel: '<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16"/><path d="M3 21h12"/><path d="M4 10h10"/><path d="M14 8h2a2 2 0 0 1 2 2v6a1.5 1.5 0 0 0 3 0V8l-3-3"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.5 2.7 3.5 5.7 3.5 9s-1 6.3-3.5 9c-2.5-2.7-3.5-5.7-3.5-9s1-6.3 3.5-9z"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  shield: '<path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6z"/>',
  dumbbell: '<path d="M6 7v10M3 9.5v5M18 7v10M21 9.5v5M6 12h12"/>',
  study: '<path d="M2 9 12 4l10 5-10 5z"/><path d="M6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5"/><path d="M22 9v5"/>',
  ticket: '<path d="M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4z"/><path d="M14 6v2M14 11v2M14 16v2"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v9h14v-9"/><path d="M12 8v13"/><path d="M12 8C10.5 4 6 4 7 6.5S12 8 12 8zm0 0c1.5-4 6-4 5-1.5S12 8 12 8z"/>',
  shirt: '<path d="M8 3 3 6l2 4 2-1v12h10V9l2 1 2-4-5-3c0 1.7-1.8 3-4 3S8 4.7 8 3z"/>',
  paw: '<circle cx="8" cy="6.5" r="1.6"/><circle cx="16" cy="6.5" r="1.6"/><circle cx="4.8" cy="11.5" r="1.6"/><circle cx="19.2" cy="11.5" r="1.6"/><path d="M12 12c-3 0-5.5 3.5-5.5 6 0 1.7 1.5 2.5 3 2 1-.3 1.6-.6 2.5-.6s1.5.3 2.5.6c1.5.5 3-.3 3-2 0-2.5-2.5-6-5.5-6z"/>',
  repeat: '<path d="M4 12a8 8 0 0 1 14-5.3L20 9"/><path d="M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-14 5.3L4 15"/><path d="M4 20v-5h5"/>',
  card: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3 10h18"/><path d="M7 15h3"/>',
  receipt: '<path d="M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 21z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M14.8 9.2c-.5-.9-1.6-1.4-2.8-1.4-1.6 0-2.8.9-2.8 2.1 0 2.8 5.6 1.4 5.6 4.2 0 1.2-1.2 2.1-2.8 2.1-1.2 0-2.3-.5-2.8-1.4M12 6v1.8M12 16.2V18"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/><path d="M3 13h18"/>',
  laptop: '<rect x="5" y="5" width="14" height="10" rx="1.5"/><path d="M3 19h18"/>',
  growth: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  refund: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  tag: '<path d="M3 3h8l10 10-8 8L3 11z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  dots: '<path d="M5.5 12h.01M12 12h.01M18.5 12h.01"/>',
};
const ICON_NAMES = { home: 'Casa', bolt: 'Energia', drop: 'Água', wifi: 'Internet', phone: 'Celular', cart: 'Carrinho', bag: 'Sacola', food: 'Talheres', coffee: 'Café', scooter: 'Moto de entrega', car: 'Carro', bus: 'Ônibus', fuel: 'Combustível', globe: 'Viagem', heart: 'Saúde', shield: 'Seguro', dumbbell: 'Academia', study: 'Estudo', ticket: 'Ingresso', music: 'Música', gift: 'Presente', shirt: 'Roupa', paw: 'Pet', repeat: 'Assinatura', card: 'Cartão', receipt: 'Recibo', coin: 'Dinheiro', briefcase: 'Trabalho', laptop: 'Notebook', growth: 'Rendimento', refund: 'Devolução', star: 'Estrela', tag: 'Etiqueta', dots: 'Outros' };
function iconKey(type, cat) {
  const k = state.icons[type]?.[cat] || DEFAULT_ICONS[type]?.[cat];
  return ICONS[k] ? k : 'tag';
}
const iconSVG = (key, cls = '') => `<svg class="cat-ico ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[key] || ICONS.tag}</svg>`;
const catIcon = (type, cat, cls = '') => iconSVG(iconKey(type, cat), `${type} ${cls}`);

const lastCat = (type) => (state.cats[type].includes(state.settings.lastCat?.[type]) ? state.settings.lastCat[type] : state.cats[type][0]);

/* ================= Renderização ================= */
const view = $('#view');

function render() {
  $('#monthLabel').textContent = monthLabel(ui.ym);
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('is-active', b.dataset.tab === ui.tab));
  const fn = { inicio: renderInicio, lancamentos: renderLancamentos, fixas: renderFixas, relatorio: renderRelatorio }[ui.tab];
  view.innerHTML = fn();
}

function stampHTML(ds, cls = '') {
  return `<div class="stamp ${cls}"><b>${Number(ds.slice(8))}</b><span>${monthShort(ds.slice(0, 7))}</span></div>`;
}

function dueNote(item) {
  const d = diffDays(todayStr(), item.date);
  const isOut = item.type === 'out';
  if (d < 0) return { cls: 'late', text: `${isOut ? 'venceu' : 'atrasado'} há ${-d} ${-d === 1 ? 'dia' : 'dias'}` };
  if (d === 0) return { cls: 'today', text: isOut ? 'vence hoje' : 'previsto para hoje' };
  if (d === 1) return { cls: '', text: isOut ? 'vence amanhã' : 'previsto para amanhã' };
  return { cls: '', text: `${isOut ? 'vence' : 'previsto'} em ${d} dias` };
}

function upcomingRow(it) {
  const n = dueNote(it);
  const key = it.kind === 'rec' ? `data-rec="${it.o.rec.id}" data-ym="${it.o.ym}"` : `data-tx="${it.tx.id}"`;
  return `<div class="row">
    ${stampHTML(it.date, n.cls)}
    <button class="row-main row-hit" data-act="${it.kind === 'rec' ? 'edit-occ' : 'edit-tx'}" ${key} ${it.kind === 'tx' ? `data-id="${it.tx.id}"` : ''}>
      <div class="row-title">${esc(it.desc)}</div>
      <div class="row-sub"><span class="due-note ${n.cls}">${n.text}</span></div>
    </button>
    <div class="pay-col">
      <span class="row-amount ${it.type}">${fmt(it.amount)}</span>
      <button class="pay-btn" data-act="pay" ${key}>${it.type === 'out' ? 'Pagar' : 'Receber'}</button>
    </div>
  </div>`;
}

function txRow(t) {
  const sub = [t.cat, t.recId ? 'conta fixa' : ''].filter(Boolean).join(', ');
  return `<button class="row" data-act="edit-tx" data-id="${t.id}">
    ${catIcon(t.type, t.cat)}
    <div class="row-main">
      <div class="row-title">${esc(t.desc)}${t.paid === false ? '<span class="tag tag-pend">pendente</span>' : ''}</div>
      <div class="row-sub">${esc(sub)}</div>
    </div>
    <span class="row-amount ${t.type}">${fmtSigned(t.amount, t.type)}</span>
  </button>`;
}

function occRow(o, skipped) {
  const late = !skipped && o.due < todayStr();
  const tag = skipped
    ? '<span class="tag tag-skip">pulado</span>'
    : `<span class="tag ${late ? 'tag-late' : 'tag-prev'}">${late ? (o.type === 'out' ? 'vencido' : 'atrasado') : 'previsto'}</span>`;
  const sub = [o.cat, 'conta fixa', o.custom ? 'valor ajustado' : ''].filter(Boolean).join(', ');
  return `<button class="row planned${skipped ? ' skipped' : ''}" data-act="${skipped ? 'unskip' : 'edit-occ'}" data-rec="${o.rec.id}" data-ym="${o.ym}">
    ${catIcon(o.type, o.cat, 'planned')}
    <div class="row-main">
      <div class="row-title">${esc(o.desc)}${tag}</div>
      <div class="row-sub">${esc(sub)}</div>
    </div>
    <span class="row-amount ${o.type}">${fmtSigned(o.amount, o.type)}</span>
  </button>`;
}

const entryRow = (e) => (e.kind === 'tx' ? txRow(e.t) : occRow(e.o, e.kind === 'skip'));

function renderInicio() {
  const tot = monthTotals(ui.ym);
  const isCurrent = ui.ym === currentYM();
  const sum = tot.inc + tot.out;
  const pIn = sum ? tot.inc / sum : 0.5, pOut = sum ? tot.out / sum : 0.5;
  const up = upcoming();
  const days = Number(state.settings.remindDays) || 0;
  const recent = txOfMonth(ui.ym).slice(0, 6);

  // Valores ficam ocultos até tocar no olho (volta a ocultar toda vez que o app abre).
  const show = ui.showBalance;
  const money = (c) => (show ? fmt(c) : 'R$ *,**');

  return `
  <section class="balance" aria-label="Saldo do mês">
    <div class="balance-top">
      <p class="balance-label">Saldo ${isCurrent ? 'deste mês' : 'do mês'}</p>
      <button class="eye-btn" data-act="toggle-balance" aria-pressed="${show}" aria-label="${show ? 'Ocultar valores' : 'Mostrar valores'}">${show ? EYE_OPEN : EYE_CLOSED}</button>
    </div>
    <p class="balance-value num ${show && tot.bal < 0 ? 'out' : ''}">${money(tot.bal)}</p>
    <div class="split" role="img" aria-label="${show ? `Entradas ${fmt(tot.inc)}, saídas ${fmt(tot.out)}` : 'Entradas e saídas do mês'}">
      <span class="s-in" style="flex-grow:${sum ? pIn : 1}"></span><span class="s-out" style="flex-grow:${sum ? pOut : 1}"></span>
    </div>
    <div class="split-legend">
      <div class="in">Entradas<b>${money(tot.inc)}</b></div>
      <div class="out right">Saídas<b>${money(tot.out)}</b></div>
    </div>
  </section>
  ${backupNoticeHTML()}

  <section class="section">
    <div class="section-head"><h2>Próximos vencimentos</h2><span class="muted" style="font-size:13px">até ${shortDate(addDays(todayStr(), days))}</span></div>
    ${up.length
      ? `<div class="list">${up.map(upcomingRow).join('')}</div>`
      : `<div class="empty">Nada vencendo nos próximos ${days} dias.${state.rec.length ? '' : '<br>Cadastre aluguel, luz, internet e outras contas em <b>Fixas</b> para receber lembretes aqui.'}</div>`}
  </section>

  <section class="section">
    <div class="section-head"><h2>Últimos lançamentos</h2>${recent.length ? '<button class="link" data-act="goto" data-tab="lancamentos">Ver todos</button>' : ''}</div>
    ${recent.length
      ? `<div class="list">${recent.map(txRow).join('')}</div>`
      : `<div class="empty">Nenhum lançamento em ${monthName(ui.ym)}.<br><button class="btn small" data-act="new-tx">Adicionar lançamento</button></div>`}
  </section>`;
}

/* ================= Aviso de backup ================= */
// Remover o app da tela de início apaga os dados, então o Início avisa quando
// há alterações sem backup há mais de BACKUP_DAYS dias (ou nunca houve backup).
const BACKUP_DAYS = 7;
const DAY_MS = 86400000;

function backupAge() {
  const last = Number(state.settings.lastBackup) || 0;
  return last ? Math.floor((Date.now() - last) / DAY_MS) : null;
}
function backupDue() {
  if (!state.tx.length && !state.rec.length) return false;
  const last = Number(state.settings.lastBackup) || 0;
  if (!last) return true;
  const changed = (Number(state.settings.lastChange) || 0) > last;
  return changed && Date.now() - last >= BACKUP_DAYS * DAY_MS;
}
function backupAgeText() {
  const d = backupAge();
  if (d === null) return 'Nenhum backup feito neste aparelho';
  if (d === 0) return 'Último backup hoje';
  if (d === 1) return 'Último backup ontem';
  return `Último backup há ${d} dias`;
}
function backupNoticeHTML() {
  if (!backupDue()) return '';
  return `<section class="backup-note" aria-label="Backup">
    <div>
      <p class="backup-title">${backupAgeText()}</p>
      <p class="backup-sub">Se o app for removido da tela de início, os dados somem junto. Salve uma cópia no iCloud Drive.</p>
    </div>
    <button class="btn small" data-act="backup">Fazer backup</button>
  </section>`;
}

// Abre o menu de compartilhar ("Salvar em Arquivos") e só registra o backup se não foi cancelado.
async function doBackup() {
  const ok = await downloadFile(`radarfin-backup-${todayStr()}.json`, 'application/json', JSON.stringify(state, null, 2));
  if (!ok) return false;
  state.settings.lastBackup = Date.now();
  save({ quiet: true }); render(); toast('Backup feito');
  return true;
}

function txOfMonth(ym) {
  return state.tx.filter((t) => t.date.startsWith(ym)).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}

function renderLancamentos() {
  const all = monthEntries(ui.ym);
  const list = ui.filter === 'all' ? all : all.filter((e) => e.type === ui.filter);
  const seg = `<div class="seg" role="group" aria-label="Filtrar">
    ${[['all', 'Todos'], ['in', 'Entradas'], ['out', 'Saídas']].map(([v, l]) => `<button data-act="filter" data-v="${v}" class="${ui.filter === v ? 'on' : ''}" aria-pressed="${ui.filter === v}">${l}</button>`).join('')}
  </div>`;
  if (!list.length) {
    return `${seg}<div class="empty" style="margin-top:16px">Nenhum lançamento ${ui.filter === 'in' ? 'de entrada ' : ui.filter === 'out' ? 'de saída ' : ''}em ${monthName(ui.ym)}.<br><button class="btn small" data-act="new-tx">Adicionar lançamento</button></div>`;
  }
  const groups = new Map();
  for (const e of list) { if (!groups.has(e.date)) groups.set(e.date, []); groups.get(e.date).push(e); }
  let html = seg;
  for (const [date, items] of groups) {
    html += `<h3 class="day-head">${dayLabel(date)}</h3><div class="list">${items.map(entryRow).join('')}</div>`;
  }
  const real = { in: 0, out: 0 }, prev = { in: 0, out: 0 };
  for (const e of list) {
    if (e.kind === 'tx') (e.t.paid === false ? prev : real)[e.type] += e.t.amount;
    else if (e.kind === 'occ') prev[e.type] += e.o.amount;
  }
  const pair = (s) => `${ui.filter !== 'out' ? `<b class="in">${fmt(s.in)}</b> ` : ''}${ui.filter !== 'in' ? `<b class="out">${fmt(s.out)}</b>` : ''}`;
  html += `<div class="totals-line"><span>Realizado</span><span>${pair(real)}</span></div>`;
  if (prev.in || prev.out) html += `<div class="totals-line"><span>Ainda previsto</span><span>${pair(prev)}</span></div>`;
  return html;
}

function recSub(r, v) {
  const when = r.freq === 'anual' ? `Todo ${pad(v.day)}/${pad(r.month)}` : `Todo dia ${v.day}`;
  return `${when}, ${v.cat}`;
}

function recStatus(r, ym) {
  if (ym < r.start) return `começa em ${monthShort(r.start)}/${r.start.slice(2, 4)}`;
  if (r.end && ym > r.end) return 'encerrada';
  if (!inSeries(r, ym)) return `só em ${monthShort(`2026-${pad(r.month)}`)}`;
  if (isSkipped(r, ym)) return 'pulado';
  const o = occurrence(r, ym);
  if (o.paid) return r.type === 'out' ? 'pago' : 'recebido';
  if (o.due < todayStr()) return r.type === 'out' ? 'vencido' : 'atrasado';
  return o.custom ? 'pendente, ajustado' : 'pendente';
}

function renderFixas() {
  const recs = [...state.rec].sort((a, b) => seriesAt(a, ui.ym).day - seriesAt(b, ui.ym).day || a.desc.localeCompare(b.desc));
  if (!recs.length) {
    return `<div class="empty" style="margin-top:16px">Contas fixas são as que se repetem: aluguel, condomínio, luz, internet, IPVA, salário.<br>Cadastre uma vez e o RadarFin lembra você antes de cada vencimento.<br><button class="btn small" data-act="new-rec">Nova conta fixa</button></div>`;
  }
  const monthly = recs.filter((r) => r.freq === 'mensal' && occurs(r, ui.ym));
  const mOut = monthly.filter((r) => r.type === 'out').reduce((a, r) => a + occurrence(r, ui.ym).amount, 0);
  const mIn = monthly.filter((r) => r.type === 'in').reduce((a, r) => a + occurrence(r, ui.ym).amount, 0);
  const rows = recs.map((r) => {
    const active = inSeries(r, ui.ym);
    const v = active ? occurrence(r, ui.ym) : seriesAt(r, ui.ym < r.start ? r.start : ui.ym);
    const paid = active && paymentOf(r, ui.ym);
    const due = active ? v.due : `${ui.ym}-${pad(Math.min(v.day, daysInMonth(ui.ym)))}`;
    return `<button class="row${active ? '' : ' dim'}" data-act="edit-rec" data-id="${r.id}">
      ${stampHTML(due, paid ? 'paid' : '')}
      <div class="row-main">
        <div class="row-title">${esc(v.desc)}${r.freq === 'anual' ? '<span class="tag tag-prev">anual</span>' : ''}</div>
        <div class="row-sub">${esc(recSub(r, v))}</div>
      </div>
      <span class="row-amount ${r.type}">${fmt(v.amount)}<small>${recStatus(r, ui.ym)}</small></span>
    </button>`;
  }).join('');
  return `
    <div class="section-head" style="margin-top:8px"><h2>Contas fixas</h2><button class="link" data-act="new-rec">Nova</button></div>
    <div class="list">${rows}</div>
    <div class="totals-line"><span>Mensais em ${monthName(ui.ym)}</span><span><b class="in">${fmt(mIn)}</b> <b class="out">${fmt(mOut)}</b></span></div>
    <p class="hint">Para mudar o valor de um mês só (como a conta de luz), toque na conta em <b>Lançamentos</b>. Aqui você muda a conta inteira.</p>
    <div class="section">
      <button class="btn ghost" data-act="ics">Adicionar lembretes ao Calendário do iPhone</button>
      <p class="hint">Cria um evento repetido para cada conta fixa, com alerta ${Number(state.settings.remindDays) || 0} dias antes e no dia do vencimento. Refaça depois de mudar suas contas.</p>
    </div>`;
}

function catBars(ym, type) {
  const map = new Map();
  for (const t of state.tx) {
    if (t.type !== type || t.paid === false || !t.date.startsWith(ym)) continue;
    map.set(t.cat || 'Outros', (map.get(t.cat || 'Outros') || 0) + t.amount);
  }
  const arr = [...map].sort((a, b) => b[1] - a[1]);
  if (!arr.length) return '';
  const total = arr.reduce((a, [, v]) => a + v, 0);
  const max = arr[0][1];
  return `<section class="section">
    <div class="section-head"><h2>${type === 'out' ? 'Saídas' : 'Entradas'} por categoria</h2></div>
    <div class="list bars">${arr.map(([c, v]) => `
      <div class="bar-row">
        <div class="bar-top"><span>${esc(c)} <span class="muted">${Math.round((v / total) * 100)}%</span></span><b>${fmt(v)}</b></div>
        <div class="bar-track"><div class="bar-fill" style="width:${(v / max) * 100}%;background:var(--${type})"></div></div>
      </div>`).join('')}
    </div></section>`;
}

function historyChart(endYM) {
  const months = Array.from({ length: 6 }, (_, i) => ymAdd(endYM, i - 5));
  const data = months.map((ym) => ({ ym, ...monthTotals(ym) }));
  const max = Math.max(1, ...data.map((d) => Math.max(d.inc, d.out)));
  const W = 320, H = 150, base = 124, top = 10, colW = W / 6, bw = 16;
  const h = (v) => ((base - top) * v) / max;
  let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Entradas e saídas dos últimos 6 meses">`;
  svg += `<line x1="0" x2="${W}" y1="${base}" y2="${base}" style="stroke:var(--line)" />`;
  data.forEach((d, i) => {
    const cx = colW * i + colW / 2;
    svg += `<rect x="${cx - bw - 1}" y="${base - h(d.inc)}" width="${bw}" height="${h(d.inc)}" rx="3" style="fill:var(--in)"><title>Entradas ${fmt(d.inc)}</title></rect>`;
    svg += `<rect x="${cx + 1}" y="${base - h(d.out)}" width="${bw}" height="${h(d.out)}" rx="3" style="fill:var(--out)"><title>Saídas ${fmt(d.out)}</title></rect>`;
    svg += `<text x="${cx}" y="${base + 17}" text-anchor="middle" style="fill:${d.ym === endYM ? 'var(--ink)' : 'var(--muted)'};font:${d.ym === endYM ? 600 : 400} 12px var(--body)">${monthShort(d.ym)}</text>`;
  });
  svg += '</svg>';
  const rows = data.slice().reverse().filter((d) => d.inc || d.out).map((d) => `<div class="row" style="grid-template-columns:1fr auto;font-size:15px">
    <span>${monthLabel(d.ym)}</span><b class="num ${d.bal < 0 ? 'out' : 'in'}">${fmt(d.bal)}</b></div>`).join('');
  return `<section class="section">
    <div class="section-head"><h2>Últimos 6 meses</h2></div>
    <div class="list chart">${svg}
      <div class="chart-legend"><span><i style="background:var(--in)"></i>Entradas</span><span><i style="background:var(--out)"></i>Saídas</span></div>
    </div>
    ${rows ? `<div class="section-head" style="margin-top:20px"><h2>Saldo de cada mês</h2></div><div class="list">${rows}</div>` : ''}
  </section>`;
}

function renderRelatorio() {
  const t = monthTotals(ui.ym);
  const prev = monthTotals(ymAdd(ui.ym, -1));
  // Só compara com o mês anterior quando o mês já terminou (mês em andamento sempre parece "menor").
  const delta = prev.out && ui.ym < currentYM() ? Math.round(((t.out - prev.out) / prev.out) * 100) : null;
  const deltaTxt = delta === null ? '' : `<p style="margin-top:4px">${delta === 0 ? 'igual ao mês anterior' : `${Math.abs(delta)}% ${delta > 0 ? 'a mais' : 'a menos'} que ${monthShort(ymAdd(ui.ym, -1))}`}</p>`;
  return `
    <div class="kpis">
      <div class="kpi wide"><p>Saldo de ${monthLabel(ui.ym)}</p><b class="${t.bal < 0 ? 'out' : 'in'}" style="font-size:30px">${fmt(t.bal)}</b></div>
      <div class="kpi"><p>Entradas</p><b class="in">${fmt(t.inc)}</b></div>
      <div class="kpi"><p>Saídas</p><b class="out">${fmt(t.out)}</b>${deltaTxt}</div>
      <div class="kpi"><p>Ainda a pagar</p><b>${fmt(t.pendOut)}</b></div>
      <div class="kpi"><p>Saldo previsto</p><b class="${t.forecast < 0 ? 'out' : ''}">${fmt(t.forecast)}</b></div>
    </div>
    ${catBars(ui.ym, 'out')}
    ${catBars(ui.ym, 'in')}
    ${historyChart(ui.ym)}
    <button class="btn ghost" data-act="share-report" style="margin-top:22px">Compartilhar resumo do mês</button>`;
}

/* ================= Folhas (formulários) ================= */
const sheet = $('#sheet');
const sheetBody = $('#sheetBody');

function openSheet(title, html, onMount) {
  sheetBody.innerHTML = `<div class="grabber"></div>
    <div class="sheet-head"><h2 tabindex="-1">${title}</h2><button class="x" data-close>Fechar</button></div>${html}`;
  if (!sheet.open) sheet.showModal();
  sheetBody.scrollTop = 0;
  onMount && onMount(sheetBody);
  // O showModal() foca o primeiro botão ("Fechar") e o Safari desenha o contorno de foco nele.
  // Se nenhum campo foi focado de propósito (ex.: Valor no "+"), o foco fica no título.
  const act = document.activeElement;
  if (!sheetBody.contains(act) || act.matches('[data-close]')) $('.sheet-head h2', sheetBody).focus({ preventScroll: true });
}
function closeSheet() { sheet.close(); }
sheet.addEventListener('click', (e) => {
  if (e.target === sheet || e.target.closest('[data-close]')) closeSheet();
});

function segHTML(name, opts, value) {
  return `<div class="seg" data-seg="${name}" role="group">${opts.map(([v, l]) => `<button type="button" data-v="${v}" class="${v === value ? 'on' : ''}" aria-pressed="${v === value}">${l}</button>`).join('')}</div>`;
}
function bindSeg(root, name, onChange) {
  const el = root.querySelector(`[data-seg="${name}"]`);
  if (!el) return;
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.classList.contains('on')) return;
    el.querySelectorAll('button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
    onChange && onChange(b.dataset.v);
  });
}
const segVal = (root, name) => root.querySelector(`[data-seg="${name}"] button.on`)?.dataset.v;

function catOptions(type, selected) {
  const list = state.cats[type];
  const opts = selected && !list.includes(selected) ? [...list, selected] : list;
  return opts.map((c) => `<option ${c === selected ? 'selected' : ''}>${esc(c)}</option>`).join('');
}
function bindAmount(input) {
  input.addEventListener('blur', () => { const v = parseMoney(input.value); if (v) input.value = moneyInput(v); });
}
const typeSeg = (type) => segHTML('type', [['out', 'Saída'], ['in', 'Entrada']], type);

/* Histórico de descrições: uma descrição já usada puxa a categoria da última vez. */
const descKey = (s) => String(s || '').trim().toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[̀-ͯ]/g, '');
function descHistory(type) {
  const map = new Map(); // chave da descrição → { desc, cat, date } mais recente
  const add = (desc, cat, date) => {
    const k = descKey(desc);
    if (!k || !cat) return;
    const cur = map.get(k);
    if (!cur || date >= cur.date) map.set(k, { desc: String(desc).trim(), cat, date });
  };
  state.rec.forEach((r) => {
    if (r.type !== type) return;
    add(r.desc, r.cat, r.start);
    (r.versions || []).forEach((v) => add(v.desc, v.cat, v.from));
  });
  state.tx.forEach((t) => t.type === type && add(t.desc, t.cat, t.date));
  return map;
}

/** Novo lançamento (avulso ou conta fixa) e edição de lançamento. */
function openTxForm(tx, preset = {}) {
  const editing = !!tx;
  const type0 = tx?.type || preset.type || 'out';
  const t = tx || { type: type0, amount: 0, desc: '', cat: lastCat(type0), date: todayStr(), paid: !preset.repeat };
  const html = `<form id="txForm" autocomplete="off">
    ${typeSeg(t.type)}
    <label class="field"><span>Valor</span><input class="amount" name="amount" inputmode="decimal" placeholder="0,00" value="${moneyInput(t.amount)}" required></label>
    <label class="field"><span>Descrição</span><input name="desc" list="descList" value="${esc(t.desc)}" placeholder="Ex.: Mercado, Aluguel, Salário" required maxlength="80"></label>
    <datalist id="descList"></datalist>
    <label class="field"><span>Categoria</span><select name="cat">${catOptions(t.type, t.cat)}</select></label>
    <p class="hint cat-hint" id="catHint" hidden></p>
    ${editing ? '' : `<div class="field"><span>Repete</span>${segHTML('repeat', [['nao', 'Não repete'], ['mensal', 'Todo mês'], ['anual', 'Todo ano']], preset.repeat || 'nao')}</div>`}
    <div class="grid2">
      <label class="field"><span id="dateLbl">Data</span><input type="date" name="date" value="${t.date}" required></label>
      <label class="field" id="endField" hidden><span>Termina em (opcional)</span><input type="month" name="end"></label>
    </div>
    <p class="hint" id="repeatHint" hidden></p>
    <label class="check"><input type="checkbox" name="paid" ${t.paid !== false ? 'checked' : ''}><span id="paidLbl"></span></label>
    ${t.recId ? `<p class="hint">Pagamento da conta fixa de ${monthLabel(t.ref)}. Mudar este lançamento não muda a conta fixa. Excluir volta a conta para pendente.</p>` : ''}
    <button class="btn" type="submit" id="txSubmit">${editing ? 'Salvar alterações' : 'Adicionar'}</button>
    ${editing ? '<button class="btn danger" type="button" data-del>Excluir lançamento</button>' : ''}
  </form>`;
  openSheet(editing ? 'Editar lançamento' : preset.repeat ? 'Nova conta fixa' : 'Novo lançamento', html, (root) => {
    const f = $('#txForm', root);
    bindAmount(f.amount);
    const rep = () => (editing ? 'nao' : segVal(root, 'repeat'));
    const sync = () => {
      const r = rep(), type = segVal(root, 'type'), out = type === 'out';
      const d = f.date.value || todayStr();
      $('#dateLbl', root).textContent = r === 'nao' ? 'Data' : 'Primeiro vencimento';
      $('#endField', root).hidden = r === 'nao';
      $('#paidLbl', root).textContent = r === 'nao' ? (out ? 'Já foi pago' : 'Já foi recebido') : (out ? 'O primeiro já foi pago' : 'O primeiro já foi recebido');
      const hint = $('#repeatHint', root);
      hint.hidden = r === 'nao';
      if (r === 'mensal') hint.textContent = `Todo dia ${Number(d.slice(8))}, a partir de ${monthLabel(d.slice(0, 7))}. Meses anteriores não são afetados.`;
      if (r === 'anual') hint.textContent = `Todo ano em ${shortDate(d)}, a partir de ${d.slice(0, 4)}.`;
      $('#txSubmit', root).textContent = editing ? 'Salvar alterações' : r === 'nao' ? 'Adicionar' : 'Criar conta fixa';
    };
    // Sugestão de categoria: só em lançamento novo e só até a pessoa escolher a categoria na mão.
    let hist = descHistory(t.type);
    let catTouched = editing;
    const catHint = $('#catHint', root);
    const fillDescList = () => {
      $('#descList', root).innerHTML = [...hist.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 300)
        .map((h) => `<option value="${esc(h.desc)}"></option>`).join('');
    };
    const suggestCat = () => {
      if (catTouched) return;
      const h = hist.get(descKey(f.desc.value));
      const type = segVal(root, 'type');
      const ok = h && state.cats[type].includes(h.cat);
      if (ok) f.cat.value = h.cat;
      else if (!catHint.hidden) f.cat.value = lastCat(type); // a descrição mudou: desfaz a sugestão
      catHint.hidden = !ok;
      if (ok) catHint.textContent = `Mesma categoria da última vez que você lançou "${h.desc}".`;
    };
    fillDescList();
    f.desc.addEventListener('input', suggestCat);
    f.cat.addEventListener('change', () => { catTouched = true; catHint.hidden = true; });
    bindSeg(root, 'type', (type) => {
      f.cat.innerHTML = catOptions(type, lastCat(type));
      catTouched = editing; catHint.hidden = true;
      hist = descHistory(type); fillDescList(); suggestCat(); sync();
    });
    bindSeg(root, 'repeat', (r) => { if (r !== 'nao') f.paid.checked = false; sync(); });
    f.date.addEventListener('change', sync);
    sync();
    // Foco direto, ainda dentro do toque no "+": o iPhone só abre o teclado
    // se o foco acontecer no mesmo toque (com setTimeout ele ignora).
    if (!editing) f.amount.focus({ preventScroll: true });
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const amount = parseMoney(f.amount.value);
      if (!amount) { f.amount.focus(); toast('Informe um valor maior que zero'); return; }
      const type = segVal(root, 'type');
      const data = { type, amount, desc: f.desc.value.trim(), cat: f.cat.value, date: f.date.value, paid: f.paid.checked };
      state.settings.lastCat = { ...(state.settings.lastCat || {}), [type]: data.cat };
      const r = rep();
      if (editing) {
        Object.assign(tx, data);
        toast('Lançamento salvo');
      } else if (r !== 'nao') {
        const start = data.date.slice(0, 7);
        const end = f.end.value;
        if (end && (!YM_RE.test(end) || end < start)) { toast('O mês final deve ser igual ou depois do primeiro vencimento'); return; }
        const rec = { id: uid(), type, amount, desc: data.desc, cat: data.cat, freq: r, day: Number(data.date.slice(8)), month: Number(data.date.slice(5, 7)), start, end: end || '', skips: [], versions: [], overrides: {} };
        state.rec.push(rec);
        if (data.paid) state.tx.push({ id: uid(), type, amount, desc: data.desc, cat: data.cat, date: data.date, paid: true, recId: rec.id, ref: start });
        toast('Conta fixa criada');
      } else {
        state.tx.push({ id: uid(), ...data });
        toast('Lançamento adicionado');
      }
      save(); closeSheet();
      ui.ym = data.date.slice(0, 7);
      render();
    });
    const del = root.querySelector('[data-del]');
    del && del.addEventListener('click', () => {
      if (!confirm(`Excluir "${tx.desc}"?`)) return;
      state.tx = state.tx.filter((x) => x.id !== tx.id);
      save(); closeSheet(); render(); toast('Lançamento excluído');
    });
  });
}

/** Uma conta fixa num mês específico: ajustar valor/data, pagar ou pular. */
function openOccurrence(r, ym) {
  const o = occurrence(r, ym);
  const isOut = r.type === 'out';
  const html = `<form id="occForm" autocomplete="off">
    <p class="occ-head"><b>${esc(o.desc)}</b><br><span class="muted">${monthLabel(ym)}, conta fixa ${r.freq === 'anual' ? 'anual' : 'mensal'}${o.custom ? ', valor ajustado neste mês' : ''}</span></p>
    <label class="field"><span>Valor</span><input class="amount" name="amount" inputmode="decimal" value="${moneyInput(o.amount)}" required></label>
    <div class="grid2">
      <label class="field"><span>Vencimento</span><input type="date" name="date" value="${o.due}" min="${ym}-01" max="${ym}-${pad(daysInMonth(ym))}" required></label>
      <label class="field"><span>Categoria</span><select name="cat">${catOptions(r.type, o.cat)}</select></label>
    </div>
    <label class="field"><span>Descrição</span><input name="desc" value="${esc(o.desc)}" required maxlength="80"></label>
    <div class="field"><span>Aplicar a mudança</span>${segHTML('scope', [['one', 'Só neste mês'], ['next', 'Neste e nos próximos']], 'one')}</div>
    <p class="hint" id="scopeHint">Os outros meses continuam como estão.</p>
    <button class="btn" type="submit">Salvar</button>
    <div class="btn-row">
      <button class="btn ghost" type="button" data-pay>${isOut ? 'Pagar' : 'Receber'}</button>
      <button class="btn ghost" type="button" data-skip>Pular este mês</button>
    </div>
    ${o.custom ? '<button class="btn ghost" type="button" data-reset>Desfazer ajuste deste mês</button>' : ''}
    <button class="btn link-btn" type="button" data-series>Editar a conta fixa inteira</button>
  </form>`;
  openSheet(isOut ? 'Conta a pagar' : 'Valor a receber', html, (root) => {
    const f = $('#occForm', root);
    bindAmount(f.amount);
    bindSeg(root, 'scope', (s) => {
      $('#scopeHint', root).textContent = s === 'one'
        ? 'Os outros meses continuam como estão.'
        : `Vale de ${monthLabel(ym)} em diante. Os meses anteriores não mudam.`;
    });
    const readVals = () => {
      const amount = parseMoney(f.amount.value);
      if (!amount) { toast('Informe um valor maior que zero'); f.amount.focus(); return null; }
      if (!f.date.value.startsWith(ym)) { toast(`Escolha uma data em ${monthName(ym)}`); return null; }
      return { amount, day: Number(f.date.value.slice(8)), desc: f.desc.value.trim() || o.desc, cat: f.cat.value };
    };
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const vals = readVals(); if (!vals) return;
      if (segVal(root, 'scope') === 'next') {
        applySeriesChange(r, ym, vals);
        if (r.overrides) delete r.overrides[ym];
        toast(`Alterado de ${monthShort(ym)} em diante`);
      } else {
        setOverride(r, ym, vals);
        toast(`Alterado só em ${monthName(ym)}`);
      }
      save(); closeSheet(); render();
    });
    $('[data-pay]', root).addEventListener('click', () => {
      const vals = readVals(); if (!vals) return;
      openPay({ occ: { ...o, ...vals } });
    });
    $('[data-skip]', root).addEventListener('click', () => {
      r.skips = [...(r.skips || []), ym];
      save(); closeSheet(); render(); toast(`${o.desc} pulado em ${monthName(ym)}`);
    });
    const reset = root.querySelector('[data-reset]');
    reset && reset.addEventListener('click', () => {
      delete r.overrides[ym];
      save(); closeSheet(); render(); toast('Ajuste desfeito');
    });
    $('[data-series]', root).addEventListener('click', () => openRecForm(r));
  });
}

/** Editar a conta fixa inteira, a partir de um mês. */
function openRecForm(r) {
  const minFrom = r.start > currentYM() ? r.start : currentYM();
  const v = seriesAt(r, minFrom);
  const html = `<form id="recForm" autocomplete="off">
    <p class="occ-head muted">${r.type === 'out' ? 'Saída' : 'Entrada'} fixa desde ${monthLabel(r.start)}</p>
    <label class="field"><span>Valor</span><input class="amount" name="amount" inputmode="decimal" value="${moneyInput(v.amount)}" required></label>
    <label class="field"><span>Descrição</span><input name="desc" value="${esc(v.desc)}" required maxlength="80"></label>
    <label class="field"><span>Categoria</span><select name="cat">${catOptions(r.type, v.cat)}</select></label>
    <div class="field"><span>Repete</span>${segHTML('freq', [['mensal', 'Todo mês'], ['anual', 'Todo ano']], r.freq)}</div>
    <div class="grid2">
      <label class="field"><span>Dia do vencimento</span><input name="day" type="number" inputmode="numeric" min="1" max="31" value="${v.day}" required></label>
      <label class="field" id="monthField" ${r.freq === 'anual' ? '' : 'hidden'}><span>Mês</span><select name="month">${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${Number(r.month) === i + 1 ? 'selected' : ''}>${monthName(`2026-${pad(i + 1)}`)}</option>`).join('')}</select></label>
    </div>
    <div class="grid2">
      <label class="field"><span>Valer a partir de</span><input name="from" type="month" value="${minFrom}" min="${minFrom}" required></label>
      <label class="field"><span>Termina em (opcional)</span><input name="end" type="month" value="${r.end || ''}"></label>
    </div>
    <p class="hint">Valor, dia, descrição e categoria mudam a partir do mês escolhido. Os meses anteriores e os pagamentos já registrados não mudam.</p>
    <button class="btn" type="submit">Salvar alterações</button>
    <button class="btn danger" type="button" data-del>Excluir conta fixa</button>
  </form>`;
  openSheet('Editar conta fixa', html, (root) => {
    const f = $('#recForm', root);
    bindAmount(f.amount);
    bindSeg(root, 'freq', (fr) => { $('#monthField', root).hidden = fr !== 'anual'; });
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const amount = parseMoney(f.amount.value);
      const day = Math.min(31, Math.max(1, Number(f.day.value) || 1));
      const from = f.from.value, end = f.end.value;
      if (!amount) { toast('Informe um valor maior que zero'); f.amount.focus(); return; }
      if (!YM_RE.test(from) || from < minFrom) { toast(`Escolha ${monthLabel(minFrom)} ou depois`); return; }
      if (end && (!YM_RE.test(end) || end < r.start)) { toast('O mês final deve ser depois do início'); return; }
      r.freq = segVal(root, 'freq');
      r.month = Number(f.month.value);
      r.end = end || '';
      const vals = { amount, day, desc: f.desc.value.trim(), cat: f.cat.value };
      if (!sameVals(seriesAt(r, from), vals)) applySeriesChange(r, from, vals);
      save(); closeSheet(); render(); toast('Conta fixa salva');
    });
    $('[data-del]', root).addEventListener('click', () => {
      if (!confirm(`Excluir a conta fixa "${v.desc}"? Os pagamentos já registrados continuam nos lançamentos.\n\nPara só parar de cobrar, use "Termina em".`)) return;
      state.rec = state.rec.filter((x) => x.id !== r.id);
      state.tx.forEach((t) => { if (t.recId === r.id) { delete t.recId; delete t.ref; } });
      save(); closeSheet(); render(); toast('Conta fixa excluída');
    });
  });
}

/** Registrar pagamento/recebimento de uma conta fixa (occ) ou de um lançamento pendente (tx). */
function openPay({ occ, tx }) {
  const item = occ || tx;
  const isOut = item.type === 'out';
  const verb = isOut ? 'pago' : 'recebido';
  const due = occ ? occ.due : tx.date;
  const html = `<form id="payForm">
    <p class="occ-head"><b>${esc(item.desc)}</b><br><span class="muted">${occ ? `Vencimento ${shortDate(due)}, ${monthLabel(occ.ym)}` : `Data prevista ${shortDate(due)}`}</span></p>
    <label class="field"><span>Valor ${verb}</span><input class="amount" name="amount" inputmode="decimal" value="${moneyInput(item.amount)}" required></label>
    <label class="field"><span>Data do ${isOut ? 'pagamento' : 'recebimento'}</span><input type="date" name="date" value="${todayStr()}" required></label>
    <button class="btn" type="submit">Marcar como ${verb}</button>
  </form>`;
  openSheet(isOut ? 'Registrar pagamento' : 'Registrar recebimento', html, (root) => {
    const f = $('#payForm', root);
    bindAmount(f.amount);
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const amount = parseMoney(f.amount.value);
      if (!amount) { toast('Informe um valor maior que zero'); return; }
      if (occ) state.tx.push({ id: uid(), type: occ.type, amount, desc: occ.desc, cat: occ.cat, date: f.date.value, paid: true, recId: occ.rec.id, ref: occ.ym });
      else Object.assign(tx, { amount, date: f.date.value, paid: true });
      save(); closeSheet(); render(); toast(`Marcado como ${verb}`);
    });
  });
}

function openCategories(type = 'out') {
  const list = state.cats[type];
  const html = `
    ${segHTML('ctype', [['out', 'Saídas'], ['in', 'Entradas']], type)}
    <div class="list" style="margin-top:12px">${list.map((c, i) => {
      const n = catUsage(type, c);
      return `<div class="row cat-row">
        <button class="ico-btn" type="button" data-ico="${i}" aria-label="Trocar ícone de ${esc(c)}">${catIcon(type, c)}</button>
        <div class="row-main"><div class="row-title">${esc(c)}</div><div class="row-sub">${n ? `${n} ${n === 1 ? 'uso' : 'usos'}` : 'sem uso'}</div></div>
        <button class="mini-btn" type="button" data-ren="${i}">Renomear</button>
        <button class="mini-btn danger" type="button" data-rem="${i}" aria-label="Remover ${esc(c)}">Remover</button>
      </div>`;
    }).join('')}</div>
    <form id="catAdd" class="add-row" autocomplete="off">
      <input name="name" placeholder="Nova categoria" maxlength="30" required aria-label="Nome da nova categoria">
      <button class="btn small" type="submit">Adicionar</button>
    </form>
    <p class="hint">Toque no ícone para trocar. Renomear atualiza todos os lançamentos e contas fixas. Remover só tira a categoria da lista: o que já foi lançado com ela continua igual nos relatórios.</p>`;
  openSheet('Categorias', html, (root) => {
    bindSeg(root, 'ctype', (t) => openCategories(t));
    const exists = (name) => list.find((c) => c.toLowerCase() === name.toLowerCase());
    root.querySelectorAll('[data-ren]').forEach((b) => b.addEventListener('click', () => {
      const old = list[Number(b.dataset.ren)];
      const name = (prompt(`Novo nome para "${old}"`, old) || '').trim();
      if (!name || name === old) return;
      const dup = exists(name);
      if (dup && dup !== old && !confirm(`"${dup}" já existe. Juntar "${old}" com "${dup}"?`)) return;
      renameCat(type, old, dup && dup !== old ? dup : name);
      save(); render(); openCategories(type); toast('Categoria renomeada');
    }));
    root.querySelectorAll('[data-ico]').forEach((b) => b.addEventListener('click', () => openIconPicker(type, list[Number(b.dataset.ico)])));
    root.querySelectorAll('[data-rem]').forEach((b) => b.addEventListener('click', () => {
      const c = list[Number(b.dataset.rem)];
      if (list.length <= 1) { toast('Mantenha pelo menos uma categoria'); return; }
      const n = catUsage(type, c);
      if (!confirm(`Remover "${c}" da lista?${n ? `\n\nOs ${n} itens que já usam essa categoria continuam com ela.` : ''}`)) return;
      list.splice(list.indexOf(c), 1);
      save(); openCategories(type); toast('Categoria removida');
    }));
    $('#catAdd', root).addEventListener('submit', (e) => {
      e.preventDefault();
      const name = e.target.name.value.trim();
      if (!name) return;
      if (exists(name)) { toast(`"${exists(name)}" já existe`); return; }
      insertCat(list, name, null);
      save(); openCategories(type); toast('Categoria adicionada');
    });
  });
}

function openIconPicker(type, cat) {
  const cur = iconKey(type, cat);
  const html = `<div class="ico-grid" role="group" aria-label="Ícones">${Object.keys(ICONS).map((k) =>
    `<button type="button" class="ico-pick${k === cur ? ' on' : ''}" data-k="${k}" aria-pressed="${k === cur}" aria-label="${ICON_NAMES[k] || k}">${iconSVG(k, type)}</button>`).join('')}</div>
    <button class="btn ghost" type="button" id="icoBack">Voltar às categorias</button>`;
  openSheet(`Ícone de ${esc(cat)}`, html, (root) => {
    $('.ico-grid', root).addEventListener('click', (e) => {
      const b = e.target.closest('[data-k]');
      if (!b) return;
      state.icons[type][cat] = b.dataset.k;
      save(); render(); openCategories(type); toast('Ícone atualizado');
    });
    $('#icoBack', root).addEventListener('click', () => openCategories(type));
  });
}

function openSettings() {
  const s = state.settings;
  const html = `
    <label class="field"><span>Avisar contas que vencem nos próximos</span>
      <select name="remind" id="remindSel">${[1, 2, 3, 5, 7, 10, 15].map((n) => `<option value="${n}" ${Number(s.remindDays) === n ? 'selected' : ''}>${n} ${n === 1 ? 'dia' : 'dias'}</option>`).join('')}</select></label>

    <div class="settings-group">
      <h3>Categorias</h3>
      <button class="btn ghost" id="cats">Editar categorias</button>
    </div>

    <div class="settings-group">
      <h3>Seus dados</h3>
      <p class="hint" style="margin-top:0">Tudo fica guardado só neste aparelho, e remover o app da tela de início apaga os dados. Faça backup e escolha <b>Salvar em Arquivos</b> no iCloud Drive.</p>
      <p class="hint backup-age" id="backupAge">${backupAgeText()}</p>
      <button class="btn ghost" id="backup">Fazer backup</button>
      <button class="btn ghost" id="restore">Restaurar backup</button>
      <input type="file" id="restoreFile" accept="application/json,.json" hidden>
      <button class="btn ghost" id="csv">Exportar planilha (.csv)</button>
      <button class="btn danger" id="wipe">Apagar todos os dados</button>
    </div>
    <p class="hint" style="text-align:center;margin-top:18px">${state.tx.length} lançamentos e ${state.rec.length} contas fixas neste aparelho</p>`;
  openSheet('Ajustes', html, (root) => {
    $('#remindSel', root).addEventListener('change', (e) => { s.remindDays = Number(e.target.value); save(); render(); toast('Aviso atualizado'); });
    $('#cats', root).addEventListener('click', () => openCategories('out'));
    $('#backup', root).addEventListener('click', async () => {
      if (await doBackup()) $('#backupAge', root).textContent = backupAgeText();
    });
    $('#restore', root).addEventListener('click', () => $('#restoreFile', root).click());
    $('#restoreFile', root).addEventListener('change', async (e) => {
      const file = e.target.files[0]; if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        if (!Array.isArray(data.tx) || !Array.isArray(data.rec)) throw new Error('formato');
        if (!confirm(`Substituir os dados atuais por este backup (${data.tx.length} lançamentos, ${data.rec.length} contas fixas)?`)) return;
        state = normalize(data);
        // Os dados agora são iguais ao arquivo restaurado, que já é um backup.
        state.settings.lastBackup = state.settings.lastChange = Date.now();
        save({ quiet: true }); closeSheet(); render(); toast('Backup restaurado');
      } catch { toast('Este arquivo não é um backup do RadarFin'); }
    });
    $('#csv', root).addEventListener('click', exportCSV);
    $('#wipe', root).addEventListener('click', () => {
      if (!confirm('Apagar todos os lançamentos e contas fixas deste aparelho? Isso não pode ser desfeito.')) return;
      state = freshState(); save(); closeSheet(); render(); toast('Dados apagados');
    });
  });
}

/* ================= Exportações ================= */
const isTouch = () => matchMedia('(pointer: coarse)').matches;

// Devolve false se a pessoa cancelou o menu de compartilhar.
async function downloadFile(name, mime, content) {
  const file = new File([content], name, { type: mime });
  if (isTouch() && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return true;
}

function exportCSV() {
  const rows = [['Data', 'Tipo', 'Descrição', 'Categoria', 'Valor', 'Situação', 'Conta fixa']];
  const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
  [...state.tx].sort((a, b) => a.date.localeCompare(b.date)).forEach((t) => rows.push([
    shortDate(t.date) + '/' + t.date.slice(0, 4), t.type === 'in' ? 'Entrada' : 'Saída', t.desc, t.cat,
    ((t.type === 'in' ? 1 : -1) * t.amount / 100).toFixed(2).replace('.', ','), t.paid === false ? 'Pendente' : 'Pago', t.recId ? 'Sim' : 'Não',
  ]));
  downloadFile(`radarfin-${todayStr()}.csv`, 'text/csv', '\uFEFF' + rows.map((r) => r.map(q).join(';')).join('\r\n'));
}

function buildICS() {
  const days = Math.max(0, Number(state.settings.remindDays) || 0);
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const escI = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//RadarFin//PT-BR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:RadarFin'];
  for (const r of state.rec) {
    if (r.end && r.end < currentYM()) continue;
    // primeira ocorrência a partir do mês atual (ou do início, se for no futuro)
    let ym = r.start > currentYM() ? r.start : currentYM();
    for (let i = 0; i < 13 && !inSeries(r, ym); i++) ym = ymAdd(ym, 1);
    const v = seriesAt(r, ym);
    const firstDue = `${ym}-${pad(Math.min(v.day, daysInMonth(ym)))}`;
    const byDay = v.day >= 29 ? -1 : v.day; // dias 29 a 31 viram "último dia do mês"
    let rule = r.freq === 'anual' ? `RRULE:FREQ=YEARLY;BYMONTH=${r.month};BYMONTHDAY=${byDay}` : `RRULE:FREQ=MONTHLY;BYMONTHDAY=${byDay}`;
    if (r.end) rule += `;UNTIL=${r.end.replace('-', '')}${pad(daysInMonth(r.end))}`;
    const verb = r.type === 'out' ? 'Pagar' : 'Receber';
    lines.push('BEGIN:VEVENT', `UID:${r.id}@radarfin`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${firstDue.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${addDays(firstDue, 1).replace(/-/g, '')}`, rule,
      `SUMMARY:${escI(`${verb}: ${v.desc} (${fmt(v.amount)})`)}`, `DESCRIPTION:${escI(`${v.cat}. Lembrete criado pelo RadarFin.`)}`, 'TRANSP:TRANSPARENT');
    if (days > 0) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escI(`${v.desc} vence em ${days} ${days === 1 ? 'dia' : 'dias'}`)}`, `TRIGGER:-P${days - 1}DT15H`, 'END:VALARM');
    lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escI(`${v.desc} vence hoje`)}`, 'TRIGGER:PT9H', 'END:VALARM', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

function exportICS() {
  if (!state.rec.length) { toast('Cadastre uma conta fixa primeiro'); return; }
  const ics = buildICS();
  if (isTouch()) {
    // No iPhone, abrir o arquivo .ics mostra a tela "Adicionar ao Calendário".
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    window.open(url, '_blank') || (location.href = url);
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } else {
    downloadFile('radarfin-lembretes.ics', 'text/calendar', ics);
  }
}

async function shareReport() {
  const t = monthTotals(ui.ym);
  const text = `RadarFin, ${monthLabel(ui.ym)}\nEntradas: ${fmt(t.inc)}\nSaídas: ${fmt(t.out)}\nSaldo: ${fmt(t.bal)}${t.pendOut ? `\nAinda a pagar: ${fmt(t.pendOut)}` : ''}`;
  if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text); toast('Resumo copiado'); } catch { toast('Não foi possível copiar'); }
}

/* ================= Eventos ================= */
let toastTimer;
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

const recById = (id) => state.rec.find((r) => r.id === id);

view.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const act = b.dataset.act;
  if (act === 'pay') {
    if (b.dataset.rec) openPay({ occ: occurrence(recById(b.dataset.rec), b.dataset.ym) });
    else openPay({ tx: state.tx.find((t) => t.id === b.dataset.tx) });
  } else if (act === 'edit-tx') openTxForm(state.tx.find((t) => t.id === (b.dataset.id || b.dataset.tx)));
  else if (act === 'edit-occ') openOccurrence(recById(b.dataset.rec), b.dataset.ym);
  else if (act === 'unskip') {
    const r = recById(b.dataset.rec), ym = b.dataset.ym;
    if (!confirm(`Voltar a contar "${seriesAt(r, ym).desc}" em ${monthName(ym)}?`)) return;
    r.skips = (r.skips || []).filter((x) => x !== ym);
    save(); render(); toast('Conta de volta neste mês');
  } else if (act === 'edit-rec') openRecForm(recById(b.dataset.id));
  else if (act === 'new-tx') openTxForm();
  else if (act === 'new-rec') openTxForm(null, { repeat: 'mensal' });
  else if (act === 'filter') { ui.filter = b.dataset.v; render(); }
  else if (act === 'toggle-balance') { ui.showBalance = !ui.showBalance; render(); $('[data-act="toggle-balance"]')?.focus(); }
  else if (act === 'goto') { ui.tab = b.dataset.tab; render(); scrollTo(0, 0); }
  else if (act === 'ics') exportICS();
  else if (act === 'backup') doBackup();
  else if (act === 'share-report') shareReport();
});

document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => { ui.tab = b.dataset.tab; render(); scrollTo(0, 0); }));
$('#addBtn').addEventListener('click', () => (ui.tab === 'fixas' ? openTxForm(null, { repeat: 'mensal' }) : openTxForm()));
$('#prevMonth').addEventListener('click', () => { ui.ym = ymAdd(ui.ym, -1); render(); });
$('#nextMonth').addEventListener('click', () => { ui.ym = ymAdd(ui.ym, 1); render(); });
$('#monthLabel').addEventListener('click', () => { ui.ym = currentYM(); render(); });
$('#openSettings').addEventListener('click', openSettings);

// Ao voltar para o app (ex.: no dia seguinte), atualiza os vencimentos.
document.addEventListener('visibilitychange', () => { if (!document.hidden && !sheet.open) render(); });

save(); // grava a migração de dados, se houve
render();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW', e));
}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
