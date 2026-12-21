// Planejador de horários das campanhas: encontra envios muito próximos nos mesmos
// grupos, sugere horários livres e reorganiza as campanhas para espalhar os envios.
// Horários em minutos da semana (domingo 00:00 = 0), no fuso de Brasília.
const WEEK = 7 * 1440;
const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const fmtTime = m => { const d = ((m % 1440) + 1440) % 1440; return `${String(Math.floor(d / 60)).padStart(2, '0')}:${String(d % 60).padStart(2, '0')}`; };
export function weekMinute(ms) {
  const parts = new Intl.DateTimeFormat('en-GB', {timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short'}).formatToParts(new Date(ms));
  const get = t => parts.find(p => p.type === t).value;
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday')) * 1440 + Number(get('hour')) * 60 + Number(get('minute'));
}
const wdist = (a, b) => { const d = Math.abs(a - b) % WEEK; return Math.min(d, WEEK - d); };

export const targetOf = c => c.target || (c.allActive ? 'todos' : 'escolher');
// As duas campanhas podem cair no mesmo grupo? activeIds: grupos com o bot ativo (opcional).
export function sharesGroups(a, b, activeIds = null) {
  const ta = targetOf(a), tb = targetOf(b);
  if (a.id === b.id || ta === 'todos' || tb === 'todos' || (ta === 'ativos' && tb === 'ativos')) return true;
  if (ta === 'escolher' && tb === 'escolher') { const set = new Set(a.groups || []); return (b.groups || []).some(g => set.has(g)); }
  const chosen = (ta === 'escolher' ? a : b).groups || [];
  return activeIds ? chosen.some(g => activeIds.has(g)) : chosen.length > 0;
}
// Envios previstos de uma campanha na semana.
export function occurrences(c, now = Date.now()) {
  if (!c.active) return [];
  const s = c.schedule || {};
  if (s.type === 'daily') return s.days.flatMap(d => s.times.map(t => ({w: d * 1440 + toMin(t)})));
  if (s.type === 'once' && c.status === 'agendada' && s.at > now - 3600000) return [{w: weekMinute(s.at), at: s.at}];
  return [];
}
const gapBetween = (x, y) => x.at && y.at ? Math.abs(x.at - y.at) / 60000 : wdist(x.w, y.w);

// Pares de envios a menos de `spacing` minutos que podem cair no mesmo grupo.
export function findConflicts(campaigns, {spacing = 60, activeIds = null, now = Date.now()} = {}) {
  if (!spacing) return [];
  const occ = campaigns.flatMap(c => occurrences(c, now).map(o => ({...o, c}))).sort((a, b) => a.w - b.w);
  const found = new Map();
  for (let i = 0; i < occ.length; i++) {
    for (let k = 1; k < occ.length; k++) {
      const x = occ[i], y = occ[(i + k) % occ.length];
      if ((y.w - x.w + WEEK) % WEEK >= spacing) break;
      const gap = Math.round(gapBetween(x, y));
      if (gap >= spacing || !sharesGroups(x.c, y.c, activeIds)) continue;
      const key = `${x.c.id}|${y.c.id}|${x.w % 1440}|${y.w % 1440}`;
      const item = found.get(key) || {a: {id: x.c.id, name: x.c.name}, b: {id: y.c.id, name: y.c.name}, timeA: fmtTime(x.w), timeB: fmtTime(y.w), gap, days: [], once: !!(x.at || y.at)};
      const day = Math.floor(x.w / 1440);
      if (!item.days.includes(day)) item.days.push(day);
      found.set(key, item);
    }
  }
  return [...found.values()].sort((a, b) => a.gap - b.gap);
}

// Pontuação de um minuto do dia: distância até o envio mais próximo (ocupados e já
// escolhidos). As bordas da faixa contam com uma folga (margin), para espalhar os envios.
function window_(windowStart, windowEnd) {
  let s = toMin(windowStart || '08:00'), e = toMin(windowEnd || '21:00');
  if (e <= s) [s, e] = [480, 1260];
  return [s, e];
}
function scorer({days, occupied, s, e, margin}) {
  return (m, picked = []) => {
    let v = Math.min(m - s + margin, e - m + margin);
    for (const p of picked) v = Math.min(v, Math.abs(m - p));
    for (const d of days) for (const o of occupied) v = Math.min(v, wdist(d * 1440 + m, o));
    return v;
  };
}
// Melhor minuto da faixa; prefere horários redondos (de 15 em 15 min) quando dá.
function bestMinute(score, {s, e, quiet, picked = [], margin}) {
  let best = null, bestScore = -Infinity;
  for (const step of [15, 5]) {
    for (let m = s; m <= e; m += step) {
      if (quiet(m) || picked.includes(m)) continue;
      const v = score(m, picked) + (m % 60 === 0 ? 0.6 : m % 30 === 0 ? 0.4 : m % 15 === 0 ? 0.2 : 0);
      if (v > bestScore + 1) { best = m; bestScore = v; }
    }
    if (best !== null && bestScore >= margin) break;
  }
  return best;
}
const gapTo = (m, days, occupied) => {
  let gap = Infinity;
  for (const d of days) for (const o of occupied) gap = Math.min(gap, wdist(d * 1440 + m, o));
  return Number.isFinite(gap) ? gap : null;
};
// Escolhe `count` horários na faixa [windowStart, windowEnd] o mais longe possível
// dos horários ocupados (minutos da semana) e entre si.
export function pickTimes({days, count, occupied = [], windowStart, windowEnd, quiet = () => false, margin}) {
  const [s, e] = window_(windowStart, windowEnd);
  margin ??= (e - s) / (2 * count);
  const score = scorer({days, occupied, s, e, margin});
  const picked = [];
  for (let i = 0; i < count; i++) {
    const m = bestMinute(score, {s, e, quiet, picked, margin});
    if (m === null) break;
    picked.push(m);
  }
  return picked.sort((a, b) => a - b).map(m => ({time: fmtTime(m), gap: gapTo(m, days, occupied)}));
}

// Dias considerados para um rascunho de campanha.
function draftDays(draft, now) {
  const s = draft.schedule || {};
  if (s.type === 'daily') return s.days;
  return [Math.floor(weekMinute(s.type === 'once' && s.at ? s.at : now) / 1440)];
}
// Envios das outras campanhas que podem cair nos mesmos grupos do rascunho.
function occupiedFor(draft, campaigns, {activeIds, now}) {
  const s = draft.schedule || {};
  return campaigns.filter(c => c.id !== draft.id && sharesGroups(draft, c, activeIds))
    .flatMap(c => occurrences(c, now))
    // Para uma data única, outra data única só conta se for no mesmo dia.
    .filter(o => !(s.type === 'once' && o.at && s.at && Math.abs(o.at - s.at) > 86400000))
    .map(o => o.w);
}
// Análise de um rascunho no editor: conflitos e horários livres sugeridos.
export function analyzeDraft(draft, campaigns, {spacing = 60, activeIds = null, now = Date.now(), count, windowStart, windowEnd, quiet} = {}) {
  const me = {...draft, id: draft.id || '__rascunho__', name: draft.name || 'Esta campanha', active: true, status: 'agendada'};
  const others = campaigns.filter(c => c.id !== me.id);
  const conflicts = findConflicts([me, ...others], {spacing, activeIds, now})
    .filter(k => k.a.id === me.id || k.b.id === me.id)
    .map(k => k.a.id === me.id ? k : {...k, a: k.b, b: k.a, timeA: k.timeB, timeB: k.timeA});
  const n = count || (me.schedule?.type === 'daily' ? me.schedule.times.length : 1);
  const suggestions = pickTimes({days: draftDays(me, now), count: Math.max(1, Math.min(24, n)), occupied: occupiedFor(me, others, {activeIds, now}), windowStart, windowEnd, quiet});
  return {conflicts, suggestions, spacing};
}

// Reorganiza os horários das campanhas diárias (exceto as de `keep`), mantendo a
// quantidade de horários e os dias de cada uma. Campanhas de data única ficam como estão.
// 1) espalha todos os envios por igual na faixa (o melhor quando vão para os mesmos grupos);
// 2) ajusta cada envio, um de cada vez, para longe dos vizinhos e dos horários que não mudam.
export function autoPlan(campaigns, {keep = new Set(), spacing = 60, activeIds = null, now = Date.now(), windowStart, windowEnd, quiet = () => false} = {}) {
  const movable = c => c.active && c.schedule?.type === 'daily' && !keep.has(c.id);
  const fixed = campaigns.filter(c => !movable(c));
  const moving = campaigns.filter(movable);
  const [s, e] = window_(windowStart, windowEnd);
  const allowed = [];
  for (let m = s; m <= e; m += 5) if (!quiet(m)) allowed.push(m);
  if (!allowed.length) for (let m = s; m <= e; m += 5) allowed.push(m);
  const slots = moving.flatMap(c => c.schedule.times.map(t => ({c, m: toMin(t), days: new Set(c.schedule.days)})))
    .sort((a, b) => a.m - b.m || a.c.name.localeCompare(b.c.name));
  const n = slots.length;
  slots.forEach((x, i) => { x.m = allowed[n === 1 ? Math.floor(allowed.length / 2) : Math.round(i * (allowed.length - 1) / (n - 1))]; });
  // Envios que não mudam (datas únicas e campanhas mantidas), por campanha que se move.
  const fixedFor = new Map(moving.map(c => [c.id, fixed.filter(f => sharesGroups(c, f, activeIds)).flatMap(f => occurrences(f, now)).map(o => ({days: new Set([Math.floor(o.w / 1440)]), m: o.w % 1440}))]));
  const near = (a, b) => [...a].some(d => b.has(d) || b.has((d + 1) % 7) || b.has((d + 6) % 7));
  const dist = (x, m, y, ym) => { const d = Math.abs(m - ym); return Math.min(d, 1440 - d); };
  // Pontuação de um envio no minuto m: penalidade pelos vizinhos perto demais e a menor distância.
  const neighbors = x => [...slots.filter(y => y !== x && (y.c === x.c || sharesGroups(x.c, y.c, activeIds)) && near(x.days, y.days)), ...fixedFor.get(x.c.id).filter(f => near(x.days, f.days))];
  const score = (x, m, viz) => {
    let pen = 0, min = Infinity;
    for (const y of viz) { const d = dist(x, m, y, y.m); if (d < spacing) pen += (spacing - d) ** 2; if (d < min) min = d; }
    return [pen, min];
  };
  // Primeiro a maior distância até o vizinho mais perto (até o espaço mínimo), depois a menor
  // penalidade e, por fim, mais folga — assim nem a agenda lotada junta dois envios no mesmo minuto.
  const better = (a, b) => {
    const ca = Math.min(a[1], spacing), cb = Math.min(b[1], spacing);
    if (ca !== cb) return ca > cb;
    if (Math.abs(a[0] - b[0]) > 1e-9) return a[0] < b[0];
    return a[1] > b[1] + 2;
  };
  for (let pass = 0; pass < 30; pass++) {
    let moved = false;
    for (const x of slots) {
      const viz = neighbors(x);
      let best = score(x, x.m, viz), bestM = x.m;
      for (const m of allowed) { if (m === x.m) continue; const sc = score(x, m, viz); if (better(sc, best)) { best = sc; bestM = m; } }
      if (bestM !== x.m) { x.m = bestM; moved = true; }
    }
    if (!moved) break;
  }
  const timesOf = c => [...new Set(slots.filter(x => x.c === c).map(x => x.m))].sort((a, b) => a - b).map(fmtTime);
  const placed = [...fixed, ...moving.map(c => ({...c, schedule: {...c.schedule, times: timesOf(c)}}))];
  const changes = moving.map(c => {
    const to = placed.find(p => p.id === c.id).schedule.times;
    return {id: c.id, name: c.name, from: c.schedule.times, to, changed: to.join() !== c.schedule.times.join()};
  });
  const restantes = findConflicts(placed, {spacing, activeIds, now});
  return {
    changes,
    before: findConflicts(campaigns, {spacing, activeIds, now}).length,
    after: restantes.length,
    // Sem como zerar: o maior espaço mínimo que esta organização atende e o que ainda conflita.
    menorIntervalo: restantes.length ? Math.floor(Math.min(...restantes.map(k => k.gap)) / 5) * 5 : null,
    restantes: restantes.slice(0, 10),
  };
}
