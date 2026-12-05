/* FitForge core: state, storage, helpers, icons, calculations and small UI components. */
import { EXERCISES, PROGRAMS, RECIPES, FOODS } from './data.js';

export const KEY = 'fitforge:v1';
const defaults = () => ({
  profile: null,
  settings: { theme: 'dark' },
  days: {},          // 'YYYY-MM-DD' -> { foods: [], water: 0, habits: {} }
  weights: [],       // { date, kg }
  measures: [],      // { date, waist, chest, arm, hips, thigh, neck }
  workouts: [],      // finished sessions
  program: { id: null, next: 0 },
  active: null,      // in-progress workout session
  favorites: [],     // recipe ids
  plans: {},         // date -> meal plan
  timer: null,       // { end, total }
});

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    const s = Object.assign(defaults(), raw);
    s.settings = Object.assign(defaults().settings, raw.settings || {});
    return s;
  } catch (e) { return defaults(); }
}
export let S = load();
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { toast('Could not save — your browser storage may be full.'); }
}
export function replaceState(next) { S = Object.assign(defaults(), next); save(); }
export function resetState() { S = defaults(); save(); }

/* ---------- helpers ---------- */
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
export const r1 = (n) => Math.round(n * 10) / 10;
export const r0 = (n) => Math.round(n);
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export function dkey(d = new Date()) {
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
export const todayKey = () => dkey();
export function parseKey(k) { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); }
export function addDays(k, n) { const d = parseKey(k); d.setDate(d.getDate() + n); return dkey(d); }
export function daysBetween(a, b) { return Math.round((parseKey(b) - parseKey(a)) / 86400000); }
export function fmtDate(k, opts = { day: 'numeric', month: 'short' }) { return parseKey(k).toLocaleDateString('en-IN', opts); }
export function fmtDur(sec) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
export function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Late night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export const exById = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));
export const recipeById = Object.fromEntries(RECIPES.map((r) => [r.id, r]));
export const programById = Object.fromEntries(PROGRAMS.map((p) => [p.id, p]));

/* ---------- toast & modal ---------- */
let toastT;
export function toast(msg) {
  const el = $('#toast'); if (!el) return;
  el.textContent = msg; el.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 2600);
}
let lastFocus = null;
export function openModal(title, body) {
  const m = $('#modal'); lastFocus = document.activeElement;
  m.innerHTML = `<div class="modal-head"><h2 id="modal-title">${esc(title)}</h2>
    <button class="icon-btn" type="button" data-act="close-modal" aria-label="Close">${icon('x')}</button></div>
    <div class="modal-body">${body}</div>`;
  if (!m.open) m.showModal();
  const first = m.querySelector('.modal-body input, .modal-body select, .modal-body button');
  if (first) first.focus();
}
export function closeModal() {
  const m = $('#modal'); if (m.open) m.close();
  if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
}
let confirmCb = null;
export function confirmModal(title, text, yesLabel, cb, danger = false) {
  confirmCb = cb;
  openModal(title, `<p class="muted">${esc(text)}</p>
    <div class="row" style="justify-content:flex-end;margin-top:18px">
      <button class="btn ghost" type="button" data-act="close-modal">Cancel</button>
      <button class="btn ${danger ? 'danger' : ''}" type="button" data-act="confirm-yes">${esc(yesLabel)}</button></div>`);
}
export function runConfirm() { const cb = confirmCb; confirmCb = null; closeModal(); if (cb) cb(); }

/* ---------- icons ---------- */
const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-6h4v6"/>',
  dumbbell: '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>',
  bowl: '<path d="M3 11h18a9 9 0 0 1-18 0Z"/><path d="M8 7.5c0-1.5 1-2 1-3.5M12 7.5c0-1.5 1-2 1-3.5M16 7.5c0-1.5 1-2 1-3.5"/>',
  chart: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  theme: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  settings: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  heart: '<path d="M12 20s-7-4.4-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.6-9 9-9 9Z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  flame: '<path d="M12 22c4 0 7-2.7 7-7 0-4-3-6-4-10-2 1.5-3 3.5-3 6-1-1-2-2-2-4-2 2-5 4.5-5 8 0 4.3 3 7 7 7Z"/>',
  drop: '<path d="M12 3s7 7.5 7 12a7 7 0 0 1-14 0c0-4.5 7-12 7-12Z"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/>',
  walk: '<circle cx="13" cy="4" r="2"/><path d="m9 21 3-7 3 3v5M7 12l3-4 4 1 2 4 3 1"/>',
  leaf: '<path d="M5 19c0-9 6-14 15-14 0 9-5 15-14 15"/><path d="M5 19 13 11"/>',
  trend: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  pill: '<rect x="2.5" y="8.5" width="19" height="7" rx="3.5" transform="rotate(-45 12 12)"/><path d="m9.5 9.5 5 5"/>',
  shield: '<path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6Z"/><path d="m9 12 2 2 4-4"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2Z"/><path d="M4 19V5"/>',
  play: '<path d="M7 4v16l13-8Z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  back: '<path d="m15 6-6 6 6 6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0Z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M10 14h4l1 6H9Z"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/>',
  download: '<path d="M12 4v11m-4-4 4 4 4-4M5 20h14"/>',
  upload: '<path d="M12 16V5m-4 4 4-4 4 4M5 20h14"/>',
  ruler: '<rect x="2" y="8" width="20" height="8" rx="2"/><path d="M6 8v3M10 8v4M14 8v3M18 8v4"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7Z"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.5 12h11L21 7H6.2"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
};
export function icon(name, cls = 'icon') { return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name] || ''}</svg>`; }
export function hydrateIcons(root = document) { $$('[data-icon]', root).forEach((el) => { el.outerHTML = icon(el.dataset.icon); }); }

/* ---------- calculations ---------- */
export const ACTIVITY = {
  sedentary: { f: 1.2, label: 'Desk job, little exercise' },
  light: { f: 1.375, label: 'Light: 1–3 workouts / week' },
  moderate: { f: 1.55, label: 'Moderate: 3–5 workouts / week' },
  active: { f: 1.725, label: 'Very active: 6–7 hard sessions / week' },
};
export const GOALS = {
  cut: { adj: -0.17, label: 'Lose fat & get ripped', short: 'Fat loss' },
  recomp: { adj: -0.08, label: 'Recomp: lose fat, build muscle slowly', short: 'Recomp' },
  bulk: { adj: 0.1, label: 'Build muscle (lean bulk)', short: 'Muscle gain' },
};
export function bmrOf(p) { return 10 * p.weight + 6.25 * p.height - 5 * p.age + (p.sex === 'female' ? -161 : 5); }
export function targetsFor(p) {
  const bmr = bmrOf(p);
  const tdee = bmr * (ACTIVITY[p.activity] || ACTIVITY.moderate).f;
  const goal = GOALS[p.goal] || GOALS.cut;
  let kcal = Math.round((tdee * (1 + goal.adj)) / 50) * 50;
  kcal = Math.max(kcal, p.sex === 'female' ? 1200 : 1500);
  const protein = Math.round(p.weight * (p.goal === 'bulk' ? 1.8 : 1.9));
  const fat = Math.round((kcal * 0.25) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  const waterL = r1(p.weight * 0.035 + (p.activity === 'active' ? 0.5 : 0.25));
  return { bmr: r0(bmr), tdee: r0(tdee), kcal, protein, fat, carbs, waterL, glasses: Math.ceil(waterL / 0.25), steps: p.goal === 'cut' ? 10000 : 8000 };
}
export function targets() { return targetsFor(currentProfile()); }
export function currentProfile() {
  const p = S.profile; if (!p) return null;
  const w = latestWeight();
  return { ...p, weight: w ? w.kg : p.weight };
}
export function latestWeight() { return [...S.weights].sort((a, b) => a.date.localeCompare(b.date)).pop() || null; }
export function bmi(kg, cm) { return kg / ((cm / 100) ** 2); }
export function bmiLabel(b) { return b < 18.5 ? 'Underweight' : b < 25 ? 'Healthy' : b < 30 ? 'Overweight' : 'Obese'; }
export function e1rm(w, r) { return r <= 0 || w <= 0 ? 0 : r === 1 ? w : w * (1 + r / 30); }
export function navyBodyFat({ sex, height, waist, neck, hips }) {
  if (sex === 'female') {
    if (!(waist + hips - neck > 0)) return NaN;
    return 495 / (1.29579 - 0.35004 * Math.log10(waist + hips - neck) + 0.221 * Math.log10(height)) - 450;
  }
  if (!(waist - neck > 0)) return NaN;
  return 495 / (1.0324 - 0.19077 * Math.log10(waist - neck) + 0.15456 * Math.log10(height)) - 450;
}
export function recommendProgram(p) {
  if (p.place === 'home') return Number(p.days) >= 4 ? 'home-dumbbell' : 'home-bodyweight';
  const d = Number(p.days);
  return d >= 5 ? 'ppl' : d === 4 ? 'upper-lower' : 'full-body';
}
export function currentProgram() { return programById[S.program.id] || programById[recommendProgram(S.profile || {})] || PROGRAMS[0]; }

/* ---------- day log ---------- */
export function day(k) {
  if (!S.days[k]) S.days[k] = { foods: [], water: 0, habits: {} };
  const d = S.days[k]; d.foods ||= []; d.habits ||= {}; d.water ||= 0;
  return d;
}
export function peekDay(k) { return S.days[k] || { foods: [], water: 0, habits: {} }; }
export function totals(d) {
  return d.foods.reduce((t, f) => {
    t.kcal += f.kcal * f.qty; t.p += f.p * f.qty; t.c += f.c * f.qty; t.f += f.f * f.qty; return t;
  }, { kcal: 0, p: 0, c: 0, f: 0 });
}
export const HABITS = [
  { id: 'workout', label: 'Workout', icon: 'dumbbell' },
  { id: 'protein', label: 'Protein goal', icon: 'bolt' },
  { id: 'water', label: 'Water goal', icon: 'drop' },
  { id: 'steps', label: 'Step goal', icon: 'walk' },
  { id: 'sleep', label: '7h+ sleep', icon: 'moon' },
  { id: 'clean', label: 'No junk food', icon: 'leaf' },
];
export function habitAuto(k, id) {
  const d = peekDay(k);
  if (id === 'workout') return S.workouts.some((w) => w.date === k);
  if (!S.profile) return false;
  const t = targets();
  if (id === 'protein') return totals(d).p >= t.protein;
  if (id === 'water') return d.water >= t.glasses;
  return false;
}
export function habitDone(k, id) { return !!peekDay(k).habits[id] || habitAuto(k, id); }
export function habitsCount(k) { return HABITS.filter((h) => habitDone(k, h.id)).length; }
export function isActiveDay(k) { return S.workouts.some((w) => w.date === k) || habitsCount(k) >= 3; }
export function streak() {
  let k = todayKey(); let n = 0;
  if (!isActiveDay(k)) k = addDays(k, -1);
  while (isActiveDay(k) && n < 3650) { n++; k = addDays(k, -1); }
  return n;
}

/* ---------- workouts ---------- */
export function lastSetsFor(exId) {
  for (let i = S.workouts.length - 1; i >= 0; i--) {
    const ex = S.workouts[i].exercises.find((e) => e.id === exId);
    if (ex && ex.sets.length) return ex.sets;
  }
  return null;
}
export function bestFor(exId, workouts = S.workouts) {
  let best = null;
  for (const w of workouts) for (const ex of w.exercises) if (ex.id === exId) for (const s of ex.sets) {
    const v = e1rm(s.w, s.r);
    if (v > 0 && (!best || v > best.e1rm)) best = { ...s, e1rm: v, date: w.date };
  }
  return best;
}
export function volumeOf(w) { return w.exercises.reduce((t, e) => t + e.sets.reduce((a, s) => a + (s.w || 0) * (s.r || 0), 0), 0); }

/* ---------- meal plans ---------- */
export const MEALS = [
  { id: 'breakfast', label: 'Breakfast', share: 0.25 },
  { id: 'lunch', label: 'Lunch', share: 0.35 },
  { id: 'snack', label: 'Snacks', share: 0.15 },
  { id: 'dinner', label: 'Dinner', share: 0.25 },
];
export const DIETS = { veg: ['veg'], egg: ['veg', 'egg'], nonveg: ['veg', 'egg', 'nonveg'] };
export const DIET_LABEL = { veg: 'Veg', egg: 'Egg', nonveg: 'Non-veg' };
export function allowedRecipes(diet = S.profile?.diet || 'nonveg') { const ok = DIETS[diet] || DIETS.nonveg; return RECIPES.filter((r) => ok.includes(r.diet)); }
function pickWeighted(list) {
  const w = list.map((r) => 0.5 + (r.p * 4) / r.kcal);
  let x = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) { x -= w[i]; if (x <= 0) return list[i]; }
  return list[list.length - 1];
}
export function qtyFor(kcalTarget, recipe) { return clamp(Math.round((kcalTarget / recipe.kcal) * 2) / 2, 0.5, 2.5); }
export function pickRecipe(meal, exclude = []) {
  const pool = allowedRecipes().filter((r) => r.meal === meal && !exclude.includes(r.id));
  const fallback = allowedRecipes().filter((r) => r.meal === meal);
  return pickWeighted(pool.length ? pool : fallback);
}
export function generatePlan() {
  const t = targets();
  const items = MEALS.map((m) => { const r = pickRecipe(m.id); return { meal: m.id, kind: 'recipe', ref: r.id, qty: qtyFor(t.kcal * m.share, r) }; });
  balancePlan(items, t);
  return { items, created: Date.now() };
}
export function balancePlan(items, t) {
  const idx = items.findIndex((i) => i.kind === 'food');
  if (idx >= 0) items.splice(idx, 1);
  const tot = planTotals({ items });
  const gap = t.protein - tot.p;
  if (gap > 15) {
    const whey = FOODS.find((f) => f.name === 'Whey protein');
    items.push({ meal: 'snack', kind: 'food', ref: whey.name, qty: clamp(Math.round(gap / whey.p), 1, 2) });
  }
}
export function planItemData(i) {
  if (i.kind === 'recipe') { const r = recipeById[i.ref]; return r ? { name: r.name, kcal: r.kcal, p: r.p, c: r.c, f: r.f, recipe: r } : null; }
  const f = FOODS.find((x) => x.name === i.ref); return f ? { name: `${f.name} (${f.serving})`, kcal: f.kcal, p: f.p, c: f.c, f: f.f } : null;
}
export function planTotals(plan) {
  return plan.items.reduce((t, i) => { const d = planItemData(i); if (d) { t.kcal += d.kcal * i.qty; t.p += d.p * i.qty; t.c += d.c * i.qty; t.f += d.f * i.qty; } return t; }, { kcal: 0, p: 0, c: 0, f: 0 });
}
export function planFor(k) {
  if (!S.plans[k]) {
    S.plans[k] = generatePlan();
    const cutoff = addDays(todayKey(), -14);
    Object.keys(S.plans).forEach((x) => { if (x < cutoff) delete S.plans[x]; });
    save();
  }
  return S.plans[k];
}

/* ---------- small UI components ---------- */
export function ring(value, max, { size = 132, stroke = 12, color = 'var(--accent)', label = '', sub = '' } = {}) {
  const rad = (size - stroke) / 2, c = 2 * Math.PI * rad;
  const pct = max > 0 ? clamp(value / max, 0, 1) : 0;
  return `<div class="ring" style="width:${size}px;height:${size}px" role="img" aria-label="${esc(sub)} ${esc(label)}">
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
      <circle class="ring-bg" cx="${size / 2}" cy="${size / 2}" r="${rad}" fill="none" stroke-width="${stroke}"/>
      <circle class="ring-fg" cx="${size / 2}" cy="${size / 2}" r="${rad}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round"
        stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - pct)).toFixed(1)}"/>
    </svg>
    <div class="ring-label" aria-hidden="true"><b>${esc(label)}</b><span>${esc(sub)}</span></div></div>`;
}
export function bar(value, max, color = 'var(--accent)') {
  const pct = max > 0 ? clamp((value / max) * 100, 0, 100) : 0;
  return `<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${r0(max)}" aria-valuenow="${r0(value)}"><i style="width:${pct.toFixed(1)}%;background:${color}"></i></div>`;
}
export function macroRows(tot, t) {
  const rows = [['Protein', tot.p, t.protein, 'var(--protein)'], ['Carbs', tot.c, t.carbs, 'var(--carbs)'], ['Fat', tot.f, t.fat, 'var(--fat)']];
  return rows.map(([k, v, m, col]) => `<div class="macro-row"><span>${k}</span>${bar(v, m, col)}<span class="num small"><b>${r0(v)}</b><span class="muted"> / ${m} g</span></span></div>`).join('');
}
export function lineChart(points, { goal = null, avg = true, unit = 'kg', label = 'Chart' } = {}) {
  if (points.length < 2) return '';
  const W = 640, H = 240, P = { l: 40, r: 14, t: 14, b: 28 };
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  let lo = Math.min(...ys, goal ?? Infinity), hi = Math.max(...ys, goal ?? -Infinity);
  const pad = Math.max(0.5, (hi - lo) * 0.15); lo -= pad; hi += pad;
  const x0 = Math.min(...xs), x1 = Math.max(...xs) || x0 + 1;
  const X = (x) => P.l + ((x - x0) / Math.max(1, x1 - x0)) * (W - P.l - P.r);
  const Y = (y) => P.t + (1 - (y - lo) / (hi - lo)) * (H - P.t - P.b);
  const path = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join('');
  const ticks = 4; let grid = '';
  for (let i = 0; i <= ticks; i++) {
    const v = lo + ((hi - lo) * i) / ticks, y = Y(v);
    grid += `<line class="grid-line" x1="${P.l}" x2="${W - P.r}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"/><text class="axis" x="${P.l - 6}" y="${(y + 4).toFixed(1)}" text-anchor="end">${r1(v)}</text>`;
  }
  const first = points[0], last = points[points.length - 1];
  const dl = (p) => new Date(p.x).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  let avgLine = '';
  if (avg && points.length >= 4) {
    const a = points.map((p, i) => { const win = points.filter((q) => q.x <= p.x && q.x > p.x - 7 * 86400000); return { x: p.x, y: win.reduce((s, q) => s + q.y, 0) / win.length }; });
    avgLine = `<path class="line avg" d="${path(a)}"/>`;
  }
  const area = `${path(points)}L${X(last.x).toFixed(1)},${H - P.b}L${X(first.x).toFixed(1)},${H - P.b}Z`;
  const desc = `${label}: from ${r1(first.y)} ${unit} on ${dl(first)} to ${r1(last.y)} ${unit} on ${dl(last)}.`;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(desc)}">
    <defs><linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".28"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>
    ${grid}
    ${goal != null ? `<line class="goal" x1="${P.l}" x2="${W - P.r}" y1="${Y(goal).toFixed(1)}" y2="${Y(goal).toFixed(1)}"/>` : ''}
    <path class="area" d="${area}"/><path class="line" d="${path(points)}"/>${avgLine}
    ${points.length <= 40 ? points.map((p) => `<circle class="dot" cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="3"/>`).join('') : ''}
    <text class="axis" x="${P.l}" y="${H - 8}">${dl(first)}</text><text class="axis" x="${W - P.r}" y="${H - 8}" text-anchor="end">${dl(last)}</text>
  </svg>`;
}
export function dietBadge(diet) { return `<span class="badge ${diet}"><span class="diet-dot" aria-hidden="true"></span>${DIET_LABEL[diet]}</span>`; }
export function recipeArt(r) {
  const n = r.name.toLowerCase();
  const pairs = [['biryani', '🍛'], ['prawn', '🦐'], ['fish', '🐟'], ['pulusu', '🐟'], ['chicken', '🍗'], ['mutton', '🍖'], ['keema', '🍖'], ['egg', '🍳'], ['omelette', '🍳'], ['oats', '🥣'], ['shake', '🥤'], ['parfait', '🍨'], ['paneer', '🧀'], ['tofu', '🥢'], ['dosa', '🥞'], ['pesarattu', '🥞'], ['chilla', '🥞'], ['poha', '🍚'], ['rice', '🍚'], ['khichdi', '🥘'], ['dal', '🥘'], ['rajma', '🫘'], ['chana', '🫘'], ['soya', '🍲'], ['sprouts', '🥗'], ['salad', '🥗'], ['makhana', '🥜']];
  const em = (pairs.find(([k]) => n.includes(k)) || [0, '🍽️'])[1];
  const hues = { breakfast: ['#ffb86b', '#ff7a3d'], lunch: ['#3ddc97', '#1fa2a8'], snack: ['#c084fc', '#6366f1'], dinner: ['#60a5fa', '#3b5bdb'] }[r.meal];
  return `<div class="recipe-art" aria-hidden="true" style="--art-a:${hues[0]}33;--art-b:${hues[1]}26">${em}</div>`;
}
export function emptyState(ic, title, text, action = '') {
  return `<div class="empty">${icon(ic)}<p><b>${esc(title)}</b></p><p class="small">${esc(text)}</p>${action}</div>`;
}
