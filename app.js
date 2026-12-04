/* RadarFin — controle pessoal de finanças (PWA, dados salvos no próprio aparelho) */
'use strict';

/* ================= Dados ================= */
const KEY = 'radarfin-v1';
const DEFAULT_CATS = {
  out: ['Moradia', 'Contas da casa', 'Mercado', 'Alimentação', 'Transporte', 'Saúde', 'Educação', 'Lazer', 'Assinaturas', 'Cartão de crédito', 'Impostos e taxas', 'Outros'],
  in: ['Salário', 'Freelance', 'Rendimentos', 'Reembolso', 'Outros'],
};

function freshState() {
  return { version: 1, tx: [], rec: [], cats: structuredClone(DEFAULT_CATS), settings: { remindDays: 5 } };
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
function normalize(s) {
  const base = freshState();
  return {
    version: 1,
    tx: Array.isArray(s.tx) ? s.tx : [],
    rec: Array.isArray(s.rec) ? s.rec : [],
    cats: { out: s.cats?.out?.length ? s.cats.out : base.cats.out, in: s.cats?.in?.length ? s.cats.in : base.cats.in },
    settings: { ...base.settings, ...(s.settings || {}) },
  };
}
function save() {
  localStorage.setItem(KEY, JSON.stringify(state));
}

let state = load();

/* ================= Utilidades ================= */
const $ = (sel, el = document) => el.querySelector(sel);
const pad = (n) => String(n).padStart(2, '0');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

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
function monthShort(ym) { return toDate(ym + '-01').toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''); }
function dayLabel(ds) {
  const t = todayStr();
  if (ds === t) return 'hoje';
  if (ds === addDays(t, -1)) return 'ontem';
  return toDate(ds).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
}
const shortDate = (ds) => toDate(ds).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

const ui = { tab: 'inicio', ym: currentYM(), filter: 'all' };

/* ================= Regras: contas fixas ================= */
function occurs(r, ym) {
  if (ym < r.start) return false;
  if (r.end && ym > r.end) return false;
  if (r.freq === 'anual' && Number(ym.slice(5)) !== Number(r.month)) return false;
  if ((r.skips || []).includes(ym)) return false;
  return true;
}
const dueDate = (r, ym) => `${ym}-${pad(Math.min(r.day, daysInMonth(ym)))}`;
const paymentOf = (r, ym) => state.tx.find((t) => t.recId === r.id && t.ref === ym);

function occurrences(ym) {
  return state.rec.filter((r) => occurs(r, ym)).map((r) => ({ rec: r, ym, due: dueDate(r, ym), paid: paymentOf(r, ym) }));
}

/** Contas vencidas ou vencendo até hoje + N dias (fixas não pagas e lançamentos pendentes). */
function upcoming() {
  const today = todayStr();
  const horizon = addDays(today, Number(state.settings.remindDays) || 0);
  const items = [];
  const cur = currentYM();
  for (let i = -12; i <= 1; i++) {
    const ym = ymAdd(cur, i);
    for (const o of occurrences(ym)) {
      if (!o.paid && o.due <= horizon) {
        items.push({ kind: 'rec', date: o.due, desc: o.rec.desc, amount: o.rec.amount, type: o.rec.type, cat: o.rec.cat, rec: o.rec, ym });
      }
    }
  }
  for (const t of state.tx) {
    if (t.paid === false && t.date <= horizon) items.push({ kind: 'tx', date: t.date, desc: t.desc, amount: t.amount, type: t.type, cat: t.cat, tx: t });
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
    o.rec.type === 'in' ? (pendIn += o.rec.amount) : (pendOut += o.rec.amount);
  }
  return { inc, out, bal: inc - out, pendIn, pendOut, forecast: inc - out + pendIn - pendOut };
}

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
  const key = it.kind === 'rec' ? `data-rec="${it.rec.id}" data-ym="${it.ym}"` : `data-tx="${it.tx.id}"`;
  return `<div class="row">
    ${stampHTML(it.date, n.cls)}
    <div class="row-main">
      <div class="row-title">${esc(it.desc)}</div>
      <div class="row-sub"><span class="due-note ${n.cls}">${n.text}</span></div>
    </div>
    <div class="pay-col">
      <span class="row-amount ${it.type}">${fmt(it.amount)}</span>
      <button class="pay-btn" data-act="pay" ${key}>${it.type === 'out' ? 'Pagar' : 'Receber'}</button>
    </div>
  </div>`;
}

function txRow(t) {
  const sub = [t.cat, t.recId ? 'conta fixa' : ''].filter(Boolean).join(', ');
  return `<button class="row" data-act="edit-tx" data-id="${t.id}">
    <span class="dot ${t.type}"></span>
    <div class="row-main">
      <div class="row-title">${esc(t.desc)}${t.paid === false ? '<span class="tag-pend">pendente</span>' : ''}</div>
      <div class="row-sub">${esc(sub)}</div>
    </div>
    <span class="row-amount ${t.type}">${fmtSigned(t.amount, t.type)}</span>
  </button>`;
}

function txOfMonth(ym) {
  return state.tx.filter((t) => t.date.startsWith(ym)).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}

function renderInicio() {
  const tot = monthTotals(ui.ym);
  const isCurrent = ui.ym === currentYM();
  const sum = tot.inc + tot.out;
  const pIn = sum ? tot.inc / sum : 0.5, pOut = sum ? tot.out / sum : 0.5;
  const up = upcoming();
  const days = Number(state.settings.remindDays) || 0;
  const recent = txOfMonth(ui.ym).slice(0, 6);

  let forecast = '';
  if (tot.pendIn || tot.pendOut) {
    const parts = [];
    if (tot.pendOut) parts.push(`faltam ${fmt(tot.pendOut)} a pagar`);
    if (tot.pendIn) parts.push(`${fmt(tot.pendIn)} a receber`);
    forecast = `<p class="forecast">Previsto no fim do mês: <b>${fmt(tot.forecast)}</b><br>${parts.join(' e ')}</p>`;
  }

  return `
  <section class="balance" aria-label="Saldo do mês">
    <p class="balance-label">Saldo ${isCurrent ? 'deste mês' : 'do mês'}</p>
    <p class="balance-value num ${tot.bal < 0 ? 'out' : ''}">${fmt(tot.bal)}</p>
    <div class="split" role="img" aria-label="Entradas ${fmt(tot.inc)}, saídas ${fmt(tot.out)}">
      <span class="s-in" style="flex-grow:${sum ? pIn : 1}"></span><span class="s-out" style="flex-grow:${sum ? pOut : 1}"></span>
    </div>
    <div class="split-legend">
      <div class="in">Entradas<b>${fmt(tot.inc)}</b></div>
      <div class="out right">Saídas<b>${fmt(tot.out)}</b></div>
    </div>
    ${forecast}
  </section>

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
      : `<div class="empty">Nenhum lançamento em ${monthLabel(ui.ym).split(' ')[0]}.<br><button class="btn small" data-act="new-tx">Adicionar lançamento</button></div>`}
  </section>`;
}

function renderLancamentos() {
  const all = txOfMonth(ui.ym);
  const list = ui.filter === 'all' ? all : all.filter((t) => t.type === ui.filter);
  const seg = `<div class="seg" role="group" aria-label="Filtrar">
    ${[['all', 'Todos'], ['in', 'Entradas'], ['out', 'Saídas']].map(([v, l]) => `<button data-act="filter" data-v="${v}" class="${ui.filter === v ? 'on' : ''}" aria-pressed="${ui.filter === v}">${l}</button>`).join('')}
  </div>`;
  if (!list.length) {
    return `${seg}<div class="empty" style="margin-top:16px">Nenhum lançamento ${ui.filter === 'in' ? 'de entrada ' : ui.filter === 'out' ? 'de saída ' : ''}em ${monthLabel(ui.ym).split(' ')[0]}.<br><button class="btn small" data-act="new-tx">Adicionar lançamento</button></div>`;
  }
  const groups = new Map();
  for (const t of list) { if (!groups.has(t.date)) groups.set(t.date, []); groups.get(t.date).push(t); }
  let html = seg;
  for (const [date, items] of groups) {
    html += `<h3 class="day-head">${dayLabel(date)}</h3><div class="list">${items.map(txRow).join('')}</div>`;
  }
  const s = list.reduce((a, t) => { if (t.paid !== false) a[t.type] += t.amount; return a; }, { in: 0, out: 0 });
  html += `<div class="totals-line"><span>${list.length} ${list.length === 1 ? 'lançamento' : 'lançamentos'}</span><span>`;
  if (ui.filter !== 'out') html += `<b class="in">${fmt(s.in)}</b> `;
  if (ui.filter !== 'in') html += `<b class="out">${fmt(s.out)}</b>`;
  html += `</span></div>`;
  return html;
}

function recSub(r) {
  const when = r.freq === 'anual' ? `Todo ${pad(r.day)}/${pad(r.month)}` : `Todo dia ${r.day}`;
  return `${when}, ${r.cat}`;
}

function renderFixas() {
  const recs = [...state.rec].sort((a, b) => a.day - b.day || a.desc.localeCompare(b.desc));
  if (!recs.length) {
    return `<div class="empty" style="margin-top:16px">Contas fixas são as que se repetem: aluguel, condomínio, luz, internet, salário.<br>Cadastre uma vez e o RadarFin lembra você antes de cada vencimento.<br><button class="btn small" data-act="new-rec">Nova conta fixa</button></div>`;
  }
  const monthly = recs.filter((r) => r.freq === 'mensal' && (!r.end || r.end >= currentYM()));
  const mOut = monthly.filter((r) => r.type === 'out').reduce((a, r) => a + r.amount, 0);
  const mIn = monthly.filter((r) => r.type === 'in').reduce((a, r) => a + r.amount, 0);
  const rows = recs.map((r) => {
    const active = occurs(r, ui.ym);
    const paid = active && paymentOf(r, ui.ym);
    const status = !active ? 'fora deste mês' : paid ? (r.type === 'out' ? 'pago' : 'recebido') : 'pendente';
    const due = active ? dueDate(r, ui.ym) : `${ui.ym}-${pad(Math.min(r.day, daysInMonth(ui.ym)))}`;
    return `<button class="row" data-act="edit-rec" data-id="${r.id}">
      ${stampHTML(due, paid ? 'paid' : '')}
      <div class="row-main">
        <div class="row-title">${esc(r.desc)}</div>
        <div class="row-sub">${esc(recSub(r))}</div>
      </div>
      <span class="row-amount ${r.type}">${fmt(r.amount)}<small>${status}</small></span>
    </button>`;
  }).join('');
  return `
    <div class="section-head" style="margin-top:8px"><h2>Contas fixas</h2><button class="link" data-act="new-rec">Nova</button></div>
    <div class="list">${rows}</div>
    <div class="totals-line"><span>Por mês</span><span><b class="in">${fmt(mIn)}</b> <b class="out">${fmt(mOut)}</b></span></div>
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
    <div class="sheet-head"><h2>${title}</h2><button class="x" data-close>Fechar</button></div>${html}`;
  if (!sheet.open) sheet.showModal();
  sheetBody.scrollTop = 0;
  onMount && onMount(sheetBody);
}
function closeSheet() { sheet.close(); }
sheet.addEventListener('click', (e) => {
  if (e.target === sheet || e.target.closest('[data-close]')) closeSheet();
});

function typeSeg(type) {
  return `<div class="seg type" role="group" aria-label="Tipo">
    <button type="button" data-v="out" class="${type === 'out' ? 'on' : ''}">Saída</button>
    <button type="button" data-v="in" class="${type === 'in' ? 'on' : ''}">Entrada</button>
  </div>`;
}
function catOptions(type, selected) {
  const list = state.cats[type];
  const opts = selected && !list.includes(selected) ? [...list, selected] : list;
  return opts.map((c) => `<option ${c === selected ? 'selected' : ''}>${esc(c)}</option>`).join('');
}
function bindTypeSeg(root, onChange) {
  root.querySelectorAll('.seg.type button').forEach((b) => b.addEventListener('click', () => {
    root.querySelectorAll('.seg.type button').forEach((x) => x.classList.toggle('on', x === b));
    onChange(b.dataset.v);
  }));
}
function bindAmount(input) {
  input.addEventListener('blur', () => { const v = parseMoney(input.value); if (v) input.value = moneyInput(v); });
}
const currentType = (root) => root.querySelector('.seg.type button.on').dataset.v;

function openTxForm(tx) {
  const editing = !!tx;
  const lastCat = (type) => (state.cats[type].includes(state.settings.lastCat?.[type]) ? state.settings.lastCat[type] : state.cats[type][0]);
  const t = tx || { type: 'out', amount: 0, desc: '', cat: lastCat('out'), date: todayStr(), paid: true };
  const html = `<form id="txForm" autocomplete="off">
    ${typeSeg(t.type)}
    <label class="field"><span>Valor</span><input class="amount" name="amount" inputmode="decimal" placeholder="0,00" value="${moneyInput(t.amount)}" required></label>
    <label class="field"><span>Descrição</span><input name="desc" value="${esc(t.desc)}" placeholder="Ex.: Mercado, Uber, Salário" required maxlength="80"></label>
    <div class="grid2">
      <label class="field"><span>Categoria</span><select name="cat">${catOptions(t.type, t.cat)}</select></label>
      <label class="field"><span>Data</span><input type="date" name="date" value="${t.date}" required></label>
    </div>
    <label class="check"><input type="checkbox" name="paid" ${t.paid !== false ? 'checked' : ''}><span id="paidLbl">${t.type === 'out' ? 'Já foi pago' : 'Já foi recebido'}</span></label>
    ${editing ? '' : `<label class="check"><input type="checkbox" name="repeat"><span>Repetir todo mês (vira conta fixa)</span></label>`}
    ${t.recId ? `<p class="hint">Pagamento da conta fixa de ${monthLabel(t.ref)}. Excluir este lançamento volta a conta para pendente.</p>` : ''}
    <button class="btn" type="submit">${editing ? 'Salvar alterações' : 'Adicionar'}</button>
    ${editing ? '<button class="btn danger" type="button" data-del>Excluir lançamento</button>' : ''}
  </form>`;
  openSheet(editing ? 'Editar lançamento' : 'Novo lançamento', html, (root) => {
    const f = $('#txForm', root);
    bindAmount(f.amount);
    bindTypeSeg(root, (type) => {
      f.cat.innerHTML = catOptions(type, lastCat(type));
      $('#paidLbl', root).textContent = type === 'out' ? 'Já foi pago' : 'Já foi recebido';
    });
    if (!editing) setTimeout(() => f.amount.focus(), 250);
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const amount = parseMoney(f.amount.value);
      if (!amount) { f.amount.focus(); toast('Informe um valor maior que zero'); return; }
      const data = { type: currentType(root), amount, desc: f.desc.value.trim(), cat: f.cat.value, date: f.date.value, paid: f.paid.checked };
      state.settings.lastCat = { ...(state.settings.lastCat || {}), [data.type]: data.cat };
      if (editing) {
        Object.assign(tx, data);
        toast('Lançamento salvo');
      } else if (f.repeat.checked) {
        const r = { id: uid(), type: data.type, amount, desc: data.desc, cat: data.cat, freq: 'mensal', day: Number(data.date.slice(8)), month: Number(data.date.slice(5, 7)), start: data.date.slice(0, 7), end: '', skips: [] };
        state.rec.push(r);
        if (data.paid) state.tx.push({ id: uid(), ...data, paid: true, recId: r.id, ref: r.start });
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

function openRecForm(rec) {
  const editing = !!rec;
  const r = rec || { type: 'out', amount: 0, desc: '', cat: state.cats.out[0], freq: 'mensal', day: Number(todayStr().slice(8)), month: Number(todayStr().slice(5, 7)), start: currentYM(), end: '' };
  const html = `<form id="recForm" autocomplete="off">
    ${typeSeg(r.type)}
    <label class="field"><span>Valor previsto</span><input class="amount" name="amount" inputmode="decimal" placeholder="0,00" value="${moneyInput(r.amount)}" required></label>
    <label class="field"><span>Descrição</span><input name="desc" value="${esc(r.desc)}" placeholder="Ex.: Aluguel, Luz, Internet, Salário" required maxlength="80"></label>
    <label class="field"><span>Categoria</span><select name="cat">${catOptions(r.type, r.cat)}</select></label>
    <div class="grid2">
      <label class="field"><span>Repete</span><select name="freq"><option value="mensal" ${r.freq === 'mensal' ? 'selected' : ''}>Todo mês</option><option value="anual" ${r.freq === 'anual' ? 'selected' : ''}>Todo ano</option></select></label>
      <label class="field"><span>Dia do vencimento</span><input name="day" type="number" inputmode="numeric" min="1" max="31" value="${r.day}" required></label>
    </div>
    <label class="field" id="monthField" ${r.freq === 'anual' ? '' : 'hidden'}><span>Mês</span><select name="month">${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${Number(r.month) === i + 1 ? 'selected' : ''}>${toDate(`2026-${pad(i + 1)}-01`).toLocaleDateString('pt-BR', { month: 'long' })}</option>`).join('')}</select></label>
    <div class="grid2">
      <label class="field"><span>Começa em</span><input name="start" type="month" value="${r.start}" required></label>
      <label class="field"><span>Termina em (opcional)</span><input name="end" type="month" value="${r.end || ''}"></label>
    </div>
    <p class="hint">Se o valor variar (como a conta de luz), ajuste na hora de marcar como paga.</p>
    <button class="btn" type="submit">${editing ? 'Salvar alterações' : 'Criar conta fixa'}</button>
    ${editing ? '<button class="btn danger" type="button" data-del>Excluir conta fixa</button>' : ''}
  </form>`;
  openSheet(editing ? 'Editar conta fixa' : 'Nova conta fixa', html, (root) => {
    const f = $('#recForm', root);
    bindAmount(f.amount);
    bindTypeSeg(root, (type) => { f.cat.innerHTML = catOptions(type); });
    f.freq.addEventListener('change', () => { $('#monthField', root).hidden = f.freq.value !== 'anual'; });
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const amount = parseMoney(f.amount.value);
      const day = Math.min(31, Math.max(1, Number(f.day.value) || 1));
      const ymRe = /^\d{4}-\d{2}$/;
      if (!amount) { toast('Informe um valor maior que zero'); f.amount.focus(); return; }
      if (!ymRe.test(f.start.value)) { toast('Informe o mês de início'); return; }
      if (f.end.value && (!ymRe.test(f.end.value) || f.end.value < f.start.value)) { toast('O mês final deve ser depois do início'); return; }
      const data = { type: currentType(root), amount, desc: f.desc.value.trim(), cat: f.cat.value, freq: f.freq.value, day, month: Number(f.month.value), start: f.start.value, end: f.end.value || '' };
      if (editing) { Object.assign(rec, data); toast('Conta fixa salva'); }
      else { state.rec.push({ id: uid(), skips: [], ...data }); toast('Conta fixa criada'); }
      save(); closeSheet(); render();
    });
    const del = root.querySelector('[data-del]');
    del && del.addEventListener('click', () => {
      if (!confirm(`Excluir a conta fixa "${rec.desc}"? Os pagamentos já registrados continuam nos lançamentos.`)) return;
      state.rec = state.rec.filter((x) => x.id !== rec.id);
      state.tx.forEach((t) => { if (t.recId === rec.id) { delete t.recId; delete t.ref; } });
      save(); closeSheet(); render(); toast('Conta fixa excluída');
    });
  });
}

function openPay({ rec, ym, tx }) {
  const item = rec || tx;
  const isOut = item.type === 'out';
  const verb = isOut ? 'pago' : 'recebido';
  const due = rec ? dueDate(rec, ym) : tx.date;
  const html = `<form id="payForm">
    <p style="margin:0 2px"><b>${esc(item.desc)}</b><br><span class="muted">${rec ? `Vencimento ${shortDate(due)}, ${monthLabel(ym)}` : `Data prevista ${shortDate(due)}`}</span></p>
    <label class="field"><span>Valor ${verb}</span><input class="amount" name="amount" inputmode="decimal" value="${moneyInput(item.amount)}" required></label>
    <label class="field"><span>Data do ${isOut ? 'pagamento' : 'recebimento'}</span><input type="date" name="date" value="${todayStr()}" required></label>
    <button class="btn" type="submit">Marcar como ${verb}</button>
    ${rec ? '<button class="btn ghost" type="button" data-skip>Pular este mês</button>' : ''}
  </form>`;
  openSheet(isOut ? 'Registrar pagamento' : 'Registrar recebimento', html, (root) => {
    const f = $('#payForm', root);
    bindAmount(f.amount);
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const amount = parseMoney(f.amount.value);
      if (!amount) { toast('Informe um valor maior que zero'); return; }
      if (rec) state.tx.push({ id: uid(), type: rec.type, amount, desc: rec.desc, cat: rec.cat, date: f.date.value, paid: true, recId: rec.id, ref: ym });
      else Object.assign(tx, { amount, date: f.date.value, paid: true });
      save(); closeSheet(); render(); toast(`Marcado como ${verb}`);
    });
    const skip = root.querySelector('[data-skip]');
    skip && skip.addEventListener('click', () => {
      rec.skips = [...(rec.skips || []), ym];
      save(); closeSheet(); render(); toast(`${rec.desc} pulado em ${monthShort(ym)}`);
    });
  });
}

function openSettings() {
  const s = state.settings;
  const html = `
    <label class="field"><span>Avisar contas que vencem nos próximos</span>
      <select name="remind" id="remindSel">${[1, 2, 3, 5, 7, 10, 15].map((n) => `<option value="${n}" ${Number(s.remindDays) === n ? 'selected' : ''}>${n} ${n === 1 ? 'dia' : 'dias'}</option>`).join('')}</select></label>

    <div class="settings-group">
      <h3>Categorias</h3>
      <label class="field" style="margin-top:0"><span>Saídas (uma por linha)</span><textarea id="catOut">${esc(state.cats.out.join('\n'))}</textarea></label>
      <label class="field"><span>Entradas (uma por linha)</span><textarea id="catIn" style="min-height:90px">${esc(state.cats.in.join('\n'))}</textarea></label>
      <button class="btn" id="saveCats">Salvar categorias</button>
    </div>

    <div class="settings-group">
      <h3>Seus dados</h3>
      <p class="hint" style="margin-top:0">Tudo fica guardado só neste aparelho. Faça um backup de vez em quando e guarde no iCloud Drive.</p>
      <button class="btn ghost" id="backup">Fazer backup (arquivo .json)</button>
      <button class="btn ghost" id="restore">Restaurar backup</button>
      <input type="file" id="restoreFile" accept="application/json,.json" hidden>
      <button class="btn ghost" id="csv">Exportar planilha (.csv)</button>
      <button class="btn danger" id="wipe">Apagar todos os dados</button>
    </div>
    <p class="hint" style="text-align:center;margin-top:18px">RadarFin ${state.tx.length} lançamentos, ${state.rec.length} contas fixas</p>`;
  openSheet('Ajustes', html, (root) => {
    $('#remindSel', root).addEventListener('change', (e) => { s.remindDays = Number(e.target.value); save(); render(); toast('Aviso atualizado'); });
    $('#saveCats', root).addEventListener('click', () => {
      const clean = (v) => [...new Set(v.split('\n').map((x) => x.trim()).filter(Boolean))];
      const out = clean($('#catOut', root).value), inc = clean($('#catIn', root).value);
      if (!out.length || !inc.length) { toast('Mantenha pelo menos uma categoria em cada lista'); return; }
      state.cats = { out, in: inc }; save(); toast('Categorias salvas');
    });
    $('#backup', root).addEventListener('click', () => {
      downloadFile(`radarfin-backup-${todayStr()}.json`, 'application/json', JSON.stringify(state, null, 2));
    });
    $('#restore', root).addEventListener('click', () => $('#restoreFile', root).click());
    $('#restoreFile', root).addEventListener('change', async (e) => {
      const file = e.target.files[0]; if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        if (!Array.isArray(data.tx) || !Array.isArray(data.rec)) throw new Error('formato');
        if (!confirm(`Substituir os dados atuais por este backup (${data.tx.length} lançamentos, ${data.rec.length} contas fixas)?`)) return;
        state = normalize(data); save(); closeSheet(); render(); toast('Backup restaurado');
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

async function downloadFile(name, mime, content) {
  const file = new File([content], name, { type: mime });
  if (isTouch() && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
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
    for (let i = 0; i < 13 && !(r.freq === 'mensal' || Number(ym.slice(5)) === Number(r.month)); i++) ym = ymAdd(ym, 1);
    const first = dueDate(r, ym).replace(/-/g, '');
    const next = addDays(dueDate(r, ym), 1).replace(/-/g, '');
    const byDay = r.day >= 29 ? -1 : r.day; // dias 29 a 31 viram "último dia do mês"
    let rule = r.freq === 'anual' ? `RRULE:FREQ=YEARLY;BYMONTH=${r.month};BYMONTHDAY=${byDay}` : `RRULE:FREQ=MONTHLY;BYMONTHDAY=${byDay}`;
    if (r.end) rule += `;UNTIL=${dueDate(r, r.end).replace(/-/g, '')}`;
    const verb = r.type === 'out' ? 'Pagar' : 'Receber';
    lines.push('BEGIN:VEVENT', `UID:${r.id}@radarfin`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${first}`, `DTEND;VALUE=DATE:${next}`, rule,
      `SUMMARY:${escI(`${verb}: ${r.desc} (${fmt(r.amount)})`)}`, `DESCRIPTION:${escI(`${r.cat}. Lembrete criado pelo RadarFin.`)}`, 'TRANSP:TRANSPARENT');
    if (days > 0) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escI(`${r.desc} vence em ${days} ${days === 1 ? 'dia' : 'dias'}`)}`, `TRIGGER:-P${days - 1}DT15H`, 'END:VALARM');
    lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escI(`${r.desc} vence hoje`)}`, 'TRIGGER:PT9H', 'END:VALARM', 'END:VEVENT');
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

view.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const act = b.dataset.act;
  if (act === 'pay') {
    if (b.dataset.rec) openPay({ rec: state.rec.find((r) => r.id === b.dataset.rec), ym: b.dataset.ym });
    else openPay({ tx: state.tx.find((t) => t.id === b.dataset.tx) });
  } else if (act === 'edit-tx') openTxForm(state.tx.find((t) => t.id === b.dataset.id));
  else if (act === 'edit-rec') openRecForm(state.rec.find((r) => r.id === b.dataset.id));
  else if (act === 'new-tx') openTxForm();
  else if (act === 'new-rec') openRecForm();
  else if (act === 'filter') { ui.filter = b.dataset.v; render(); }
  else if (act === 'goto') { ui.tab = b.dataset.tab; render(); scrollTo(0, 0); }
  else if (act === 'ics') exportICS();
  else if (act === 'share-report') shareReport();
});

document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => { ui.tab = b.dataset.tab; render(); scrollTo(0, 0); }));
$('#addBtn').addEventListener('click', () => (ui.tab === 'fixas' ? openRecForm() : openTxForm()));
$('#prevMonth').addEventListener('click', () => { ui.ym = ymAdd(ui.ym, -1); render(); });
$('#nextMonth').addEventListener('click', () => { ui.ym = ymAdd(ui.ym, 1); render(); });
$('#monthLabel').addEventListener('click', () => { ui.ym = currentYM(); render(); });
$('#openSettings').addEventListener('click', openSettings);

// Ao voltar para o app (ex.: no dia seguinte), atualiza os vencimentos.
document.addEventListener('visibilitychange', () => { if (!document.hidden && !sheet.open) render(); });

render();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW', e));
}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
