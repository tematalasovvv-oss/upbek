/* ===== UpBek: отчёт месяца =====
   1-го числа (или при первом открытии в первые 3 дня месяца) ИИ разбирает прошлый месяц:
   динамику по неделям, повторяющиеся привычки в еде и тратах, итоги и цели на новый месяц.
   В ИИ НЕ уходят данные цикла и блокнот благодарности. */
'use strict';

const MONTH_NAMES = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
function monthRange(off = -1) { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(1); d.setMonth(d.getMonth() + off); const from = d.getTime(); const e = new Date(d); e.setMonth(e.getMonth() + 1); return { from, to: e.getTime(), key: dayKey(from).slice(0, 7), name: MONTH_NAMES[d.getMonth()] + ' ' + d.getFullYear() }; }
const lastMonth = () => monthRange(-1);
const monthLabel = (key) => { const [y, m] = key.split('-').map(Number); return `${MONTH_NAMES[m - 1]} ${y}`; };

function monthData(m) {
  const t = targets(), b = buckets();
  // недели месяца (по 7 дней от 1-го числа; последняя может быть короче)
  const weeks = [];
  for (let s = m.from, i = 1; s < m.to; s += 7 * DAY, i++) {
    const e = Math.min(m.to, s + 7 * DAY); let kc = 0, pr = 0, fb = 0, nd = 0, sl = 0, ns = 0, wd = 0, wa = 0;
    for (let x = s; x < e; x += DAY) {
      const k = dayKey(x + 12 * 36e5), d = b[k], st = d ? dayStats(d) : null;
      if (d && d.food.length) { kc += st.eaten; pr += st.prot; fb += st.fiber; nd++; }
      if (st && st.water) { wa++; if (st.water >= waterNeed(st)) wd++; }
      const s1 = sleepOf(k); if (s1) { sl += sleepH(s1); ns++; }
    }
    const ex = S.tx.filter((x) => !x.hist && x.type === 'exp' && x.t >= s && x.t < e);
    weeks.push({ week: i, from: dayKey(s), days: Math.round((e - s) / DAY), days_food_logged: nd, avg_kcal: nd ? Math.round(kc / nd) : null, avg_protein: nd ? Math.round(pr / nd) : null, avg_fiber: nd ? round1(fb / nd) : null, water_days_ok: wd, avg_sleep_h: ns ? round1(sl / ns) : null, spent: Math.round(sum(ex, (x) => x.amount)) });
  }
  const tx = S.tx.filter((x) => !x.hist && x.t >= m.from && x.t < m.to);
  const prevM = { from: new Date(new Date(m.from).setMonth(new Date(m.from).getMonth() - 1)).getTime(), to: m.from };
  const prevTx = S.tx.filter((x) => !x.hist && x.type === 'exp' && x.t >= prevM.from && x.t < prevM.to);
  const catN = (x) => String(catOf('exp', x.cat).n).replace('­', '');
  const by = (list) => { const o = {}; list.forEach((x) => { o[catN(x)] = (o[catN(x)] || 0) + x.amount; }); return o; };
  const exp = tx.filter((x) => x.type === 'exp'), bc = by(exp), bp = by(prevTx);
  const spent = sum(exp, (x) => x.amount), income = sum(tx.filter((x) => x.type === 'inc' && !x.rec), (x) => x.amount);
  // повторяющиеся траты по комментарию: куда и сколько раз
  const notes = {};
  exp.filter((x) => x.note).forEach((x) => { const k = String(x.note).trim().toLowerCase().slice(0, 40); const r = notes[k] || (notes[k] = { note: String(x.note).slice(0, 40), category: catN(x), times: 0, total: 0 }); r.times++; r.total += x.amount; });
  const foods = {};
  S.food.filter((x) => x.t >= m.from && x.t < m.to).forEach((x) => { const n = String(x.name || '').slice(0, 30); const r = foods[n] || (foods[n] = { name: n, times: 0, kcal: 0 }); r.times++; r.kcal += foodKcal(x); });
  const ws = S.weights.filter((x) => x.t >= m.from && x.t < m.to).sort((a, c) => a.t - c.t);
  const prevMonth = (S.month || []).filter((r) => r.key < m.key).slice(-1).map((r) => ({ month: r.key, money: (r.money || []).slice(0, 4), food: (r.food || []).slice(0, 4), goals: (r.goals || []).map((g) => g.title) }));
  return {
    month: m.name,
    user_context: coachCtx() || null,
    profile: { sex: S.profile.sex === 'f' ? 'ж' : 'м', age: S.profile.age, weight: round1(weightProgress().cur), goal: GOALS[S.profile.goal].n, mental_load: ['лёгкая', 'средняя', 'высокая'][+S.profile.mind || 0], stress: ['низкий', 'средний', 'высокий'][+S.profile.stress || 0] },
    targets: { kcal: t.kcal, protein: t.protein, fiber: t.fiber, water_ml: t.water, sleep_h: '7–9' },
    weeks,
    weight: { start: ws[0] ? ws[0].kg : null, end: ws.length ? ws[ws.length - 1].kg : null },
    money: {
      income: Math.round(income), spent: Math.round(spent), spent_prev_month: Math.round(sum(prevTx, (x) => x.amount)),
      savings_rate_pct: income ? Math.round(((income - spent) / income) * 100) : null,
      categories: Object.entries(bc).sort((a, c) => c[1] - a[1]).map(([k, v]) => ({ category: k, this_month: Math.round(v), prev_month: Math.round(bp[k] || 0) })),
      repeating_by_note: Object.values(notes).filter((r) => r.times >= 2).sort((a, c) => c.total - a.total).slice(0, 15).map((r) => ({ ...r, total: Math.round(r.total) })),
      biggest: [...exp].sort((a, c) => c.amount - a.amount).slice(0, 10).map((x) => `${dayKey(x.t).slice(5)} · ${catN(x)}${x.note ? ' (' + String(x.note).slice(0, 30) + ')' : ''}: ${Math.round(x.amount)}`),
    },
    foods_top: Object.values(foods).sort((a, c) => c.times - a.times).slice(0, 15).map((r) => `${r.name} ×${r.times} (${Math.round(r.kcal)} ккал всего)`),
    previous_month_advice: prevMonth,
  };
}
const MONTH_SCHEMA = { ...COACH_SCHEMA, properties: { ...COACH_SCHEMA.properties, trends: { type: 'ARRAY', items: { type: 'STRING' }, minItems: 2, maxItems: 6 } }, required: [...COACH_SCHEMA.required, 'trends'] };

async function monthRun(force) {
  if (!aiReady() || UI.monthBusy || !S.profile) { UI.monthErr = aiReady() ? 'отчёт уже готовится' : 'ИИ не подключён'; return false; }
  const m = lastMonth();
  if (!force) {
    if (new Date().getDate() > 3) return false; // автоматически — только 1–3 числа
    if ((S.month || []).some((r) => r.key === m.key)) return false;
  }
  if (S.created && S.created > m.to) { UI.monthErr = 'в прошлом месяце ты ещё не пользовался UpBek'; return false; }
  const data = monthData(m);
  if (!data.weeks.some((w) => w.days_food_logged || w.spent)) { UI.monthErr = 'за прошлый месяц почти нет записей'; if (force) toast('За прошлый месяц почти нет записей'); return false; }
  UI.monthBusy = true; if (UI.tab === 'hero' && !UI.sheetFn) render();
  try {
    const prompt = `Ты — тренер и финансовый наставник героя в RPG-приложении UpBek (Кыргызстан, валюта сом). Говори на «ты», дружелюбно, по делу и с цифрами.
Это ОТЧЁТ МЕСЯЦА (${m.name}). Ниже данные по неделям месяца, категории трат в сравнении с прошлым месяцем, повторяющиеся траты по комментариям, самые частые блюда.
Дай:
- score: оценка месяца 1–10; title: заголовок месяца в 3–5 слов (в игровом стиле); summary: 3–4 предложения — главное за месяц с цифрами;
- trends: 2–6 закономерностей месяца в динамике по неделям (что росло, падало, повторялось неделю за неделей — с цифрами);
- alerts: 1–5 важных предупреждений (нормы, которые почти всегда не добирались; пересып; рост трат; одни и те же блюда-фастфуды неделями);
- food: 4–7 пунктов: какие блюда повторяются, почему это может происходить (время, работа, стресс, привычка) и чем КОНКРЕТНО заменить с учётом Кыргызстана, сколько это даст белка/клетчатки или сэкономит;
- money: 4–7 пунктов: из чего сложились главные категории (смотри repeating_by_note и biggest), что изменилось к прошлому месяцу, процент сбережений, конкретный шаг на следующий месяц;
- body: 2–4 пункта про сон, шаги, тренировки и вес;
- goals: ровно 3 цели на новый месяц — измеримые;
- adjust: 0–3 изменения дневных норм (kcal / protein / water), только если данные месяца это подтверждают и значение отличается от targets минимум на 100 ккал / 10 г / 200 мл.
КАК ДУМАТЬ: сначала прочитай user_context (пояснения пользователя, например «оплачиваю обед за двоих») и учитывай его во всех выводах. Ищи причины, а не только симптомы. Не повторяй советы из previous_month_advice — если они не сработали, предложи более простой первый шаг. Без медицинских диагнозов. Каждый пункт — с конкретной цифрой из данных.
Данные: ${JSON.stringify(data)}`;
    const r = await aiCall([{ text: prompt }], MONTH_SCHEMA);
    S.month = [...(S.month || []).filter((x) => x.key !== m.key), { key: m.key, at: Date.now(), v: APP_VER, ...r, adjust: cleanAdjust(r.adjust), goals: (r.goals || []).slice(0, 3).map((g) => ({ ...g, done: false })) }].slice(-12);
    save(); UI.monthBusy = false; UI.monthErr = null; if (!UI.sheetFn) render();
    toast('📅 Отчёт месяца готов');
    return true;
  } catch (e) {
    UI.monthBusy = false; UI.monthErr = aiErr(e.message); if (!UI.sheetFn) render();
    if (force) toast('⚠️ ' + esc(UI.monthErr));
    return false;
  }
}
const lastMonthRep = () => (S.month || []).slice(-1)[0] || null;
// карточка на главной: 1–3 числа или в день, когда отчёт сделан
function monthCard() {
  if (UI.monthBusy) return `<div class="card prompt"><div class="row"><div class="spinner" style="width:28px;height:28px;border-width:3px"></div><div class="grow"><b>📅 Готовлю отчёт месяца…</b><div class="dim">Это займёт до минуты</div></div></div></div>`;
  const r = lastMonthRep();
  if (!r || r.key !== lastMonth().key) return '';
  if (new Date().getDate() > 3 && dayKey(r.at) !== dayKey()) return '';
  return `<button class="card coach-card month-card" data-a="monthOpen" data-v="${S.month.length - 1}">
    <div class="row"><span class="coach-score">${Math.round(r.score)}<small>/10</small></span><div class="grow" style="text-align:left"><b>📅 ${esc(r.title || 'Итоги месяца')}</b><div class="dim">${esc(monthLabel(r.key))} · ${esc(String(r.summary || '')).slice(0, 90)}${String(r.summary || '').length > 90 ? '…' : ''}</div></div><span>›</span></div>
  </button>`;
}

// «Месяц по неделям» — считается на телефоне, без ИИ
function monthTable(key) {
  const [y, mo] = key.split('-').map(Number);
  const from = new Date(y, mo - 1, 1).getTime(), to = new Date(y, mo, 1).getTime();
  const d = monthData({ from, to, key, name: monthLabel(key) }), t = targets();
  if (!d.weeks.some((w) => w.days_food_logged || w.spent || w.avg_sleep_h)) return '';
  const rows = d.weeks.map((w) => `<tr><th>${w.week} нед</th>${w.days_food_logged ? ctCell(fmt(w.avg_kcal), ctState(w.avg_kcal, t.kcal, { farLo: 0.75 })) + ctCell(w.avg_protein, ctState(w.avg_protein, t.protein, { upOnly: true })) + ctCell(dec(w.avg_fiber), ctState(w.avg_fiber, t.fiber, { upOnly: true })) : '<td class="na" colspan="3">не записано</td>'}${ctCell(w.avg_sleep_h != null ? dec(w.avg_sleep_h) : '—', w.avg_sleep_h == null ? 'na' : w.avg_sleep_h >= 7 && w.avg_sleep_h <= 9.5 ? 'ok' : w.avg_sleep_h < 6 || w.avg_sleep_h > 10 ? 'bad' : '')}${ctCell(w.spent ? fmt(w.spent) : '—')}</tr>`).join('');
  const m = d.money, maxW = Math.max(1, ...d.weeks.map((w) => w.spent));
  const diff = (a, b) => { if (!b) return '<span class="dim">новое</span>'; const p = Math.round(((a - b) / b) * 100); return p === 0 ? '<span class="dim">0%</span>' : `<span class="${p > 0 ? 'up' : 'down'}">${p > 0 ? '+' : ''}${p}%</span>`; };
  const cats = m.categories.slice(0, 8);
  return `<h3 class="vh">📊 Месяц по неделям</h3>
  <div class="card ctab-wrap"><table class="ctab"><thead><tr><th></th><th>ккал/д</th><th>белок</th><th>🌾</th><th>сон, ч</th><th>траты</th></tr></thead><tbody>${rows}</tbody></table>
  <div class="ctab-legend"><span><i class="ok"></i>в норме</span><span><i class="bad"></i>сильно выше или ниже нормы</span></div>
  <div class="dim" style="margin-top:6px;padding-left:4px">Средние за дни, когда была запись. Нормы: ${fmt(t.kcal)} ккал · белок ${t.protein} г · клетчатка ${t.fiber} г · сон 7–9 ч${d.weight.start != null && d.weight.end != null ? ` · вес ${dec(d.weight.start)} → ${dec(d.weight.end)} кг` : ''}</div></div>
  <h3 class="vh">💰 Казна за месяц</h3>
  <div class="card ctab-wrap">
    <div class="split" style="margin-top:0"><div><span>Доходы</span><b class="num green">+${fmt(m.income)}</b></div><div><span>Расходы</span><b class="num red">−${fmt(m.spent)}</b></div></div>
    <div class="dim" style="margin:8px 0 4px;padding-left:4px">${m.savings_rate_pct != null ? `Отложено ${m.savings_rate_pct}% дохода · ` : ''}к прошлому месяцу: ${m.spent_prev_month ? diff(m.spent, m.spent_prev_month) : 'нет данных'}</div>
    <div class="mday" style="grid-template-columns:repeat(${d.weeks.length},1fr)">${d.weeks.map((w) => `<div><i style="height:${w.spent ? Math.max(4, Math.round((w.spent / maxW) * 44)) : 2}px"${w.spent === maxW && w.spent ? ' class="top"' : ''}></i><b class="num">${w.spent ? (w.spent >= 1000 ? dec(w.spent / 1000) + 'к' : fmt(w.spent)) : '—'}</b><span>${w.week} нед</span></div>`).join('')}</div>
    ${cats.length ? `<table class="ctab mtab"><thead><tr><th>Категория</th><th>сом</th><th>доля</th><th>к прошл.</th></tr></thead><tbody>${cats.map((c) => `<tr><th>${esc(c.category)}</th><td class="num">${fmt(c.this_month)}</td><td>${m.spent ? Math.round((c.this_month / m.spent) * 100) : 0}%</td><td>${diff(c.this_month, c.prev_month)}</td></tr>`).join('')}</tbody></table>` : ''}
  </div>`;
}
function openMonth(idx) {
  if (idx == null || !S.month || !S.month[idx]) idx = (S.month || []).length - 1;
  UI.monthIdx = idx;
  const r = idx >= 0 ? S.month[idx] : null;
  if (!r) {
    openSheet(() => `${sheetHead('📅 Отчёт месяца')}
    <p>1-го числа тренер разбирает прошлый месяц: динамику по неделям, привычки в еде и тратах — и ставит 3 цели на новый месяц.</p>
    <button class="btn gold" data-a="monthNow">Разобрать прошлый месяц</button>`);
    return;
  }
  const sec = (ic, t, arr) => (arr && arr.length ? `<h3 class="vh">${ic} ${t}</h3><ul class="coach-list">${arr.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');
  openSheet(() => `${sheetHead('📅 ' + esc(r.title || 'Итоги месяца'))}
    <div class="row"><span class="coach-score">${Math.round(r.score)}<small>/10</small></span><div class="grow"><div class="dim" style="text-transform:capitalize">${esc(monthLabel(r.key))}</div>${esc(r.summary)}</div></div>
    ${(r.alerts || []).length ? `<div class="coach-alerts"><b>⚠️ Обрати внимание</b><ul class="coach-list">${r.alerts.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    ${sec('📈', 'Закономерности месяца', r.trends)}
    ${monthTable(r.key)}
    ${sec('🍗', 'Питание', r.food)}${sec('💰', 'Казна', r.money)}${sec('😴', 'Сон и спорт', r.body)}
    ${cleanAdjust(r.adjust).length ? `<h3 class="vh">📈 Предлагаю поменять нормы</h3><div class="card list">${cleanAdjust(r.adjust).map((a, i) => { const lab = { kcal: ['🍗', 'Калории', 'ккал'], protein: ['🥩', 'Белок', 'г'], water: ['💧', 'Вода', 'мл'] }[a.param]; return `<div class="item"><span class="ii">${lab[0]}</span><span class="grow"><div class="it">${lab[1]}: ${fmt(a.from)} → <b class="gold">${fmt(a.value)} ${lab[2]}</b></div><div class="is">${esc(a.why)}</div></span><button class="btn gold sm" data-a="monthApply" data-v="${i}">Применить</button></div>`; }).join('')}</div>` : ''}
    <h3 class="vh">🎯 Цели на месяц</h3>
    <div class="card list">${(r.goals || []).map((g, i) => `<button class="item" data-a="monthGoal" data-v="${i}"><span class="ii">${g.done ? '✅' : '⬜'}</span><span class="grow"><div class="it">${esc(g.title)}</div>${g.why ? `<div class="is">${esc(g.why)}</div>` : ''}</span></button>`).join('')}</div>
    <div class="dim" style="margin-top:10px">Отчёт от ${new Date(r.at).toLocaleDateString('ru-RU')} · UpBek v${esc(r.v || '')} · советы ИИ, не медицинские рекомендации</div>
    <button class="btn ghost" style="margin-top:10px" data-a="monthNow">🔄 Разобрать заново</button>`);
}
function monthHistory() {
  const list = (S.month || []).map((r, i) => ({ r, i })).sort((a, b) => (b.r.key > a.r.key ? 1 : -1));
  return `<h3 class="vh">📅 Отчёты месяца</h3>
  ${list.length ? `<div class="card list">${list.map(({ r, i }) => `<button class="item" data-a="monthOpen" data-v="${i}"><span class="ii coach-mini">${Math.round(r.score)}</span><span class="grow"><div class="it" style="text-transform:capitalize">${esc(monthLabel(r.key))}</div><div class="is">${esc(r.title || '')}</div></span><span>›</span></button>`).join('')}</div>` : '<div class="dim">Первый отчёт придёт 1-го числа.</div>'}
  ${aiReady() ? '<button class="btn ghost" style="margin-top:10px" data-a="monthNow">🔄 Разобрать прошлый месяц сейчас</button>' : ''}`;
}

Object.assign(A, {
  monthOpen: (el) => openMonth(el && el.dataset && el.dataset.v != null ? +el.dataset.v : null),
  monthNow: async () => {
    aiLoading('Тренер разбирает месяц: недели, привычки, траты…');
    const ok = await monthRun(true);
    if (ok) { openMonth(); return; }
    openSheet(() => `${sheetHead('📅 Отчёт месяца')}<p class="red">⚠️ Отчёт не получился: ${esc(UI.monthErr || 'нет данных')}</p>
    <p class="dim">Прошлый отчёт не изменился. Попробуй ещё раз через минуту.</p>
    <button class="btn gold" data-a="monthNow">🔄 Попробовать снова</button>`);
  },
  monthGoal: (el) => { const r = S.month[UI.monthIdx]; const g = r && r.goals[+el.dataset.v]; if (!g) return; g.done = !g.done; act(() => {}, g.done ? '🎯 Цель месяца выполнена · +50 XP' : 'Отметка снята'); refreshSheet(); },
  monthApply: (el) => {
    const r = S.month[UI.monthIdx]; const a = r && cleanAdjust(r.adjust)[+el.dataset.v]; if (!a) return;
    const key = { kcal: 'kcalOverride', protein: 'proteinOverride', water: 'waterOverride' }[a.param]; if (!key) return;
    act(() => { S.profile[key] = a.value; }, `📈 Новая норма: ${fmt(a.value)} ${a.param === 'kcal' ? 'ккал' : a.param === 'protein' ? 'г белка' : 'мл воды'}`);
    refreshSheet();
  },
});
// автозапуск: 1–3 числа, если отчёта за прошлый месяц ещё нет (после недельного, чтобы не сталкиваться)
setTimeout(() => monthRun(false), 6000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(() => monthRun(false), 5000); });
