/* FitForge views, routing and interactions. */
import { EXERCISES, PROGRAMS, RECIPES, FOODS, GUIDES, TIPS, MUSCLES, EQUIPMENT } from './data.js';
import {
  S, save, replaceState, resetState, KEY, $, $$, esc, clamp, r0, r1, uid, todayKey, dkey, parseKey, addDays, daysBetween, fmtDate, fmtDur, greeting,
  exById, recipeById, programById, toast, openModal, closeModal, confirmModal, runConfirm, icon, hydrateIcons,
  ACTIVITY, GOALS, targets, targetsFor, currentProfile, latestWeight, bmi, bmiLabel, e1rm, navyBodyFat, recommendProgram, currentProgram,
  day, peekDay, totals, HABITS, habitDone, habitAuto, streak, lastSetsFor, bestFor, volumeOf,
  MEALS, DIET_LABEL, allowedRecipes, pickRecipe, qtyFor, generatePlan, balancePlan, planItemData, planTotals, planFor,
  ring, bar, macroRows, lineChart, dietBadge, recipeArt, emptyState,
} from './core.js';

/* In-memory UI state (filters, wizard step, selected date). */
const UI = {
  onboard: { step: 0, data: {} },
  recipes: { q: '', diet: 'all', meal: 'all', sort: 'protein', fav: false },
  library: { q: '', muscle: 'All', equip: 'All' },
  eatDate: todayKey(),
  weightRange: 90,
  addMeal: 'breakfast',
  recipeQty: {},
};
const TOTAL_DAYS = 182;

/* =============== Router =============== */
const routes = [
  [/^\/welcome$/, viewOnboarding, 'Welcome', null],
  [/^\/home$/, viewHome, 'Today', 'home'],
  [/^\/train$/, viewTrain, 'Train', 'train'],
  [/^\/train\/programs$/, viewPrograms, 'Programs', 'train'],
  [/^\/train\/library$/, viewLibrary, 'Exercise library', 'train'],
  [/^\/train\/history$/, viewHistory, 'Workout history', 'train'],
  [/^\/program\/([\w-]+)$/, viewProgram, 'Program', 'train'],
  [/^\/exercise\/([\w-]+)$/, viewExercise, 'Exercise', 'train'],
  [/^\/workout$/, viewWorkout, 'Workout', 'train'],
  [/^\/eat$/, viewEat, 'Food log', 'eat'],
  [/^\/eat\/plan$/, viewPlan, 'Meal plan', 'eat'],
  [/^\/recipes$/, viewRecipes, 'Recipes', 'eat'],
  [/^\/recipe\/([\w-]+)$/, viewRecipe, 'Recipe', 'eat'],
  [/^\/progress$/, viewProgress, 'Progress', 'progress'],
  [/^\/more$/, viewMore, 'More', 'more'],
  [/^\/tools$/, viewTools, 'Calculators', 'more'],
  [/^\/guides$/, viewGuides, 'Guides', 'more'],
  [/^\/guide\/([\w-]+)$/, viewGuide, 'Guide', 'more'],
  [/^\/settings$/, viewSettings, 'Settings', 'more'],
];

function render({ keepScroll = false } = {}) {
  const path = location.hash.replace(/^#/, '') || '/home';
  if (!S.profile && path !== '/welcome') { location.replace('#/welcome'); return; }
  if (S.profile && path === '/welcome') { location.replace('#/home'); return; }
  let match = null;
  for (const r of routes) { const m = path.match(r[0]); if (m) { match = [r, m]; break; } }
  if (!match) { location.replace('#/home'); return; }
  const [[, view, title, section], m] = match;
  const y = window.scrollY;
  const app = $('#app');
  const html = view(...m.slice(1));
  app.innerHTML = html;
  app.classList.remove('view'); void app.offsetWidth; app.classList.add('view');
  document.body.classList.toggle('onboarding', !S.profile);
  $$('.nav a').forEach((a) => { if (a.dataset.nav === section) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  $('.nav').hidden = !S.profile;
  const h1 = app.querySelector('h1');
  document.title = `${h1 ? h1.textContent.trim() : title} · FitForge`;
  if (keepScroll) window.scrollTo(0, y);
  else { window.scrollTo(0, 0); if (h1 && render.navigated) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); } }
  render.navigated = true;
  afterRender();
}
function refresh() {
  const id = document.activeElement && document.activeElement.id;
  render({ keepScroll: true });
  if (id) { const el = document.getElementById(id); if (el) el.focus({ preventScroll: true }); }
}
function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
function afterRender() {
  updateElapsed();
  if (location.hash.startsWith('#/tools')) $$('form[data-calc]').forEach((f) => CALC[f.dataset.calc]?.(f));
}

/* =============== Onboarding =============== */
function fAbout(p = {}) {
  return `
  <div class="field"><label for="f-name">Your name <span class="muted">(optional)</span></label>
    <input id="f-name" name="name" type="text" autocomplete="given-name" value="${esc(p.name || '')}" maxlength="40"></div>
  <fieldset><legend>Sex <span class="muted small">(used for calorie maths)</span></legend>
    <div class="radio-cards">
      <label><input type="radio" name="sex" value="male" ${p.sex !== 'female' ? 'checked' : ''}><span>Male</span></label>
      <label><input type="radio" name="sex" value="female" ${p.sex === 'female' ? 'checked' : ''}><span>Female</span></label>
    </div></fieldset>
  <div class="grid-2">
    <div class="field"><label for="f-age">Age</label><input id="f-age" name="age" type="number" inputmode="numeric" min="14" max="90" required value="${esc(p.age || '')}"></div>
    <div class="field"><label for="f-height">Height (cm)</label><input id="f-height" name="height" type="number" inputmode="decimal" min="120" max="230" step="0.5" required value="${esc(p.height || '')}"></div>
    <div class="field"><label for="f-weight">Weight (kg)</label><input id="f-weight" name="weight" type="number" inputmode="decimal" min="30" max="250" step="0.1" required value="${esc(p.weight || '')}"></div>
    <div class="field"><label for="f-goalw">Goal weight (kg)</label><input id="f-goalw" name="goalWeight" type="number" inputmode="decimal" min="30" max="250" step="0.1" required value="${esc(p.goalWeight || '')}"></div>
  </div>`;
}
function fLifestyle(p = {}) {
  const act = p.activity || 'moderate', goal = p.goal || 'cut';
  return `
  <fieldset><legend>Main goal</legend><div class="radio-cards">
    ${Object.entries(GOALS).map(([k, g]) => `<label><input type="radio" name="goal" value="${k}" ${goal === k ? 'checked' : ''}><span>${g.short}<small>${g.label}</small></span></label>`).join('')}
  </div></fieldset>
  <fieldset><legend>Activity level</legend><div class="radio-cards">
    ${Object.entries(ACTIVITY).map(([k, a]) => `<label><input type="radio" name="activity" value="${k}" ${act === k ? 'checked' : ''}><span>${k[0].toUpperCase() + k.slice(1)}<small>${a.label}</small></span></label>`).join('')}
  </div></fieldset>`;
}
function fTraining(p = {}) {
  const place = p.place || 'gym', days = String(p.days || 4), diet = p.diet || 'nonveg';
  return `
  <fieldset><legend>Where do you train?</legend><div class="radio-cards">
    <label><input type="radio" name="place" value="gym" ${place === 'gym' ? 'checked' : ''}><span>Gym<small>Full equipment</small></span></label>
    <label><input type="radio" name="place" value="home" ${place === 'home' ? 'checked' : ''}><span>Home<small>Dumbbells or none</small></span></label>
  </div></fieldset>
  <fieldset><legend>Training days per week</legend><div class="radio-cards">
    ${['3', '4', '6'].map((d) => `<label><input type="radio" name="days" value="${d}" ${days === d ? 'checked' : ''}><span>${d} days</span></label>`).join('')}
  </div></fieldset>
  <fieldset><legend>Food preference</legend><div class="radio-cards">
    <label><input type="radio" name="diet" value="veg" ${diet === 'veg' ? 'checked' : ''}><span>Vegetarian</span></label>
    <label><input type="radio" name="diet" value="egg" ${diet === 'egg' ? 'checked' : ''}><span>Eggetarian</span></label>
    <label><input type="radio" name="diet" value="nonveg" ${diet === 'nonveg' ? 'checked' : ''}><span>Non-veg</span></label>
  </div></fieldset>`;
}
function viewOnboarding() {
  const { step, data } = UI.onboard;
  const steps = ['About you', 'Your goal', 'Training & food'];
  if (step >= 3) {
    const p = normaliseProfile(data); const t = targetsFor(p); const prog = programById[recommendProgram(p)];
    const weeks = Math.max(1, Math.abs(p.weight - p.goalWeight) / (p.goal === 'bulk' ? 0.25 : 0.5));
    return `<div class="stack" style="max-width:640px;margin:0 auto">
      <div class="progress-steps" aria-hidden="true"><i class="on"></i><i class="on"></i><i class="on"></i></div>
      <div class="page-head"><div class="eyebrow">Your plan is ready</div><h1>${p.name ? `Let’s go, ${esc(p.name)}!` : 'Here’s your plan'}</h1>
      <p>Based on your numbers. You can change anything later in Settings.</p></div>
      <div class="card hero"><div class="row wrap" style="gap:20px">
        ${ring(t.kcal, t.kcal, { label: t.kcal.toLocaleString('en-IN'), sub: 'kcal / day' })}
        <div class="grow"><div class="grid-stats">
          <div class="stat"><div class="v">${t.protein} g</div><div class="k">Protein</div></div>
          <div class="stat"><div class="v">${t.carbs} g</div><div class="k">Carbs</div></div>
          <div class="stat"><div class="v">${t.fat} g</div><div class="k">Fat</div></div>
          <div class="stat"><div class="v">${t.waterL} L</div><div class="k">Water</div></div>
        </div></div></div>
        <p class="small muted" style="margin:14px 0 0">Maintenance ≈ ${t.tdee.toLocaleString('en-IN')} kcal. ${p.goal === 'bulk' ? 'Small surplus' : 'Steady deficit'} for ${GOALS[p.goal].short.toLowerCase()}.</p></div>
      <div class="card"><div class="eyebrow">Recommended program</div><h2>${prog.name}</h2><p class="muted">${prog.summary}</p>
        <div class="kv"><span><b>${prog.days}</b> days/week</span><span><b>${prog.place}</b></span><span><b>${prog.level}</b></span></div></div>
      <div class="callout good">Target pace: about ${p.goal === 'bulk' ? '0.25 kg gain' : '0.5 kg loss'} a week. Reaching ${p.goalWeight} kg takes roughly <b>${Math.round(weeks)} weeks</b>. Slow and steady keeps your muscle.</div>
      <div class="row"><button class="btn ghost" type="button" data-act="onboard-back">Back</button>
        <button class="btn grow" type="button" data-act="onboard-finish">Start my 6-month plan ${icon('chevron')}</button></div>
    </div>`;
  }
  const body = [fAbout, fLifestyle, fTraining][step](data);
  return `<div style="max-width:640px;margin:0 auto">
    ${step === 0 ? `<div class="card hero" style="margin-bottom:18px"><div class="eyebrow">Welcome to FitForge</div>
      <h1>Build your best physique — naturally.</h1>
      <p class="muted" style="margin:0">Personal workout plans, Indian high-protein recipes, a smart diet planner and progress tracking. Free, private and works offline: your data stays on this device.</p></div>` : ''}
    <div class="progress-steps" aria-hidden="true">${steps.map((_, i) => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div>
    <form class="card" data-form="onboard" novalidate>
      <p class="tiny muted" style="margin:0">Step ${step + 1} of 3</p>
      <h2 style="margin-bottom:16px">${steps[step]}</h2>
      ${body}
      <div class="row" style="margin-top:8px">${step > 0 ? '<button class="btn ghost" type="button" data-act="onboard-back">Back</button>' : ''}
        <button class="btn grow" type="submit">Continue ${icon('chevron')}</button></div>
    </form></div>`;
}
function normaliseProfile(d) {
  return {
    name: String(d.name || '').trim().slice(0, 40), sex: d.sex === 'female' ? 'female' : 'male',
    age: Number(d.age), height: Number(d.height), weight: Number(d.weight), goalWeight: Number(d.goalWeight || d.weight),
    goal: d.goal || 'cut', activity: d.activity || 'moderate', place: d.place || 'gym', days: Number(d.days || 4), diet: d.diet || 'nonveg',
  };
}

/* =============== Home =============== */
function viewHome() {
  const p = currentProfile(), t = targets(), k = todayKey(), d = peekDay(k), tot = totals(d);
  const prog = currentProgram(), idx = S.program.next % prog.schedule.length, next = prog.schedule[idx];
  const doneToday = S.workouts.filter((w) => w.date === k);
  const dayN = clamp(daysBetween(S.profile.startDate, k) + 1, 1, 9999);
  const lw = latestWeight(); const start = S.profile.startWeight;
  const change = lw ? r1(lw.kg - start) : 0;
  const tip = TIPS[(daysBetween('2026-01-01', k) % TIPS.length + TIPS.length) % TIPS.length];
  const st = streak();
  const remaining = t.kcal - tot.kcal;

  const workoutCard = S.active
    ? `<div class="card hero"><div class="eyebrow">In progress</div><h2>${esc(S.active.name)}</h2>
        <p class="muted">Started ${new Date(S.active.start).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })} · <span id="elapsed-home" class="num"></span></p>
        <a class="btn" href="#/workout">${icon('play')} Resume workout</a></div>`
    : doneToday.length
      ? `<div class="card hero"><div class="eyebrow">Today’s training</div><h2>${icon('check')} ${esc(doneToday[0].dayName)} done</h2>
          <p class="muted">${fmtDur(doneToday[0].durationSec)} · ${doneToday[0].exercises.reduce((a, e) => a + e.sets.length, 0)} sets · ${r0(volumeOf(doneToday[0])).toLocaleString('en-IN')} kg moved. Recover well — next up: ${esc(next.name)}.</p>
          <a class="btn ghost" href="#/train/history">View summary</a></div>`
      : `<div class="card hero"><div class="eyebrow">Today’s workout · ${esc(prog.name)}</div><h2>${esc(next.name)}</h2>
          <p class="muted">${esc(next.focus)} · ${next.items.length} exercises · about ${Math.round(next.items.reduce((a, i) => a + i[1] * (i[3] + 45), 0) / 60)} min</p>
          <div class="row wrap"><button class="btn" type="button" data-act="start-workout" data-prog="${prog.id}" data-day="${idx}">${icon('play')} Start workout</button>
          <a class="btn ghost" href="#/train">See plan</a></div></div>`;

  return `<div class="page-head row between wrap">
      <div><div class="eyebrow">${new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
      <h1>${greeting()}${S.profile.name ? `, ${esc(S.profile.name)}` : ''}</h1></div>
      <div class="badge accent" title="Days in a row with a workout or 3+ habits">${icon('flame')} ${st}-day streak</div></div>

    <div class="grid md-2">
      ${workoutCard}
      <a class="card card-link" href="#/eat" aria-label="Nutrition today: ${r0(tot.kcal)} of ${t.kcal} kcal eaten. Open food log.">
        <div class="row" style="gap:18px;align-items:center">
          ${ring(tot.kcal, t.kcal, { label: Math.abs(r0(remaining)).toLocaleString('en-IN'), sub: remaining >= 0 ? 'kcal left' : 'kcal over', color: remaining >= 0 ? 'var(--accent)' : 'var(--danger)' })}
          <div class="grow"><h3>Nutrition</h3>${macroRows(tot, t)}</div></div></a>
    </div>

    <div class="section-title"><h2>Daily habits</h2><span class="small muted">${HABITS.filter((h) => habitDone(k, h.id)).length}/${HABITS.length} done</span></div>
    <div class="habits">${HABITS.map((h) => {
      const auto = habitAuto(k, h.id), on = habitDone(k, h.id);
      const lbl = h.id === 'steps' ? `${(t.steps / 1000)}k steps` : h.label;
      return `<button type="button" class="habit" data-act="habit" data-id="${h.id}" aria-pressed="${on}" ${auto ? 'title="Completed automatically from your logs"' : ''}>${icon(h.icon)}<span>${lbl}</span></button>`;
    }).join('')}</div>

    <div class="grid md-2" style="margin-top:16px">
      <div class="card"><div class="row between"><h3>${icon('drop')} Water</h3><span class="num small"><b>${d.water}</b> / ${t.glasses} glasses</span></div>
        <div class="water-cups" style="margin:10px 0">${Array.from({ length: Math.max(t.glasses, d.water) }, (_, i) => `<button type="button" class="cup ${i < d.water ? 'full' : ''}" data-act="water-set" data-n="${i < d.water && i === d.water - 1 ? i : i + 1}" aria-label="${i < d.water ? 'Glass ' + (i + 1) + ' drunk' : 'Mark glass ' + (i + 1)}"></button>`).join('')}</div>
        <div class="row"><button class="btn sm ghost" type="button" data-act="water" data-n="-1" aria-label="Remove a glass">${icon('minus')}</button>
          <button class="btn sm" type="button" data-act="water" data-n="1">${icon('plus')} 250 ml</button>
          <span class="small muted">Goal ${t.waterL} L</span></div></div>

      <div class="card"><div class="row between"><h3>${icon('target')} 6-month journey</h3><span class="small muted">Day ${dayN} of ${TOTAL_DAYS}</span></div>
        ${bar(dayN, TOTAL_DAYS)}
        <div class="grid-stats" style="margin-top:12px">
          <div class="stat"><div class="v num">${lw ? lw.kg : start}</div><div class="k">Now (kg)</div></div>
          <div class="stat"><div class="v num" style="color:${change <= 0 === (S.profile.goal !== 'bulk') ? 'var(--good)' : 'var(--text)'}">${change > 0 ? '+' : ''}${change}</div><div class="k">Change (kg)</div></div>
          <div class="stat"><div class="v num">${S.profile.goalWeight}</div><div class="k">Goal (kg)</div></div>
        </div>
        <form class="row" style="margin-top:12px" data-form="weight-quick">
          <label class="sr-only" for="qw">Today’s weight in kg</label>
          <input id="qw" name="kg" type="number" inputmode="decimal" step="0.1" min="30" max="250" placeholder="Today’s weight (kg)" required>
          <button class="btn" type="submit">Log</button></form></div>
    </div>

    <div class="section-title"><h2>Quick actions</h2></div>
    <div class="grid-stats">
      <a class="card tight card-link" href="#/eat/plan">${icon('calendar')}<h3 style="margin:8px 0 0">Today’s meal plan</h3></a>
      <button class="card tight card-link" style="text-align:left;font:inherit;color:inherit;cursor:pointer" type="button" data-act="add-food" data-meal="${mealNow()}">${icon('plus')}<h3 style="margin:8px 0 0">Log food</h3></button>
      <a class="card tight card-link" href="#/recipes">${icon('bowl')}<h3 style="margin:8px 0 0">Recipes</h3></a>
      <a class="card tight card-link" href="#/tools">${icon('calc')}<h3 style="margin:8px 0 0">Calculators</h3></a>
    </div>

    <div class="callout" style="margin-top:18px"><b>Tip of the day:</b> ${esc(tip)}</div>`;
}
function mealNow() { const h = new Date().getHours(); return h < 11 ? 'breakfast' : h < 16 ? 'lunch' : h < 19 ? 'snack' : 'dinner'; }

/* =============== Train =============== */
function trainTabs(cur) {
  const t = [['/train', 'Plan'], ['/train/programs', 'Programs'], ['/train/library', 'Exercises'], ['/train/history', 'History']];
  return `<nav class="tabs" aria-label="Training sections">${t.map(([h, l]) => `<a href="#${h}" ${cur === h ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>`;
}
function viewTrain() {
  const prog = currentProgram(), nextIdx = S.program.next % prog.schedule.length;
  const weekAgo = addDays(todayKey(), -6);
  const thisWeek = S.workouts.filter((w) => w.date >= weekAgo).length;
  return `<div class="page-head"><h1>Train</h1><p>${esc(prog.name)} · ${prog.days} days a week</p></div>
    ${trainTabs('/train')}
    ${S.active ? `<div class="callout" style="margin-bottom:14px"><b>Workout in progress:</b> ${esc(S.active.name)}. <a href="#/workout">Resume</a></div>` : ''}
    <div class="grid-stats" style="margin-bottom:16px">
      <div class="stat"><div class="v">${thisWeek}/${prog.days}</div><div class="k">Workouts this week</div></div>
      <div class="stat"><div class="v">${S.workouts.length}</div><div class="k">Total workouts</div></div>
      <div class="stat"><div class="v">${streak()}</div><div class="k">Day streak</div></div>
    </div>
    <div class="stack">${prog.schedule.map((d, i) => `
      <div class="card ${i === nextIdx ? 'hero' : ''}">
        <div class="row between wrap"><div><div class="eyebrow">${i === nextIdx ? 'Up next' : 'Day ' + (i + 1)}</div><h2>${esc(d.name)}</h2><p class="muted small" style="margin:0">${esc(d.focus)}</p></div>
          <button class="btn ${i === nextIdx ? '' : 'ghost'} sm" type="button" data-act="start-workout" data-prog="${prog.id}" data-day="${i}">${icon('play')} Start</button></div>
        <details style="margin-top:10px"><summary class="small" style="cursor:pointer;font-weight:700">${d.items.length} exercises</summary>
          <ul class="list">${d.items.map(([id, sets, reps]) => `<li><a class="list-link" href="#/exercise/${id}"><span class="grow">${esc(exById[id].name)}</span><span class="small muted num">${sets} × ${esc(reps)}</span>${icon('chevron')}</a></li>`).join('')}</ul>
        </details></div>`).join('')}</div>
    <p class="small muted" style="margin-top:16px">Rest at least one day a week. Add weight or reps when you hit the top of the rep range on every set.</p>`;
}
function viewPrograms() {
  const cur = currentProgram().id;
  return `<div class="page-head"><h1>Programs</h1><p>Pick the plan that fits your week. Your history is kept when you switch.</p></div>
    ${trainTabs('/train/programs')}
    <div class="grid-auto">${PROGRAMS.map((p) => `
      <div class="card ${p.id === cur ? 'hero' : ''}" style="display:flex;flex-direction:column;gap:8px">
        <div class="row between"><span class="badge accent">${p.place}</span>${p.id === cur ? `<span class="badge">${icon('check')} Current</span>` : ''}</div>
        <h2 style="margin:0">${p.name}</h2><p class="muted small" style="margin:0">${p.summary}</p>
        <div class="kv"><span><b>${p.days}</b> days</span><span><b>${p.level}</b></span><span>${p.goal}</span></div>
        <div class="row" style="margin-top:auto;padding-top:8px"><a class="btn ghost sm" href="#/program/${p.id}">Details</a>
          ${p.id !== cur ? `<button class="btn sm" type="button" data-act="use-program" data-id="${p.id}">Use this program</button>` : ''}</div>
      </div>`).join('')}</div>`;
}
function viewProgram(id) {
  const p = programById[id]; if (!p) return emptyState('info', 'Program not found', '', '<a class="btn" href="#/train/programs">All programs</a>');
  const cur = currentProgram().id === id;
  return `<a class="link-btn" href="#/train/programs">${icon('back')} Programs</a>
    <div class="page-head"><div class="eyebrow">${p.place} · ${p.days} days · ${p.level}</div><h1>${p.name}</h1><p>${p.summary}</p></div>
    ${cur ? '<div class="callout good" style="margin-bottom:14px">This is your current program.</div>' : `<button class="btn" type="button" data-act="use-program" data-id="${p.id}" style="margin-bottom:16px">Use this program</button>`}
    <div class="stack">${p.schedule.map((d, i) => `<div class="card"><h2>Day ${i + 1}: ${esc(d.name)}</h2><p class="muted small">${esc(d.focus)}</p>
      <table class="data"><thead><tr><th scope="col">Exercise</th><th scope="col">Sets</th><th scope="col">Reps</th><th scope="col">Rest</th></tr></thead><tbody>
      ${d.items.map(([eid, s, r, rest]) => `<tr><td><a href="#/exercise/${eid}">${esc(exById[eid].name)}</a></td><td>${s}</td><td>${esc(r)}</td><td>${rest ? (rest >= 60 ? `${r1(rest / 60)} min` : `${rest} s`) : '—'}</td></tr>`).join('')}
      </tbody></table></div>`).join('')}</div>`;
}
function libraryResults() {
  const { q, muscle, equip } = UI.library; const qq = q.trim().toLowerCase();
  const list = EXERCISES.filter((e) => (muscle === 'All' || e.muscle === muscle || e.secondary.includes(muscle)) && (equip === 'All' || e.equipment === equip) && (!qq || e.name.toLowerCase().includes(qq) || e.muscle.toLowerCase().includes(qq)));
  if (!list.length) return emptyState('search', 'No exercises found', 'Try a different search or filter.');
  return `<p class="small muted" aria-live="polite">${list.length} exercise${list.length === 1 ? '' : 's'}</p>
    <ul class="list card flat" style="padding:4px 16px">${list.map((e) => `<li><a class="list-link" href="#/exercise/${e.id}">
      <span class="thumb" aria-hidden="true">${e.name[0]}</span><span class="grow"><b>${esc(e.name)}</b><br><span class="small muted">${e.muscle} · ${e.equipment} · ${e.level}</span></span>${icon('chevron')}</a></li>`).join('')}</ul>`;
}
function viewLibrary() {
  const { q, muscle, equip } = UI.library;
  return `<div class="page-head"><h1>Exercise library</h1><p>${EXERCISES.length} exercises with step-by-step form cues.</p></div>
    ${trainTabs('/train/library')}
    <div class="search" style="margin-bottom:12px">${icon('search')}<label class="sr-only" for="lib-q">Search exercises</label>
      <input id="lib-q" type="search" placeholder="Search exercises" value="${esc(q)}" data-input="lib-q" autocomplete="off"></div>
    <div class="chips" role="group" aria-label="Filter by muscle">${['All', ...MUSCLES].map((m) => `<button type="button" class="chip" data-act="lib-muscle" data-v="${m}" aria-pressed="${muscle === m}">${m}</button>`).join('')}</div>
    <div class="chips" role="group" aria-label="Filter by equipment" style="margin-bottom:10px">${['All', ...EQUIPMENT].map((m) => `<button type="button" class="chip" data-act="lib-equip" data-v="${m}" aria-pressed="${equip === m}">${m === 'All' ? 'Any equipment' : m}</button>`).join('')}</div>
    <div id="lib-results">${libraryResults()}</div>`;
}
function viewExercise(id) {
  const e = exById[id]; if (!e) return emptyState('info', 'Exercise not found', '', '<a class="btn" href="#/train/library">Exercise library</a>');
  const sessions = S.workouts.filter((w) => w.exercises.some((x) => x.id === id)).slice(-8);
  const best = bestFor(id);
  const pts = sessions.map((w) => { const ex = w.exercises.find((x) => x.id === id); return { x: parseKey(w.date).getTime(), y: Math.max(...ex.sets.map((s) => e1rm(s.w, s.r))) }; }).filter((p) => p.y > 0);
  const inProgs = PROGRAMS.filter((p) => p.schedule.some((d) => d.items.some((i) => i[0] === id)));
  return `<a class="link-btn" href="#/train/library">${icon('back')} Exercises</a>
    <div class="page-head"><div class="eyebrow">${e.muscle}${e.secondary.length ? ' · also ' + e.secondary.join(', ') : ''}</div><h1>${esc(e.name)}</h1>
      <div class="row wrap"><span class="badge">${e.equipment}</span><span class="badge">${e.level}</span></div></div>
    <div class="grid md-2">
      <div class="card"><h2>How to do it</h2><ol class="ol-steps">${e.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
        <h3 style="margin-top:6px">Coach’s tips</h3><ul style="margin:0;padding-left:20px">${e.tips.map((s) => `<li>${esc(s)}</li>`).join('')}</ul></div>
      <div class="card"><h2>Your stats</h2>
        ${best ? `<div class="grid-stats"><div class="stat"><div class="v">${best.w} × ${best.r}</div><div class="k">Best set</div></div><div class="stat"><div class="v">${r1(best.e1rm)} kg</div><div class="k">Est. 1-rep max</div></div></div>
          ${pts.length >= 2 ? `<div style="margin-top:12px">${lineChart(pts, { avg: false, label: 'Estimated 1-rep max' })}</div>` : ''}
          <h3 style="margin-top:12px">Recent sessions</h3><ul class="list">${sessions.slice().reverse().map((w) => { const ex = w.exercises.find((x) => x.id === id); return `<li><span class="grow small">${fmtDate(w.date)}</span><span class="small num">${ex.sets.map((s) => `${s.w}×${s.r}`).join(', ')}</span></li>`; }).join('')}</ul>`
          : emptyState('trophy', 'No sets logged yet', 'Log this exercise in a workout to track your strength here.')}
        ${inProgs.length ? `<p class="small muted" style="margin-top:12px">Used in: ${inProgs.map((p) => `<a href="#/program/${p.id}">${p.name}</a>`).join(', ')}</p>` : ''}</div>
    </div>`;
}

/* ---------- Workout session ---------- */
function startWorkout(progId, dayIdx) {
  if (S.active) { toast('Finish or cancel your current workout first.'); go('#/workout'); return; }
  const p = programById[progId], d = p.schedule[dayIdx];
  S.active = {
    programId: progId, dayIdx, name: d.name, start: Date.now(),
    exercises: d.items.map(([id, sets, reps, rest]) => ({ id, target: reps, rest, sets: Array.from({ length: sets }, () => ({ w: '', r: '', done: false })) })),
  };
  save(); go('#/workout');
}
function viewWorkout() {
  const a = S.active;
  if (!a) return `<div class="page-head"><h1>Workout</h1></div>${emptyState('dumbbell', 'No workout running', 'Start today’s session from your plan.', '<a class="btn" href="#/train">Go to plan</a>')}`;
  const total = a.exercises.reduce((t, e) => t + e.sets.length, 0), done = a.exercises.reduce((t, e) => t + e.sets.filter((s) => s.done).length, 0);
  return `<div class="card sticky-bar" style="margin-bottom:14px">
      <div class="row between wrap"><div><div class="eyebrow">Workout in progress</div><h1 style="font-size:1.4rem;margin:0">${esc(a.name)}</h1>
        <p class="small muted num" style="margin:0"><span id="elapsed">0:00</span> · ${done}/${total} sets</p></div>
        <div class="row"><button class="btn ghost sm" type="button" data-act="cancel-workout">Cancel</button><button class="btn good sm" type="button" data-act="finish-workout">${icon('check')} Finish</button></div></div>
      <div style="margin-top:10px">${bar(done, total, 'var(--good)')}</div></div>
    ${a.exercises.map((ex, ei) => {
      const e = exById[ex.id], prev = lastSetsFor(ex.id) || [];
      const repGuess = parseInt(ex.target, 10) || '';
      return `<section class="ex-block" aria-labelledby="ex-${ei}">
        <div class="row between"><div class="grow"><h2 id="ex-${ei}" style="font-size:1.05rem;margin:0"><a href="#/exercise/${ex.id}" style="color:inherit">${esc(e.name)}</a></h2>
          <span class="small muted">Target ${esc(ex.target)} reps · rest ${ex.rest ? fmtDur(ex.rest) : '—'}</span></div>
          <button class="icon-btn" type="button" data-act="remove-ex" data-ei="${ei}" aria-label="Remove ${esc(e.name)}">${icon('trash')}</button></div>
        <table class="set-table"><thead><tr><th scope="col">Set</th><th scope="col">Last time</th><th scope="col">kg</th><th scope="col">Reps</th><th scope="col"><span class="sr-only">Done</span></th></tr></thead><tbody>
        ${ex.sets.map((s, si) => `<tr class="${s.done ? 'done' : ''}"><td><b>${si + 1}</b></td>
          <td class="prev">${prev[si] ? `${prev[si].w}×${prev[si].r}` : '—'}</td>
          <td><label class="sr-only" for="w-${ei}-${si}">Set ${si + 1} weight in kg</label><input id="w-${ei}-${si}" type="number" inputmode="decimal" step="0.5" min="0" value="${esc(s.w)}" placeholder="${prev[si] ? prev[si].w : 0}" data-change="set" data-ei="${ei}" data-si="${si}" data-f="w"></td>
          <td><label class="sr-only" for="r-${ei}-${si}">Set ${si + 1} reps</label><input id="r-${ei}-${si}" type="number" inputmode="numeric" step="1" min="0" value="${esc(s.r)}" placeholder="${prev[si] ? prev[si].r : repGuess}" data-change="set" data-ei="${ei}" data-si="${si}" data-f="r"></td>
          <td><button type="button" class="set-check" data-act="set-done" data-ei="${ei}" data-si="${si}" aria-pressed="${s.done}" aria-label="Mark set ${si + 1} done">${icon('check')}</button></td></tr>`).join('')}
        </tbody></table>
        <div class="row" style="margin-top:8px"><button class="btn ghost sm" type="button" data-act="add-set" data-ei="${ei}">${icon('plus')} Add set</button>
          ${ex.sets.length > 1 ? `<button class="btn ghost sm" type="button" data-act="del-set" data-ei="${ei}">${icon('minus')} Remove set</button>` : ''}</div>
      </section>`;
    }).join('')}
    <button class="btn ghost block" type="button" data-act="add-ex" style="margin-top:14px">${icon('plus')} Add exercise</button>`;
}
function finishWorkout() {
  const a = S.active; if (!a) return;
  const exercises = a.exercises.map((ex) => ({ id: ex.id, sets: ex.sets.filter((s) => s.done).map((s) => ({ w: Number(s.w) || 0, r: Number(s.r) || 0 })) })).filter((e) => e.sets.length);
  if (!exercises.length) { toast('Tick off at least one set before finishing.'); return; }
  const prs = exercises.filter((ex) => { const old = bestFor(ex.id); const nb = Math.max(...ex.sets.map((s) => e1rm(s.w, s.r))); return nb > 0 && (!old || nb > old.e1rm + 0.01); }).map((ex) => exById[ex.id].name);
  const w = { id: uid(), date: todayKey(), start: a.start, durationSec: Math.round((Date.now() - a.start) / 1000), programId: a.programId, dayName: a.name, exercises };
  w.volume = volumeOf(w);
  S.workouts.push(w);
  const prog = programById[a.programId];
  if (prog && S.program.id === a.programId) S.program.next = (a.dayIdx + 1) % prog.schedule.length;
  S.active = null; S.timer = null; save(); updateTimer();
  toast(prs.length ? `🏆 New PR: ${prs.slice(0, 2).join(', ')}${prs.length > 2 ? '…' : ''}` : 'Workout saved. Great work!');
  go('#/train/history');
}
let elapsedT = null;
function updateElapsed() {
  clearInterval(elapsedT);
  const tick = () => { const el = $('#elapsed') || $('#elapsed-home'); if (!el || !S.active) return clearInterval(elapsedT); el.textContent = fmtDur(Math.round((Date.now() - S.active.start) / 1000)); };
  if (S.active) { tick(); elapsedT = setInterval(tick, 1000); }
}
/* Rest timer */
let timerT = null;
function startRest(sec) { if (!sec) return; S.timer = { end: Date.now() + sec * 1000, total: sec }; save(); updateTimer(); }
function updateTimer() {
  clearInterval(timerT);
  const el = $('#rest-timer');
  const draw = () => {
    if (!S.timer) { el.hidden = true; return clearInterval(timerT); }
    const left = Math.ceil((S.timer.end - Date.now()) / 1000);
    if (left <= 0) { S.timer = null; save(); el.hidden = true; clearInterval(timerT); toast('Rest over — next set!'); try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) {} return; }
    el.hidden = false;
    el.innerHTML = `<span class="small">Rest</span><span class="t" aria-hidden="true">${fmtDur(left)}</span>
      <button type="button" data-act="timer-add" data-n="-15" aria-label="15 seconds less">−15</button><button type="button" data-act="timer-add" data-n="15" aria-label="15 seconds more">+15</button><button type="button" data-act="timer-skip">Skip</button>`;
  };
  draw(); if (S.timer) timerT = setInterval(draw, 500);
}
function viewHistory() {
  const list = S.workouts.slice().reverse();
  const totalVol = S.workouts.reduce((t, w) => t + (w.volume || volumeOf(w)), 0);
  const totalTime = S.workouts.reduce((t, w) => t + w.durationSec, 0);
  return `<div class="page-head"><h1>Workout history</h1><p>Every set you’ve logged.</p></div>
    ${trainTabs('/train/history')}
    <div class="grid-stats" style="margin-bottom:16px">
      <div class="stat"><div class="v">${S.workouts.length}</div><div class="k">Workouts</div></div>
      <div class="stat"><div class="v">${r0(totalVol / 1000).toLocaleString('en-IN')} t</div><div class="k">Total lifted</div></div>
      <div class="stat"><div class="v">${r1(totalTime / 3600)} h</div><div class="k">Time training</div></div>
    </div>
    ${list.length ? `<div class="stack">${list.map((w) => `<details class="card tight"><summary style="cursor:pointer;list-style:none">
        <div class="row between"><div><b>${esc(w.dayName)}</b><br><span class="small muted">${fmtDate(w.date, { weekday: 'short', day: 'numeric', month: 'short' })} · ${fmtDur(w.durationSec)} · ${w.exercises.reduce((a, e) => a + e.sets.length, 0)} sets</span></div>
        <span class="small num"><b>${r0(w.volume || volumeOf(w)).toLocaleString('en-IN')}</b> kg</span></div></summary>
        <ul class="list" style="margin-top:8px">${w.exercises.map((e) => `<li><a class="grow small" href="#/exercise/${e.id}">${esc(exById[e.id]?.name || e.id)}</a><span class="small num muted">${e.sets.map((s) => `${s.w}×${s.r}`).join(', ')}</span></li>`).join('')}</ul>
        <button class="btn danger sm" type="button" data-act="del-workout" data-id="${w.id}" style="margin-top:8px">${icon('trash')} Delete</button></details>`).join('')}</div>`
      : emptyState('dumbbell', 'No workouts yet', 'Finish your first session and it will show up here.', '<a class="btn" href="#/train">Start training</a>')}`;
}

/* =============== Eat =============== */
function eatTabs(cur) {
  const t = [['/eat', 'Food log'], ['/eat/plan', 'Meal plan'], ['/recipes', 'Recipes']];
  return `<nav class="tabs" aria-label="Nutrition sections">${t.map(([h, l]) => `<a href="#${h}" ${cur === h ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>`;
}
function dateNav() {
  const k = UI.eatDate, isToday = k === todayKey();
  return `<div class="row between" style="margin-bottom:14px">
    <button class="icon-btn" type="button" data-act="eat-date" data-n="-1" aria-label="Previous day">${icon('back')}</button>
    <div style="text-align:center"><b>${isToday ? 'Today' : k === addDays(todayKey(), -1) ? 'Yesterday' : k === addDays(todayKey(), 1) ? 'Tomorrow' : fmtDate(k, { weekday: 'long' })}</b><br><span class="small muted">${fmtDate(k, { day: 'numeric', month: 'long', year: 'numeric' })}</span></div>
    <button class="icon-btn" type="button" data-act="eat-date" data-n="1" aria-label="Next day">${icon('chevron')}</button></div>`;
}
function viewEat() {
  const k = UI.eatDate, t = targets(), d = peekDay(k), tot = totals(d), left = t.kcal - tot.kcal;
  return `<div class="page-head"><h1>Eat</h1><p>Track food, follow your plan, cook something good.</p></div>
    ${eatTabs('/eat')}${dateNav()}
    <div class="card" style="margin-bottom:16px"><div class="row wrap" style="gap:18px">
      ${ring(tot.kcal, t.kcal, { label: Math.abs(r0(left)).toLocaleString('en-IN'), sub: left >= 0 ? 'kcal left' : 'kcal over', color: left >= 0 ? 'var(--accent)' : 'var(--danger)' })}
      <div class="grow" style="min-width:200px"><div class="kv" style="margin-bottom:10px"><span>Eaten <b>${r0(tot.kcal)}</b></span><span>Target <b>${t.kcal}</b></span></div>${macroRows(tot, t)}</div></div></div>
    <div class="stack">${MEALS.map((m) => {
      const items = d.foods.filter((f) => f.meal === m.id); const mk = items.reduce((a, f) => a + f.kcal * f.qty, 0);
      return `<section class="card" aria-labelledby="meal-${m.id}"><div class="row between"><h2 id="meal-${m.id}" style="margin:0">${m.label}</h2>
          <span class="small muted num">${r0(mk)} kcal</span></div>
        ${items.length ? `<ul class="list">${items.map((f) => `<li><div class="grow"><b>${esc(f.name)}</b><br><span class="small muted num">${f.qty !== 1 ? f.qty + ' × · ' : ''}${r0(f.kcal * f.qty)} kcal · P ${r0(f.p * f.qty)} · C ${r0(f.c * f.qty)} · F ${r0(f.f * f.qty)}</span></div>
          <button class="icon-btn" type="button" data-act="del-food" data-uid="${f.uid}" aria-label="Remove ${esc(f.name)}">${icon('trash')}</button></li>`).join('')}</ul>` : '<p class="small muted" style="margin:8px 0">Nothing logged yet.</p>'}
        <button class="btn ghost sm" type="button" data-act="add-food" data-meal="${m.id}">${icon('plus')} Add to ${m.label.toLowerCase()}</button></section>`;
    }).join('')}</div>
    <div class="row wrap" style="margin-top:16px"><button class="btn ghost" type="button" data-act="copy-yesterday">${icon('refresh')} Copy previous day</button>
      <a class="btn ghost" href="#/eat/plan">${icon('calendar')} Log from meal plan</a></div>`;
}
function addFoodBody() {
  const qtys = [0.5, 1, 1.5, 2, 3];
  return `<div class="field"><label for="af-meal">Meal</label><select id="af-meal">${MEALS.map((m) => `<option value="${m.id}" ${UI.addMeal === m.id ? 'selected' : ''}>${m.label}</option>`).join('')}</select></div>
    <div class="field"><span class="label" id="af-qty-l">Servings</span><div class="chips" role="radiogroup" aria-labelledby="af-qty-l">${qtys.map((q) => `<button type="button" class="chip" role="radio" data-act="af-qty" data-v="${q}" aria-checked="${q === 1}" aria-pressed="${q === 1}">${q}×</button>`).join('')}</div></div>
    <div class="tabs" role="tablist" aria-label="Food source">
      <button type="button" role="tab" id="tab-foods" aria-controls="af-foods" aria-selected="true" data-act="af-tab" data-v="foods">Foods</button>
      <button type="button" role="tab" id="tab-recipes" aria-controls="af-recipes" aria-selected="false" data-act="af-tab" data-v="recipes">Recipes</button>
      <button type="button" role="tab" id="tab-custom" aria-controls="af-custom" aria-selected="false" data-act="af-tab" data-v="custom">Custom</button></div>
    <div class="search" style="margin-bottom:8px" id="af-search-wrap">${icon('search')}<label class="sr-only" for="af-q">Search foods and recipes</label><input id="af-q" type="search" placeholder="Search, e.g. paneer, roti" data-input="af-q" autocomplete="off"></div>
    <div id="af-foods" role="tabpanel" aria-labelledby="tab-foods"><ul class="list">${FOODS.map((f, i) => `<li data-name="${esc(f.name.toLowerCase())}"><div class="grow"><b>${esc(f.name)}</b><br><span class="small muted">${esc(f.serving)} · ${f.kcal} kcal · P ${f.p} g</span></div>
      <button class="btn sm" type="button" data-act="af-add" data-kind="food" data-i="${i}" aria-label="Add ${esc(f.name)}">${icon('plus')}</button></li>`).join('')}</ul></div>
    <div id="af-recipes" role="tabpanel" aria-labelledby="tab-recipes" hidden><ul class="list">${allowedRecipes().map((r) => `<li data-name="${esc(r.name.toLowerCase())}"><div class="grow"><b>${esc(r.name)}</b><br><span class="small muted">1 serving · ${r.kcal} kcal · P ${r.p} g</span></div>
      <button class="btn sm" type="button" data-act="af-add" data-kind="recipe" data-id="${r.id}" aria-label="Add ${esc(r.name)}">${icon('plus')}</button></li>`).join('')}</ul></div>
    <form id="af-custom" role="tabpanel" aria-labelledby="tab-custom" hidden data-form="af-custom">
      <div class="field"><label for="cf-name">Food name</label><input id="cf-name" name="name" type="text" required maxlength="60"></div>
      <div class="grid-2"><div class="field"><label for="cf-kcal">Calories</label><input id="cf-kcal" name="kcal" type="number" min="0" max="5000" required inputmode="numeric"></div>
        <div class="field"><label for="cf-p">Protein (g)</label><input id="cf-p" name="p" type="number" min="0" max="500" step="0.1" value="0" inputmode="decimal"></div>
        <div class="field"><label for="cf-c">Carbs (g)</label><input id="cf-c" name="c" type="number" min="0" max="800" step="0.1" value="0" inputmode="decimal"></div>
        <div class="field"><label for="cf-f">Fat (g)</label><input id="cf-f" name="f" type="number" min="0" max="400" step="0.1" value="0" inputmode="decimal"></div></div>
      <button class="btn block" type="submit">Add custom food</button></form>`;
}
function addFoodEntry(k, entry) { day(k).foods.push({ ...entry, uid: uid() }); save(); }
function viewPlan() {
  const k = UI.eatDate, t = targets(), plan = planFor(k), pt = planTotals(plan);
  const ingredients = [...new Set(plan.items.filter((i) => i.kind === 'recipe').flatMap((i) => recipeById[i.ref]?.ingredients || []))];
  return `<div class="page-head"><h1>Meal plan</h1><p>Built from ${DIET_LABEL[S.profile.diet].toLowerCase()} recipes to hit ${t.kcal} kcal and ${t.protein} g protein.</p></div>
    ${eatTabs('/eat/plan')}${dateNav()}
    <div class="card hero" style="margin-bottom:16px"><div class="grid-stats">
      <div class="stat"><div class="v">${r0(pt.kcal)}</div><div class="k">kcal (target ${t.kcal})</div></div>
      <div class="stat"><div class="v">${r0(pt.p)} g</div><div class="k">Protein (${t.protein})</div></div>
      <div class="stat"><div class="v">${r0(pt.c)} g</div><div class="k">Carbs (${t.carbs})</div></div>
      <div class="stat"><div class="v">${r0(pt.f)} g</div><div class="k">Fat (${t.fat})</div></div></div>
      <div class="row wrap" style="margin-top:14px"><button class="btn" type="button" data-act="plan-log-all">${icon('check')} Log whole day</button>
        <button class="btn ghost" type="button" data-act="plan-regen">${icon('refresh')} New plan</button></div></div>
    <div class="stack">${plan.items.map((i, idx) => {
      const dd = planItemData(i); if (!dd) return '';
      const m = MEALS.find((x) => x.id === i.meal);
      return `<div class="card"><div class="row" style="align-items:flex-start">
        <div class="grow"><div class="eyebrow">${i.kind === 'food' ? 'Protein top-up' : m.label}</div>
          <h3 style="margin:0">${i.kind === 'recipe' ? `<a href="#/recipe/${i.ref}" style="color:inherit">${esc(dd.name)}</a>` : esc(dd.name)}</h3>
          <p class="small muted num" style="margin:4px 0 0">${i.qty} serving${i.qty === 1 ? '' : 's'} · ${r0(dd.kcal * i.qty)} kcal · P ${r0(dd.p * i.qty)} · C ${r0(dd.c * i.qty)} · F ${r0(dd.f * i.qty)}</p></div></div>
        <div class="row wrap" style="margin-top:10px">
          <button class="btn sm" type="button" data-act="plan-log" data-i="${idx}">${icon('plus')} Log</button>
          ${i.kind === 'recipe' ? `<button class="btn ghost sm" type="button" data-act="plan-swap" data-i="${idx}">${icon('refresh')} Swap</button>` : ''}
          <span class="row" style="gap:4px"><button class="btn ghost sm" type="button" data-act="plan-qty" data-i="${idx}" data-n="-0.5" aria-label="Fewer servings">${icon('minus')}</button>
          <button class="btn ghost sm" type="button" data-act="plan-qty" data-i="${idx}" data-n="0.5" aria-label="More servings">${icon('plus')}</button></span></div></div>`;
    }).join('')}</div>
    ${ingredients.length ? `<details class="card" style="margin-top:16px"><summary style="cursor:pointer"><b>${icon('cart')} Shopping list for this day</b></summary>
      <ul class="checklist" style="margin-top:10px">${ingredients.map((s, i) => `<li><label><input type="checkbox" id="shop-${i}"><span>${esc(s)}</span></label></li>`).join('')}</ul></details>` : ''}`;
}
function recipeResults() {
  const { q, diet, meal, sort, fav } = UI.recipes; const qq = q.trim().toLowerCase();
  let list = RECIPES.filter((r) => (diet === 'all' || r.diet === diet) && (meal === 'all' || r.meal === meal) && (!fav || S.favorites.includes(r.id))
    && (!qq || r.name.toLowerCase().includes(qq) || r.tags.join(' ').toLowerCase().includes(qq) || r.ingredients.join(' ').toLowerCase().includes(qq)));
  const sorters = { protein: (a, b) => b.p - a.p, density: (a, b) => b.p / b.kcal - a.p / a.kcal, kcal: (a, b) => a.kcal - b.kcal, time: (a, b) => a.time - b.time, name: (a, b) => a.name.localeCompare(b.name) };
  list = list.sort(sorters[sort]);
  if (!list.length) return emptyState('search', fav ? 'No saved recipes yet' : 'No recipes match', fav ? 'Tap the heart on any recipe to save it here.' : 'Try clearing a filter.');
  return `<p class="small muted" aria-live="polite">${list.length} recipe${list.length === 1 ? '' : 's'}</p>
    <div class="grid-auto">${list.map((r) => `<article class="card tight"><a class="card-link recipe-card" href="#/recipe/${r.id}" style="border:0">
      ${recipeArt(r)}<div class="row wrap" style="gap:6px">${dietBadge(r.diet)}<span class="badge">${icon('clock', 'icon')}${r.time} min</span></div>
      <h3 style="margin:0">${esc(r.name)}</h3>
      <div class="kv"><span><b>${r.kcal}</b> kcal</span><span style="color:var(--protein)"><b style="color:inherit">${r.p} g</b> protein</span><span>C <b>${r.c}</b></span><span>F <b>${r.f}</b></span></div></a></article>`).join('')}</div>`;
}
function viewRecipes() {
  const { q, diet, meal, sort, fav } = UI.recipes;
  const chip = (act, v, cur, label) => `<button type="button" class="chip" data-act="${act}" data-v="${v}" aria-pressed="${cur === v}">${label}</button>`;
  return `<div class="page-head"><h1>Recipes</h1><p>${RECIPES.length} Indian high-protein recipes with calories and macros per serving.</p></div>
    ${eatTabs('/recipes')}
    <div class="row" style="margin-bottom:12px"><div class="search grow">${icon('search')}<label class="sr-only" for="rec-q">Search recipes or ingredients</label>
      <input id="rec-q" type="search" placeholder="Search recipes or ingredients" value="${esc(q)}" data-input="rec-q" autocomplete="off"></div>
      <label class="sr-only" for="rec-sort">Sort recipes</label><select id="rec-sort" data-change="rec-sort" style="width:auto">
        ${[['protein', 'Most protein'], ['density', 'Protein per kcal'], ['kcal', 'Fewest kcal'], ['time', 'Quickest'], ['name', 'A–Z']].map(([v, l]) => `<option value="${v}" ${sort === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="chips" role="group" aria-label="Diet filter">${chip('rec-diet', 'all', diet, 'All')}${chip('rec-diet', 'veg', diet, 'Veg')}${chip('rec-diet', 'egg', diet, 'Egg')}${chip('rec-diet', 'nonveg', diet, 'Non-veg')}
      <button type="button" class="chip" data-act="rec-fav" aria-pressed="${fav}">${icon('heart', 'icon')} Saved</button></div>
    <div class="chips" role="group" aria-label="Meal filter" style="margin-bottom:10px">${chip('rec-meal', 'all', meal, 'Any meal')}${MEALS.map((m) => chip('rec-meal', m.id, meal, m.label)).join('')}</div>
    <div id="rec-results">${recipeResults()}</div>`;
}
function viewRecipe(id) {
  const r = recipeById[id]; if (!r) return emptyState('info', 'Recipe not found', '', '<a class="btn" href="#/recipes">All recipes</a>');
  const q = UI.recipeQty[id] || 1, fav = S.favorites.includes(id);
  const allowed = allowedRecipes().some((x) => x.id === id);
  return `<a class="link-btn" href="#/recipes">${icon('back')} Recipes</a>
    <div class="grid md-2" style="align-items:start">
      <div>${recipeArt(r).replace('class="recipe-art"', 'class="recipe-art" style="height:200px;font-size:5rem"')}</div>
      <div><div class="row wrap" style="gap:6px;margin-bottom:8px">${dietBadge(r.diet)}<span class="badge">${MEALS.find((m) => m.id === r.meal).label}</span><span class="badge">${icon('clock')}${r.time} min</span>${r.tags.map((t) => `<span class="badge accent">${esc(t)}</span>`).join('')}</div>
        <div class="row" style="align-items:flex-start"><h1 class="grow">${esc(r.name)}</h1>
          <button class="icon-btn fav-btn" type="button" data-act="fav" data-id="${id}" aria-pressed="${fav}" aria-label="${fav ? 'Remove from saved' : 'Save recipe'}">${icon('heart')}</button></div>
        ${!allowed ? `<p class="callout small">Not in your ${DIET_LABEL[S.profile.diet].toLowerCase()} preference — shown because you opened it.</p>` : ''}
        <div class="row" style="margin:10px 0"><span class="label" style="margin:0" id="srv-l">Servings</span>
          <div class="stepper" role="group" aria-labelledby="srv-l"><button class="btn ghost sm" type="button" data-act="recipe-qty" data-id="${id}" data-n="-0.5" aria-label="Fewer servings">${icon('minus')}</button>
          <b class="num" style="min-width:36px;text-align:center" aria-live="polite">${q}</b>
          <button class="btn ghost sm" type="button" data-act="recipe-qty" data-id="${id}" data-n="0.5" aria-label="More servings">${icon('plus')}</button></div></div>
        <div class="grid-stats"><div class="stat"><div class="v">${r0(r.kcal * q)}</div><div class="k">kcal</div></div>
          <div class="stat"><div class="v" style="color:var(--protein)">${r0(r.p * q)} g</div><div class="k">Protein</div></div>
          <div class="stat"><div class="v" style="color:var(--carbs)">${r0(r.c * q)} g</div><div class="k">Carbs</div></div>
          <div class="stat"><div class="v" style="color:var(--fat)">${r0(r.f * q)} g</div><div class="k">Fat</div></div></div>
        <div class="row wrap" style="margin-top:14px"><button class="btn" type="button" data-act="recipe-log" data-id="${id}">${icon('plus')} Log ${q} serving${q === 1 ? '' : 's'} today</button></div></div></div>
    <div class="grid md-2" style="margin-top:18px">
      <div class="card"><h2>Ingredients</h2><p class="small muted">For 1 serving. Tick them off as you cook.</p>
        <ul class="checklist">${r.ingredients.map((s, i) => `<li><label><input type="checkbox" id="ing-${i}"><span>${esc(s)}</span></label></li>`).join('')}</ul></div>
      <div class="card"><h2>Method</h2><ol class="ol-steps">${r.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></div></div>`;
}

/* =============== Progress =============== */
function viewProgress() {
  const p = S.profile, ws = S.weights.slice().sort((a, b) => a.date.localeCompare(b.date));
  const lw = ws[ws.length - 1], first = ws[0];
  const cutoff = UI.weightRange ? addDays(todayKey(), -UI.weightRange) : '0000';
  const pts = ws.filter((w) => w.date >= cutoff).map((w) => ({ x: parseKey(w.date).getTime(), y: w.kg }));
  const toGo = lw ? r1(Math.abs(lw.kg - p.goalWeight)) : 0;
  const weekAvg = (from, to) => { const xs = ws.filter((w) => w.date > from && w.date <= to); return xs.length ? xs.reduce((a, w) => a + w.kg, 0) / xs.length : null; };
  const t0 = todayKey(), a1 = weekAvg(addDays(t0, -7), t0), a0 = weekAvg(addDays(t0, -14), addDays(t0, -7));
  const rate = a1 && a0 ? r1(a1 - a0) : null;
  // weekly workouts last 8 weeks
  const weeks = Array.from({ length: 8 }, (_, i) => { const end = addDays(t0, -7 * (7 - i)), start = addDays(end, -6); return { label: fmtDate(start, { day: 'numeric', month: 'short' }), n: S.workouts.filter((w) => w.date >= start && w.date <= end).length }; });
  const maxW = Math.max(currentProgram().days, ...weeks.map((w) => w.n));
  const t = targets();
  const last7 = Array.from({ length: 7 }, (_, i) => { const k = addDays(t0, i - 6); return { k, kcal: totals(peekDay(k)).kcal }; });
  const prs = [...new Set(S.workouts.flatMap((w) => w.exercises.map((e) => e.id)))].map((id) => ({ id, b: bestFor(id) })).filter((x) => x.b).sort((a, b) => b.b.e1rm - a.b.e1rm).slice(0, 8);
  const ms = S.measures.slice().sort((a, b) => a.date.localeCompare(b.date));
  const mFirst = ms[0], mLast = ms[ms.length - 1];
  const mFields = [['waist', 'Waist'], ['chest', 'Chest'], ['arm', 'Arm'], ['hips', 'Hips'], ['thigh', 'Thigh'], ['neck', 'Neck']];

  return `<div class="page-head"><h1>Progress</h1><p>Judge the trend, not the day.</p></div>
    <div class="grid-stats" style="margin-bottom:16px">
      <div class="stat"><div class="v">${first ? first.kg : p.startWeight}</div><div class="k">Start (kg)</div></div>
      <div class="stat"><div class="v">${lw ? lw.kg : '—'}</div><div class="k">Current (kg)</div></div>
      <div class="stat"><div class="v">${lw && first ? (lw.kg - first.kg > 0 ? '+' : '') + r1(lw.kg - first.kg) : '0'}</div><div class="k">Total change</div></div>
      <div class="stat"><div class="v">${toGo}</div><div class="k">kg to goal</div></div>
      <div class="stat"><div class="v">${rate == null ? '—' : (rate > 0 ? '+' : '') + rate}</div><div class="k">kg / week (avg)</div></div>
      <div class="stat"><div class="v">${lw ? r1(bmi(lw.kg, p.height)) : '—'}</div><div class="k">BMI</div></div>
    </div>
    <div class="card"><div class="row between wrap"><h2 style="margin:0">Body weight</h2>
      <div class="chips" role="group" aria-label="Chart range">${[[30, '1M'], [90, '3M'], [182, '6M'], [0, 'All']].map(([v, l]) => `<button type="button" class="chip" data-act="w-range" data-v="${v}" aria-pressed="${UI.weightRange === v}">${l}</button>`).join('')}</div></div>
      ${pts.length >= 2 ? `${lineChart(pts, { goal: p.goalWeight, label: 'Body weight' })}<div class="legend"><span><i style="background:var(--accent)"></i>Daily weight</span><span><i style="background:var(--good)"></i>7-day average</span><span><i style="background:var(--good);height:2px"></i>Goal ${p.goalWeight} kg</span></div>`
        : emptyState('chart', 'Log a few weigh-ins', 'Your chart appears after two entries. Weigh in each morning after the bathroom.')}
      <form class="row wrap" style="margin-top:14px" data-form="weight">
        <div class="grow" style="min-width:130px"><label for="w-date" class="small">Date</label><input id="w-date" name="date" type="date" value="${todayKey()}" max="${todayKey()}" required></div>
        <div class="grow" style="min-width:110px"><label for="w-kg" class="small">Weight (kg)</label><input id="w-kg" name="kg" type="number" inputmode="decimal" step="0.1" min="30" max="250" required></div>
        <button class="btn" type="submit" style="align-self:flex-end">Save</button></form>
      ${ws.length ? `<details style="margin-top:12px"><summary class="small" style="cursor:pointer;font-weight:700">All entries (${ws.length})</summary><ul class="list">${ws.slice().reverse().map((w) => `<li><span class="grow">${fmtDate(w.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span><b class="num">${w.kg} kg</b><button class="icon-btn" type="button" data-act="del-weight" data-date="${w.date}" aria-label="Delete entry for ${fmtDate(w.date)}">${icon('trash')}</button></li>`).join('')}</ul></details>` : ''}
    </div>

    <div class="grid md-2" style="margin-top:16px">
      <div class="card"><h2>Workouts per week</h2>
        <div class="week-bars" role="img" aria-label="Workouts per week for the last 8 weeks: ${weeks.map((w) => w.n).join(', ')}">${weeks.map((w) => `<div><span class="num">${w.n}</span><span class="b ${w.n ? '' : 'off'}" style="height:${(w.n / maxW) * 80 + 4}%"></span><span>${w.label.split(' ')[0]}</span></div>`).join('')}</div></div>
      <div class="card"><h2>Calories, last 7 days</h2>
        <div class="week-bars" role="img" aria-label="Calories eaten in the last 7 days against a ${t.kcal} kcal target: ${last7.map((x) => r0(x.kcal)).join(', ')}">${last7.map((x) => `<div><span class="num">${x.kcal ? r0(x.kcal / 100) / 10 + 'k' : '–'}</span><span class="b ${x.kcal ? '' : 'off'}" style="height:${clamp(x.kcal / (t.kcal * 1.3), 0, 1) * 80 + 4}%;${x.kcal > t.kcal * 1.08 ? 'background:var(--danger)' : x.kcal >= t.kcal * 0.85 ? 'background:var(--good)' : ''}"></span><span>${fmtDate(x.k, { weekday: 'narrow' })}</span></div>`).join('')}</div>
        <p class="tiny muted" style="margin:8px 0 0">Green = on target · red = over by 8%+</p></div>
    </div>

    <div class="card" style="margin-top:16px"><h2>${icon('trophy')} Personal records</h2>
      ${prs.length ? `<table class="data"><thead><tr><th scope="col">Exercise</th><th scope="col">Best set</th><th scope="col">Est. 1RM</th></tr></thead><tbody>${prs.map(({ id, b }) => `<tr><td><a href="#/exercise/${id}">${esc(exById[id]?.name || id)}</a></td><td class="num">${b.w} kg × ${b.r}</td><td class="num">${r1(b.e1rm)} kg</td></tr>`).join('')}</tbody></table>`
        : emptyState('trophy', 'No records yet', 'Your best lifts will appear here as you log workouts.')}</div>

    <div class="card" style="margin-top:16px"><h2>${icon('ruler')} Body measurements (cm)</h2>
      <p class="small muted">Measure every 2 weeks, in the morning. A shrinking waist with steady arms means you’re losing fat, not muscle.</p>
      ${mLast ? `<table class="data" style="margin-bottom:12px"><thead><tr><th scope="col">Part</th><th scope="col">Latest</th><th scope="col">Change</th></tr></thead><tbody>${mFields.filter(([k]) => mLast[k]).map(([k, l]) => { const ch = mFirst[k] ? r1(mLast[k] - mFirst[k]) : 0; return `<tr><td>${l}</td><td class="num">${mLast[k]}</td><td class="num">${ch > 0 ? '+' : ''}${ch}</td></tr>`; }).join('')}</tbody></table><p class="tiny muted">Latest: ${fmtDate(mLast.date)} · since ${fmtDate(mFirst.date)}</p>` : ''}
      <form data-form="measure"><div class="grid-2" style="grid-template-columns:repeat(auto-fill,minmax(110px,1fr))">
        ${mFields.map(([k, l]) => `<div class="field"><label for="m-${k}">${l}</label><input id="m-${k}" name="${k}" type="number" inputmode="decimal" step="0.1" min="10" max="250" placeholder="${mLast && mLast[k] ? mLast[k] : ''}"></div>`).join('')}</div>
        <button class="btn" type="submit">Save measurements</button></form></div>`;
}

/* =============== More, tools, guides, settings =============== */
let installEvt = null;
function viewMore() {
  const items = [
    ['#/tools', 'calc', 'Calculators', 'BMI, calories, body fat, 1RM, plates'],
    ['#/guides', 'book', 'Guides', 'Fat loss, muscle, protein, supplements'],
    ['#/recipes', 'bowl', 'Recipes', `${RECIPES.length} high-protein Indian dishes`],
    ['#/train/library', 'dumbbell', 'Exercise library', `${EXERCISES.length} exercises with form cues`],
    ['#/train/programs', 'list', 'Programs', `${PROGRAMS.length} gym and home plans`],
    ['#/settings', 'settings', 'Settings & data', 'Profile, theme, backup and restore'],
  ];
  return `<div class="page-head"><h1>More</h1><p>Everything else in FitForge.</p></div>
    <div class="grid-auto">${items.map(([h, ic, t, s]) => `<a class="card card-link row" href="${h}"><span class="thumb">${icon(ic)}</span><span class="grow"><b>${t}</b><br><span class="small muted">${s}</span></span>${icon('chevron')}</a>`).join('')}
      ${installEvt ? `<button class="card card-link row" type="button" data-act="install" style="font:inherit;color:inherit;text-align:left;cursor:pointer"><span class="thumb">${icon('phone')}</span><span class="grow"><b>Install app</b><br><span class="small muted">Add FitForge to your home screen</span></span></button>` : ''}</div>
    <div class="card" style="margin-top:16px"><h2>${icon('phone')} Use it like an app</h2><p class="small muted" style="margin:0">On iPhone: tap Share → <b>Add to Home Screen</b>. On Android: open the browser menu → <b>Install app</b>. FitForge then opens full screen and works offline.</p></div>
    <p class="tiny muted" style="margin-top:16px">FitForge gives general fitness information, not medical advice. Check with a doctor before starting a new diet or training plan, especially if you have a health condition.</p>`;
}
function viewTools() {
  const p = currentProfile();
  const num = (id, name, label, val, attrs = '') => `<div class="field"><label for="${id}">${label}</label><input id="${id}" name="${name}" type="number" inputmode="decimal" value="${val ?? ''}" ${attrs}></div>`;
  const sex = (id) => `<div class="field"><label for="${id}">Sex</label><select id="${id}" name="sex"><option value="male" ${p.sex !== 'female' ? 'selected' : ''}>Male</option><option value="female" ${p.sex === 'female' ? 'selected' : ''}>Female</option></select></div>`;
  return `<a class="link-btn" href="#/more">${icon('back')} More</a>
    <div class="page-head"><h1>Calculators</h1><p>Prefilled with your profile. Results update as you type.</p></div>
    <div class="grid md-2">
      <form class="card" data-calc="tdee"><h2>${icon('flame')} Calories & macros</h2>
        <div class="grid-2">${sex('t-sex')}${num('t-age', 'age', 'Age', p.age, 'min="14" max="90"')}${num('t-h', 'height', 'Height (cm)', p.height)}${num('t-w', 'weight', 'Weight (kg)', p.weight, 'step="0.1"')}</div>
        <div class="grid-2"><div class="field"><label for="t-act">Activity</label><select id="t-act" name="activity">${Object.entries(ACTIVITY).map(([k, a]) => `<option value="${k}" ${p.activity === k ? 'selected' : ''}>${a.label}</option>`).join('')}</select></div>
          <div class="field"><label for="t-goal">Goal</label><select id="t-goal" name="goal">${Object.entries(GOALS).map(([k, g]) => `<option value="${k}" ${p.goal === k ? 'selected' : ''}>${g.short}</option>`).join('')}</select></div></div>
        <output class="block" aria-live="polite" data-out></output></form>

      <form class="card" data-calc="bmi"><h2>${icon('user')} BMI & healthy weight</h2>
        <div class="grid-2">${num('b-h', 'height', 'Height (cm)', p.height)}${num('b-w', 'weight', 'Weight (kg)', p.weight, 'step="0.1"')}</div>
        <output aria-live="polite" data-out></output>
        <p class="tiny muted" style="margin:8px 0 0">BMI doesn’t know muscle from fat — muscular people often read “overweight”. Use waist size and body fat too.</p></form>

      <form class="card" data-calc="bodyfat"><h2>${icon('ruler')} Body fat (US Navy method)</h2>
        <div class="grid-2">${sex('bf-sex')}${num('bf-h', 'height', 'Height (cm)', p.height)}${num('bf-waist', 'waist', 'Waist at navel (cm)', S.measures.at(-1)?.waist, 'step="0.1"')}${num('bf-neck', 'neck', 'Neck (cm)', S.measures.at(-1)?.neck, 'step="0.1"')}${num('bf-hips', 'hips', 'Hips (cm, women)', S.measures.at(-1)?.hips, 'step="0.1"')}</div>
        <output aria-live="polite" data-out></output></form>

      <form class="card" data-calc="orm"><h2>${icon('trophy')} One-rep max</h2>
        <div class="grid-2">${num('o-w', 'w', 'Weight lifted (kg)', 60, 'step="0.5"')}${num('o-r', 'r', 'Reps done', 8, 'min="1" max="20"')}</div>
        <output aria-live="polite" data-out></output></form>

      <form class="card" data-calc="plates"><h2>${icon('dumbbell')} Plate loader</h2>
        <div class="grid-2">${num('pl-t', 'target', 'Target weight (kg)', 80, 'step="2.5"')}${num('pl-b', 'bar', 'Bar weight (kg)', 20, 'step="0.5"')}</div>
        <output aria-live="polite" data-out></output></form>

      <form class="card" data-calc="timeline"><h2>${icon('calendar')} Goal timeline</h2>
        <div class="grid-2">${num('tl-now', 'now', 'Current weight (kg)', p.weight, 'step="0.1"')}${num('tl-goal', 'goal', 'Goal weight (kg)', p.goalWeight, 'step="0.1"')}</div>
        <div class="field"><label for="tl-rate">Pace (kg per week)</label><select id="tl-rate" name="rate"><option value="0.25">0.25 · gentle</option><option value="0.5" selected>0.5 · recommended</option><option value="0.75">0.75 · aggressive</option><option value="1">1.0 · very aggressive</option></select></div>
        <output aria-live="polite" data-out></output></form>
    </div>`;
}
const CALC = {
  tdee(f) {
    const v = Object.fromEntries(new FormData(f)); const p = { ...v, age: +v.age, height: +v.height, weight: +v.weight };
    if (!(p.age && p.height && p.weight)) return out(f, '<p class="muted">Fill in all fields.</p>');
    const t = targetsFor(p);
    out(f, `<div class="grid-stats"><div class="stat"><div class="v">${t.bmr}</div><div class="k">BMR</div></div><div class="stat"><div class="v">${t.tdee}</div><div class="k">Maintenance</div></div><div class="stat"><div class="v" style="color:var(--accent)">${t.kcal}</div><div class="k">Your target</div></div></div>
      <p class="small" style="margin:10px 0 0">Protein <b>${t.protein} g</b> · Carbs <b>${t.carbs} g</b> · Fat <b>${t.fat} g</b> · Water <b>${t.waterL} L</b></p>`);
  },
  bmi(f) {
    const h = +f.elements.height.value, w = +f.elements.weight.value; if (!(h && w)) return out(f, '');
    const b = bmi(w, h), lo = r1(18.5 * (h / 100) ** 2), hi = r1(24.9 * (h / 100) ** 2);
    out(f, `<div class="result">${r1(b)}</div><p class="muted" style="margin:0">${bmiLabel(b)} · healthy range for your height: <b>${lo}–${hi} kg</b></p>`);
  },
  bodyfat(f) {
    const v = Object.fromEntries(new FormData(f)); const bf = navyBodyFat({ sex: v.sex, height: +v.height, waist: +v.waist, neck: +v.neck, hips: +v.hips });
    if (!isFinite(bf) || bf <= 0 || bf > 70) return out(f, '<p class="muted">Enter waist and neck (and hips for women).</p>');
    const cat = v.sex === 'female' ? (bf < 21 ? 'Athletic' : bf < 25 ? 'Fit' : bf < 32 ? 'Average' : 'Above average') : (bf < 10 ? 'Ripped / stage lean' : bf < 14 ? 'Athletic — abs visible' : bf < 18 ? 'Fit' : bf < 25 ? 'Average' : 'Above average');
    out(f, `<div class="result">${r1(bf)}%</div><p class="muted" style="margin:0">${cat}. Most men see clear abs around 10–12%.</p>`);
  },
  orm(f) {
    const w = +f.elements.w.value, r = +f.elements.r.value; if (!(w && r)) return out(f, '');
    const m = e1rm(w, r);
    out(f, `<div class="result">${r1(m)} kg</div><table class="data" style="margin-top:8px"><thead><tr><th scope="col">% of max</th><th scope="col">Weight</th><th scope="col">≈ Reps</th></tr></thead><tbody>
      ${[[95, 2], [90, 4], [85, 6], [80, 8], [75, 10], [70, 12], [60, 15]].map(([pc, rr]) => `<tr><td>${pc}%</td><td class="num">${r1(Math.round((m * pc) / 100 / 2.5) * 2.5)} kg</td><td>${rr}</td></tr>`).join('')}</tbody></table>`);
  },
  plates(f) {
    const t = +f.elements.target.value, b = +f.elements.bar.value; if (!(t > 0) || b < 0) return out(f, '');
    if (t < b) return out(f, '<p class="muted">Target is lighter than the bar.</p>');
    let side = (t - b) / 2; const plates = [25, 20, 15, 10, 5, 2.5, 1.25], used = [];
    for (const pl of plates) while (side >= pl - 1e-9) { used.push(pl); side -= pl; }
    out(f, `<p style="margin:0">Each side: <b>${used.length ? used.join(' + ') : 'just the bar'}</b>${side > 0.01 ? ` <span class="muted">(${r1(side * 2)} kg short — closest load ${r1(t - side * 2)} kg)</span>` : ''}</p>`);
  },
  timeline(f) {
    const now = +f.elements.now.value, goal = +f.elements.goal.value, rate = +f.elements.rate.value; if (!(now && goal && rate)) return out(f, '');
    const weeks = Math.abs(now - goal) / rate, date = new Date(Date.now() + weeks * 7 * 86400000);
    const pts = [0, 4, 8, 12, 16, 20, 26].filter((w) => w <= Math.ceil(weeks) + 4).map((w) => ({ w, kg: r1(now > goal ? Math.max(goal, now - rate * w) : Math.min(goal, now + rate * w)) }));
    out(f, `<p style="margin:0">About <b>${Math.ceil(weeks)} weeks</b> — around <b>${date.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</b>.</p>
      <table class="data" style="margin-top:8px"><thead><tr><th scope="col">Week</th><th scope="col">Expected weight</th></tr></thead><tbody>${pts.map((p) => `<tr><td>${p.w}</td><td class="num">${p.kg} kg</td></tr>`).join('')}</tbody></table>
      ${rate > 0.75 ? '<p class="tiny muted" style="margin:8px 0 0">Fast cuts cost muscle. 0.5 kg a week keeps more of your hard-earned size.</p>' : ''}`);
  },
};
function out(f, html) { const o = f.querySelector('[data-out]'); if (o) o.innerHTML = html; }

function viewGuides() {
  return `<a class="link-btn" href="#/more">${icon('back')} More</a>
    <div class="page-head"><h1>Guides</h1><p>Short, honest reads on what actually works.</p></div>
    <div class="grid-auto">${GUIDES.map((g) => `<a class="card card-link" href="#/guide/${g.id}"><span class="thumb">${icon(g.icon)}</span><h2 style="margin:12px 0 4px">${esc(g.title)}</h2><p class="small muted" style="margin:0">${g.mins} min read</p></a>`).join('')}</div>`;
}
function viewGuide(id) {
  const g = GUIDES.find((x) => x.id === id); if (!g) return emptyState('info', 'Guide not found', '', '<a class="btn" href="#/guides">All guides</a>');
  const i = GUIDES.indexOf(g), next = GUIDES[(i + 1) % GUIDES.length];
  return `<a class="link-btn" href="#/guides">${icon('back')} Guides</a>
    <article class="card article" style="max-width:720px"><div class="eyebrow">${g.mins} min read</div><h1>${esc(g.title)}</h1>${g.body.map((p) => `<p>${esc(p)}</p>`).join('')}</article>
    <a class="card card-link row" href="#/guide/${next.id}" style="max-width:720px;margin-top:14px"><span class="grow"><span class="small muted">Next guide</span><br><b>${esc(next.title)}</b></span>${icon('chevron')}</a>`;
}
function viewSettings() {
  const p = S.profile;
  return `<div class="page-head"><h1>Settings</h1><p>Your profile, preferences and data.</p></div>
    <form class="card" data-form="profile"><h2>Profile</h2>${fAbout(p)}${fLifestyle(p)}${fTraining(p)}
      <p class="small muted">Weight here is your starting weight. Log new weigh-ins on the Progress page.</p>
      <button class="btn" type="submit">Save profile</button></form>
    <div class="card" style="margin-top:16px"><h2>Appearance</h2>
      <div class="radio-cards" role="radiogroup" aria-label="Colour theme">${['dark', 'light'].map((th) => `<label><input type="radio" name="theme" value="${th}" data-change="theme" ${S.settings.theme === th ? 'checked' : ''}><span>${th === 'dark' ? 'Dark' : 'Light'}</span></label>`).join('')}</div></div>
    <div class="card" style="margin-top:16px"><h2>Your data</h2>
      <p class="small muted">Everything is stored only in this browser. Back it up to move to a new phone or before clearing your browser.</p>
      <div class="row wrap"><button class="btn ghost" type="button" data-act="export">${icon('download')} Download backup</button>
        <label class="btn ghost" for="import-file" style="margin:0">${icon('upload')} Restore backup</label>
        <input id="import-file" type="file" accept="application/json,.json" class="sr-only" data-change="import"></div>
      <hr class="divider"><button class="btn danger" type="button" data-act="reset">${icon('trash')} Erase all data</button></div>
    <p class="tiny muted" style="margin-top:16px">FitForge v1.0 · General fitness information only, not medical advice.</p>`;
}

/* =============== Actions =============== */
const ACT = {
  'close-modal': () => closeModal(),
  'confirm-yes': () => runConfirm(),
  'toggle-theme': () => { S.settings.theme = S.settings.theme === 'dark' ? 'light' : 'dark'; applyTheme(); save(); if (location.hash === '#/settings') refresh(); },
  'onboard-back': () => { UI.onboard.step = Math.max(0, UI.onboard.step - 1); render(); },
  'onboard-finish': () => {
    const p = normaliseProfile(UI.onboard.data);
    S.profile = { ...p, startDate: todayKey(), startWeight: p.weight };
    S.program = { id: recommendProgram(p), next: 0 };
    S.weights = [{ date: todayKey(), kg: p.weight }];
    save(); UI.onboard = { step: 0, data: {} }; toast('Welcome to FitForge! 💪'); go('#/home');
  },
  'start-workout': (el) => startWorkout(el.dataset.prog, Number(el.dataset.day)),
  'use-program': (el) => { S.program = { id: el.dataset.id, next: 0 }; save(); toast(`Switched to ${programById[el.dataset.id].name}`); go('#/train'); },
  'habit': (el) => {
    const k = todayKey(), id = el.dataset.id, d = day(k);
    if (habitAuto(k, id) && !d.habits[id]) { toast('Already done — counted from your logs.'); return; }
    d.habits[id] = !d.habits[id]; save(); refresh();
  },
  'water': (el) => { const d = day(todayKey()); d.water = clamp(d.water + Number(el.dataset.n), 0, 40); save(); refresh(); },
  'water-set': (el) => { const d = day(todayKey()); d.water = clamp(Number(el.dataset.n), 0, 40); save(); refresh(); },
  'lib-muscle': (el) => { UI.library.muscle = el.dataset.v; refreshChips(el); $('#lib-results').innerHTML = libraryResults(); },
  'lib-equip': (el) => { UI.library.equip = el.dataset.v; refreshChips(el); $('#lib-results').innerHTML = libraryResults(); },
  'rec-diet': (el) => { UI.recipes.diet = el.dataset.v; refreshChips(el); $('#rec-results').innerHTML = recipeResults(); },
  'rec-meal': (el) => { UI.recipes.meal = el.dataset.v; refreshChips(el); $('#rec-results').innerHTML = recipeResults(); },
  'rec-fav': (el) => { UI.recipes.fav = !UI.recipes.fav; el.setAttribute('aria-pressed', UI.recipes.fav); $('#rec-results').innerHTML = recipeResults(); },
  'fav': (el) => { const id = el.dataset.id, i = S.favorites.indexOf(id); if (i >= 0) S.favorites.splice(i, 1); else S.favorites.push(id); save(); toast(i >= 0 ? 'Removed from saved' : 'Saved to your recipes'); refresh(); },
  'recipe-qty': (el) => { const id = el.dataset.id; UI.recipeQty[id] = clamp((UI.recipeQty[id] || 1) + Number(el.dataset.n), 0.5, 6); refresh(); },
  'recipe-log': (el) => { const r = recipeById[el.dataset.id], q = UI.recipeQty[r.id] || 1; addFoodEntry(todayKey(), { name: r.name, kcal: r.kcal, p: r.p, c: r.c, f: r.f, qty: q, meal: r.meal }); toast(`Logged ${r.name} to ${MEALS.find((m) => m.id === r.meal).label.toLowerCase()}`); },
  'eat-date': (el) => { UI.eatDate = addDays(UI.eatDate, Number(el.dataset.n)); refresh(); },
  'add-food': (el) => { UI.addMeal = el.dataset.meal || mealNow(); UI.afQty = 1; openModal('Log food', addFoodBody()); },
  'af-qty': (el) => { UI.afQty = Number(el.dataset.v); $$('[data-act="af-qty"]').forEach((b) => { const on = b === el; b.setAttribute('aria-pressed', on); b.setAttribute('aria-checked', on); }); },
  'af-tab': (el) => {
    const v = el.dataset.v;
    $$('[data-act="af-tab"]').forEach((b) => b.setAttribute('aria-selected', b === el));
    ['foods', 'recipes', 'custom'].forEach((x) => { $('#af-' + x).hidden = x !== v; });
    $('#af-search-wrap').hidden = v === 'custom';
  },
  'af-add': (el) => {
    const meal = $('#af-meal').value, qty = UI.afQty || 1, k = location.hash.startsWith('#/eat') ? UI.eatDate : todayKey();
    let e;
    if (el.dataset.kind === 'food') { const f = FOODS[Number(el.dataset.i)]; e = { name: `${f.name} (${f.serving})`, kcal: f.kcal, p: f.p, c: f.c, f: f.f }; }
    else { const r = recipeById[el.dataset.id]; e = { name: r.name, kcal: r.kcal, p: r.p, c: r.c, f: r.f }; }
    addFoodEntry(k, { ...e, qty, meal }); toast(`Added ${qty}× ${e.name}`); refresh();
  },
  'del-food': (el) => { const d = day(UI.eatDate); d.foods = d.foods.filter((f) => f.uid !== el.dataset.uid); save(); refresh(); },
  'copy-yesterday': () => {
    const prev = peekDay(addDays(UI.eatDate, -1));
    if (!prev.foods.length) { toast('Nothing logged on the previous day.'); return; }
    prev.foods.forEach((f) => addFoodEntry(UI.eatDate, { ...f, uid: undefined })); toast(`Copied ${prev.foods.length} items`); refresh();
  },
  'plan-regen': () => { S.plans[UI.eatDate] = generatePlan(); save(); refresh(); toast('Fresh plan ready'); },
  'plan-swap': (el) => {
    const plan = planFor(UI.eatDate), i = Number(el.dataset.i), it = plan.items[i];
    const r = pickRecipe(it.meal, plan.items.map((x) => x.ref));
    const m = MEALS.find((x) => x.id === it.meal);
    plan.items[i] = { ...it, ref: r.id, qty: qtyFor(targets().kcal * m.share, r) };
    balancePlan(plan.items, targets()); save(); refresh();
  },
  'plan-qty': (el) => { const plan = planFor(UI.eatDate), it = plan.items[Number(el.dataset.i)]; it.qty = clamp(it.qty + Number(el.dataset.n), 0.5, 4); save(); refresh(); },
  'plan-log': (el) => { const it = planFor(UI.eatDate).items[Number(el.dataset.i)], dd = planItemData(it); addFoodEntry(UI.eatDate, { name: dd.name, kcal: dd.kcal, p: dd.p, c: dd.c, f: dd.f, qty: it.qty, meal: it.meal }); toast(`Logged ${dd.name}`); },
  'plan-log-all': () => {
    const plan = planFor(UI.eatDate);
    plan.items.forEach((it) => { const dd = planItemData(it); if (dd) addFoodEntry(UI.eatDate, { name: dd.name, kcal: dd.kcal, p: dd.p, c: dd.c, f: dd.f, qty: it.qty, meal: it.meal }); });
    toast('Whole plan logged'); go('#/eat');
  },
  'set-done': (el) => {
    const ex = S.active.exercises[Number(el.dataset.ei)], s = ex.sets[Number(el.dataset.si)];
    if (!s.done) {
      const wI = $(`#w-${el.dataset.ei}-${el.dataset.si}`), rI = $(`#r-${el.dataset.ei}-${el.dataset.si}`);
      if (s.w === '') s.w = wI.value || wI.placeholder || '0';
      if (s.r === '') s.r = rI.value || rI.placeholder || '0';
      if (!Number(s.r)) { s.r = ''; toast('Enter how many reps you did.'); rI.focus(); return; }
      s.done = true; startRest(ex.rest);
    } else s.done = false;
    save(); refresh();
  },
  'add-set': (el) => { const ex = S.active.exercises[Number(el.dataset.ei)], last = ex.sets[ex.sets.length - 1]; ex.sets.push({ w: last ? last.w : '', r: '', done: false }); save(); refresh(); },
  'del-set': (el) => { const ex = S.active.exercises[Number(el.dataset.ei)]; if (ex.sets.length > 1) ex.sets.pop(); save(); refresh(); },
  'remove-ex': (el) => { confirmModal('Remove exercise?', 'Its sets in this workout will be discarded.', 'Remove', () => { S.active.exercises.splice(Number(el.dataset.ei), 1); save(); refresh(); }, true); },
  'add-ex': () => {
    openModal('Add exercise', `<div class="search" style="margin-bottom:8px">${icon('search')}<label class="sr-only" for="ax-q">Search exercises</label><input id="ax-q" type="search" placeholder="Search exercises" data-input="ax-q" autocomplete="off"></div>
      <ul class="list" id="ax-list">${EXERCISES.map((e) => `<li data-name="${esc((e.name + ' ' + e.muscle).toLowerCase())}"><div class="grow"><b>${esc(e.name)}</b><br><span class="small muted">${e.muscle} · ${e.equipment}</span></div><button class="btn sm" type="button" data-act="ax-add" data-id="${e.id}" aria-label="Add ${esc(e.name)}">${icon('plus')}</button></li>`).join('')}</ul>`);
  },
  'ax-add': (el) => { S.active.exercises.push({ id: el.dataset.id, target: '8-12', rest: 90, sets: Array.from({ length: 3 }, () => ({ w: '', r: '', done: false })) }); save(); closeModal(); refresh(); toast(`Added ${exById[el.dataset.id].name}`); },
  'cancel-workout': () => confirmModal('Cancel workout?', 'Sets from this session will not be saved.', 'Discard workout', () => { S.active = null; S.timer = null; save(); updateTimer(); go('#/train'); }, true),
  'finish-workout': () => {
    const left = S.active.exercises.reduce((t, e) => t + e.sets.filter((s) => !s.done).length, 0);
    if (left) confirmModal('Finish workout?', `${left} set${left === 1 ? ' is' : 's are'} not ticked off and won’t be saved.`, 'Finish anyway', finishWorkout);
    else finishWorkout();
  },
  'timer-add': (el) => { if (S.timer) { S.timer.end += Number(el.dataset.n) * 1000; save(); updateTimer(); } },
  'timer-skip': () => { S.timer = null; save(); updateTimer(); },
  'del-workout': (el) => confirmModal('Delete workout?', 'This removes it from your history and records.', 'Delete', () => { S.workouts = S.workouts.filter((w) => w.id !== el.dataset.id); save(); refresh(); }, true),
  'del-weight': (el) => { S.weights = S.weights.filter((w) => w.date !== el.dataset.date); save(); refresh(); },
  'w-range': (el) => { UI.weightRange = Number(el.dataset.v); refresh(); },
  'export': () => {
    const blob = new Blob([JSON.stringify({ app: 'FitForge', version: 1, exported: new Date().toISOString(), data: S }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `fitforge-backup-${todayKey()}.json`;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); toast('Backup downloaded');
  },
  'reset': () => confirmModal('Erase everything?', 'Your profile, logs, workouts and progress will be permanently deleted from this device. Download a backup first if you might need it.', 'Erase all data', () => { resetState(); applyTheme(); UI.onboard = { step: 0, data: {} }; go('#/welcome'); }, true),
  'install': async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; refresh(); },
};
function refreshChips(el) { el.parentElement.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', c === el)); }

const CHANGE = {
  set: (el) => { const s = S.active?.exercises[Number(el.dataset.ei)]?.sets[Number(el.dataset.si)]; if (!s) return; s[el.dataset.f] = el.value; save(); },
  'rec-sort': (el) => { UI.recipes.sort = el.value; $('#rec-results').innerHTML = recipeResults(); },
  theme: (el) => { S.settings.theme = el.value; applyTheme(); save(); },
  import: (el) => {
    const file = el.files && el.files[0]; if (!file) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const j = JSON.parse(rd.result); const data = j.data || j;
        if (!data || typeof data !== 'object' || !('profile' in data)) throw new Error('bad');
        confirmModal('Restore backup?', 'This replaces everything currently in FitForge on this device.', 'Restore', () => { replaceState(data); applyTheme(); toast('Backup restored'); go('#/home'); });
      } catch (e) { toast('That file isn’t a FitForge backup.'); }
      el.value = '';
    };
    rd.readAsText(file);
  },
};
const INPUT = {
  'lib-q': (el) => { UI.library.q = el.value; $('#lib-results').innerHTML = libraryResults(); },
  'rec-q': (el) => { UI.recipes.q = el.value; $('#rec-results').innerHTML = recipeResults(); },
  'af-q': (el) => { const q = el.value.trim().toLowerCase(); $$('#af-foods li, #af-recipes li').forEach((li) => { li.hidden = q && !li.dataset.name.includes(q); }); },
  'ax-q': (el) => { const q = el.value.trim().toLowerCase(); $$('#ax-list li').forEach((li) => { li.hidden = q && !li.dataset.name.includes(q); }); },
};
const FORMS = {
  onboard: (form) => {
    if (!form.checkValidity()) { form.reportValidity(); return; }
    Object.assign(UI.onboard.data, Object.fromEntries(new FormData(form)));
    UI.onboard.step++; render();
  },
  profile: (form) => {
    if (!form.checkValidity()) { form.reportValidity(); return; }
    const p = normaliseProfile(Object.fromEntries(new FormData(form)));
    const placeChanged = p.place !== S.profile.place || p.days !== S.profile.days;
    const dietChanged = p.diet !== S.profile.diet;
    S.profile = { ...S.profile, ...p, startWeight: p.weight };
    if (placeChanged) S.program = { id: recommendProgram(p), next: 0 };
    if (dietChanged) S.plans = {};
    save(); toast(placeChanged ? `Profile saved · program set to ${programById[S.program.id].name}` : 'Profile saved'); refresh();
  },
  'weight-quick': (form) => { const kg = r1(Number(form.elements.kg.value)); if (!(kg >= 30 && kg <= 250)) { form.reportValidity(); return; } logWeight(todayKey(), kg); refresh(); },
  weight: (form) => { const kg = r1(Number(form.elements.kg.value)); if (!form.checkValidity()) { form.reportValidity(); return; } logWeight(form.elements.date.value, kg); refresh(); },
  measure: (form) => {
    const v = Object.fromEntries([...new FormData(form)].filter(([, x]) => x !== '').map(([k, x]) => [k, r1(Number(x))]));
    if (!Object.keys(v).length) { toast('Enter at least one measurement.'); return; }
    const k = todayKey(); S.measures = S.measures.filter((m) => m.date !== k); S.measures.push({ date: k, ...v }); save(); toast('Measurements saved'); refresh();
  },
  'af-custom': (form) => {
    if (!form.checkValidity()) { form.reportValidity(); return; }
    const v = Object.fromEntries(new FormData(form));
    const k = location.hash.startsWith('#/eat') ? UI.eatDate : todayKey();
    addFoodEntry(k, { name: v.name.trim(), kcal: +v.kcal, p: +v.p || 0, c: +v.c || 0, f: +v.f || 0, qty: UI.afQty || 1, meal: $('#af-meal').value });
    toast(`Added ${v.name.trim()}`); form.reset(); refresh();
  },
};
function logWeight(date, kg) {
  S.weights = S.weights.filter((w) => w.date !== date); S.weights.push({ date, kg }); save();
  const lw = latestWeight(); toast(`Logged ${kg} kg${lw && lw.date === date ? '' : ' for ' + fmtDate(date)}`);
}
function applyTheme() {
  document.documentElement.dataset.theme = S.settings.theme;
  const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.content = S.settings.theme === 'dark' ? '#0b1020' : '#f5f6fb';
}

/* =============== Wiring =============== */
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const fn = ACT[el.dataset.act]; if (fn) { e.preventDefault(); fn(el, e); }
});
document.addEventListener('change', (e) => { const el = e.target.closest('[data-change]'); if (el && CHANGE[el.dataset.change]) CHANGE[el.dataset.change](el); });
document.addEventListener('input', (e) => {
  const el = e.target.closest('[data-input]'); if (el && INPUT[el.dataset.input]) INPUT[el.dataset.input](el);
  const f = e.target.closest('form[data-calc]'); if (f && CALC[f.dataset.calc]) CALC[f.dataset.calc](f);
});
document.addEventListener('submit', (e) => { const f = e.target.closest('form[data-form]'); if (!f) return; e.preventDefault(); FORMS[f.dataset.form]?.(f); });
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });
$('#modal').addEventListener('close', () => { const l = document.activeElement; if (!l || l === document.body) $('#main').focus({ preventScroll: true }); });
window.addEventListener('hashchange', () => { if ($('#modal').open) $('#modal').close(); render(); });
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { updateTimer(); updateElapsed(); } });

applyTheme();
hydrateIcons();
render();
updateTimer();
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
