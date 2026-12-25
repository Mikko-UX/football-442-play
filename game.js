'use strict';
/* =====================================================================
   Football 4–4–2 – selainpeli kahdelle (tai yksin tekoälyä vastaan)
   Kenttä 6 saraketta (A–F) × 8 riviä. Joukkue 0 pelaa alhaalta ylös, joukkue 1 ylhäältä alas.
   ===================================================================== */

// ------------------------------------------------------------------ utils
const $ = (q, r = document) => r.querySelector(q);
const $$ = (q, r = document) => [...r.querySelectorAll(q)];
const rnd = n => 1 + Math.floor(Math.random() * n);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const S = { goals: [], lastPass: null, vsVals: [null, null], colors: ['royal', 'red'], speed: 1, autoRolls: false, hideAI: false, teams: [], score: [0, 0], half: 1, left: [0, 0], turn: 0, starter: 0, ball: null, deck: [], selectable: new Set(), selected: null, mode: 'ai' };
const sleep = ms => new Promise(r => setTimeout(r, ms / S.speed));
const COLS = 'ABCDEF';
const sqName = pc => `${COLS[Math.round(pc.c - 0.01)] || 'C'}${pc.r}`;
const HOME = [{ gk: 8, DEF: 7, MID: 6, FWD: 5 }, { gk: 1, DEF: 2, MID: 3, FWD: 4 }];
const ATT_ROWS = [[4, 3, 2, 1], [5, 6, 7, 8]]; // oranssi, sininen, vihreä linja hyökkääjän rivit
const LINE_NAMES = ['puolustus', 'keskikenttä', 'hyökkäys', 'maalilinja'];
const POS_LABEL = { GK: 'MV', DEF: 'P', MID: 'K', FWD: 'H' };
const POS_FI = { GK: 'Maalivahti', DEF: 'Puolustaja', MID: 'Keskikenttä', FWD: 'Hyökkääjä' };
const T = t => S.teams[t];
const nameHTML = t => `<b class="p${t}">${esc(T(t).name)}</b>`;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const distance = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c);
const isShotSq = (p, r, c) => (p === 0 ? r <= 2 : r >= 7) && c >= 1 && c <= 4;
const defAt = (team, r, c) => T(team).pieces.find(x => x.pos !== 'GK' && !x.inAtt && x.r === r && x.c === c) || null;
// P(x + D10 >= y + D10) (tai > kun strict)
function pGE(x, y, strict) { let n = 0; for (let a = 1; a <= 10; a++) for (let b = 1; b <= 10; b++) if (strict ? x + a > y + b : x + a >= y + b) n++; return n / 100; }

// ------------------------------------------------------------------ log, status, banner, overlay
function log(msg, cls = '') { const d = document.createElement('div'); d.className = cls; d.innerHTML = msg; const L = $('#log'); L.append(d); while (L.children.length > 120) L.firstChild.remove(); L.scrollTop = L.scrollHeight; }
function setMsg(html) { $('#msg').innerHTML = html; }
async function banner(html, small = '', ms = 1400) { const b = $('#banner'); b.innerHTML = html + (small ? `<small>${small}</small>` : ''); b.classList.add('show'); await sleep(ms); b.classList.remove('show'); await sleep(250); }
function openModal(html) { const m = $('#modal'); m.innerHTML = ''; if (typeof html === 'string') m.innerHTML = html; else if (html) m.append(html); $('#overlay').classList.remove('hidden'); return m; }
function closeModal() { $('#overlay').classList.remove('start'); $('#overlay').classList.add('hidden'); $('#modal').innerHTML = ''; $('#modal').className = 'modal'; }
function btn(label, cls, onclick) { const b = document.createElement('button'); b.className = cls; b.innerHTML = label; b.onclick = onclick; return b; }
function renderStatus() {
  const turn = S.teams.length ? `Vuorossa: ${nameHTML(S.turn)}` : '';
  $('#status').innerHTML = S.teams.length ? `<b>${S.half}. puoliaika</b> · ${turn}` : 'Valmiina';
  $('#sbScore0').textContent = S.score[0]; $('#sbScore1').textContent = S.score[1];
  if (S.teams.length) { $('#sbName0').textContent = T(0).name; $('#sbName1').textContent = T(1).name; $('#sbAtt0').textContent = S.left[0]; $('#sbAtt1').textContent = S.left[1]; }
}

// ------------------------------------------------------------------ apufunktiot: raja-arvot, suositukset, pelaajakortit
function fmtNeed(n, dir) {
  if (dir === '≥') { if (n <= 1) return 'mikä tahansa luku riittää'; if (n > 10) return 'ei riitä edes 10'; return `heitä <mark class="need">${n} tai yli</mark> (myös täsmälleen ${n} käy)`; }
  if (n >= 10) return 'mikä tahansa luku riittää'; if (n < 1) return 'ei onnistu (ei edes 1)'; return `heitä <mark class="need">${n} tai alle</mark> (myös täsmälleen ${n} käy)`;
}
function recommend(t, types, probFn, sel) {
  if (sel && sel.card) return null;
  const base = probFn(null); if (base >= 0.85) return null;
  const c = aiCard(t, types, probFn); if (!c) return null;
  return { card: c, text: `Suositus: <b>${c.label}</b> – onnistumisen todennäköisyys ${Math.round(base * 100)} % → <mark>${Math.round(probFn(c) * 100)} %</mark>` };
}
// syötön laskenta: syöttötaito (+ kortti) − etäisyys ruutuina
function passCalc(skill, dist, bonus = 0) {
  const need = skill + bonus - dist;
  return { need, txt: `syöttötaito ${skill}${bonus ? ' + kortti ' + bonus : ''} − ${dist} ${dist === 1 ? 'ruutu' : 'ruutua'} = <mark>${need}</mark>` };
}
// kortin nimipalkki: peittää kuvan nimen ja näyttää pelaajan nykyisen nimen joukkueen värillä
function nbar(pc, crop) {
  const len = Math.max(4, pc.name.length), fs = Math.min(9.5, 116 / len);
  return `<span class="nbar${crop ? ' crop' : ''}" style="color:${pc.cc};font-size:${fs.toFixed(2)}cqw">${esc(pc.name)}</span>`;
}
function showDuel(a, b, la, lb, opts = {}) {
  const card = (x, l) => `<div class="dc" data-uid="${x.uid}" style="--c:var(--t${x.team})"><div class="cw cardbox"><img src="${x.img}" alt="" style="background-color:${x.cc}">${nbar(x)}</div><div>${esc(x.name)}</div><div class="dl">${l}</div></div>`;
  const d = $('#duel');
  // sijoita kortit puoliskolle, jossa pelaajat eivät ole, jotta heidän sijaintinsa näkyy kentällä
  const ys = [a, b].map(x => x.y).filter(y => y != null), avg = ys.length ? ys.reduce((m, y) => m + y, 0) / ys.length : 50;
  d.className = 'show ' + (avg < 50 ? 'dbottom' : 'dtop') + (opts.small ? ' small' : '') + (S.duelHidden ? ' dhide' : '');
  const tg = $('#duelToggle'); tg.style.display = ''; tg.textContent = S.duelHidden ? 'Näytä kortit' : 'Piilota kortit';
  // vasemman kenttäpuoliskon joukkue (0) aina vasemmalle, oikean (1) oikealle
  let L = [a, la], R = [b, lb]; if (!opts.arrow && a.team > b.team) { L = [b, lb]; R = [a, la]; }
  d.innerHTML = card(L[0], L[1]) + `<div class="vs">${opts.arrow ? '→' : 'VS'}</div>` + card(R[0], R[1]);
}
// pelattu taktiikkakortti pienenä pelaajakortin päälle
function duelCard(pc, card) {
  const cw = $(`#duel .dc[data-uid="${pc.uid}"] .cw`); if (!cw || !card) return;
  const i = document.createElement('img'); i.className = 'usedcard'; i.src = card.img; i.alt = card.label; i.title = card.label; cw.append(i);
}
function hideDuel() { $('#duel').className = ''; $('#duelToggle').style.display = 'none'; }


// pelin äänet: taustamusiikki, maali, onnistunut toiminto ja pilli
const _au = n => { const a = new Audio(`assets/audio/${n}.mp3`); a.preload = 'auto'; return a; };
const _snd = { whistle: _au('whistle'), goal: _au('goal'), success: _au('success'), bg: _au('background') };
_snd.bg.loop = true; _snd.bg.volume = 0.05;
const _play = (a, vol) => { try { a.pause(); a.currentTime = 0; if (vol != null) a.volume = vol; const r = a.play(); if (r && r.catch) r.catch(() => {}); } catch (e) {} };
const sfx = {
  roll() {}, cheer() {}, ole() {}, clip() {},
  goal() { _play(_snd.goal, 0.8); },
  success() { _play(_snd.success, 0.6); },
  whistle(n = 1) { _play(_snd.whistle, 0.7); if (n > 1) setTimeout(() => { const c = _snd.whistle.cloneNode(); c.volume = 0.7; c.play().catch(() => {}); }, 1500); },
  bgStart() { try { const r = _snd.bg.play(); if (r && r.catch) r.catch(() => {}); } catch (e) {} },
  bgStop() { try { _snd.bg.pause(); _snd.bg.currentTime = 0; } catch (e) {} },
};

// ------------------------------------------------------------------ dice
const cube = { rx: 0, ry: 0, spin: 0 };
function dieMarkup(k) {
  const pts = []; for (let i = 0; i < 10; i++) { const a = (i * 36 - 90) * Math.PI / 180, r = i % 2 === 0 ? 47 : 39; pts.push(`${(50 + r * Math.cos(a)).toFixed(1)},${(50 + r * Math.sin(a)).toFixed(1)}`); }
  const ln = [0, 2, 4, 6, 8].map(i => { const [x, y] = pts[i].split(','); return `<line x1="50" y1="50" x2="${x}" y2="${y}"/>`; }).join('') + [1, 3, 5, 7, 9].map(i => { const [x, y] = pts[i].split(','); const [x2, y2] = pts[(i + 1) % 10].split(','); return `<line x1="${x}" y1="${y}" x2="${x2}" y2="${y2}"/>`; }).join('');
  return `<svg viewBox="0 0 100 100"><defs><linearGradient id="dg${k}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--d1,#ccc)"/><stop offset="1" style="stop-color:var(--d2,#888)"/></linearGradient></defs><polygon points="${pts.join(' ')}" fill="url(#dg${k})" style="stroke:var(--ds,#333)" stroke-width="2"/><g style="stroke:var(--ds,#333)" stroke-width="1.2" opacity=".55">${ln}</g></svg><span class="dnum">–</span>`;
}
function initDice() {
  $('#dieL').innerHTML = dieMarkup('L'); $('#dieR').innerHTML = dieMarkup('R');
  S.activeDie = $('#dieL'); paintDie($('#dieL'), 'gray'); paintDie($('#dieR'), 'gray');
  const pips = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  $('#d6').innerHTML = [1, 2, 3, 4, 5, 6].map(n => `<div class="face f${n}">${pips[n].map(i => `<i style="grid-row:${Math.floor(i / 3) + 1};grid-column:${i % 3 + 1}"></i>`).join('')}</div>`).join('');
}
const CUBE_ROT = { 1: [0, 0], 6: [0, 180], 2: [0, -90], 5: [0, 90], 3: [-90, 0], 4: [90, 0] };
let rollResolve = null;
function updD6() { $('#d6wrap').style.display = S.phase === 'attack' ? 'none' : ''; }
const mixHex = (h, t, k) => { const n = x => parseInt(x, 16), a = [n(h.slice(1, 3)), n(h.slice(3, 5)), n(h.slice(5, 7))], b = [n(t.slice(1, 3)), n(t.slice(3, 5)), n(t.slice(5, 7))]; return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
function dicePal(id) {
  if (id === 'gray') return ['#f0f0f0', '#a3a3a3', '#4a4a4a', '#222', 'rgba(200,200,200,.35)'];
  const c = colorById(id); return [mixHex(c.hex, '#ffffff', .45), c.hex, mixHex(c.hex, '#000000', .55), c.ink, c.hex + 'b3'];
}
function paintDie(el, name) { const c = dicePal(name); ['--d1', '--d2', '--ds', '--dn', '--dg'].forEach((k, i) => el.style.setProperty(k, c[i])); }
const setNum = (el, v) => { el.querySelector('.dnum').textContent = v; };
// kahden joukkueen heitot: molemmat nopat näkyvät, tulos jää näkyviin vertailua varten
function renderVs(active) {
  const L = $('#dieL'), R = $('#dieR');
  paintDie(L, S.colors[0]); paintDie(R, S.colors[1]);
  setNum(L, S.vsVals[0] == null ? '–' : S.vsVals[0]); setNum(R, S.vsVals[1] == null ? '–' : S.vsVals[1]);
  $('#wrapR').style.display = ''; $('#capL').textContent = T(0).name.slice(0, 12); $('#capR').textContent = T(1).name.slice(0, 12);
  L.classList.toggle('active', active === 0); R.classList.toggle('active', active === 1);
  S.activeDie = active === 1 ? R : L; S.diceMode = 'vs';
}
function startVs() { S.vsVals = [null, null]; if (S.teams.length) renderVs(null); }
function setDiceInfo(t, label, sides, opts = {}) {
  $('#dwho').innerHTML = nameHTML(t); $('#dwhat').textContent = label;
  const L = $('#dieL'), R = $('#dieR');
  if (opts.vs) { renderVs(t); }
  else if (opts.limit) {
    paintDie(L, S.colors[t]); setNum(L, '–'); L.classList.add('active'); R.classList.remove('active');
    paintDie(R, 'gray'); setNum(R, clamp(opts.limit.n, 0, 10)); $('#wrapR').style.display = '';
    $('#capL').textContent = T(t).name.slice(0, 12); $('#capR').textContent = opts.limit.dir === '≤' ? 'tai alle' : 'tai yli';
    S.activeDie = L; S.diceMode = 'solo';
  } else {
    paintDie(L, S.colors[t]); setNum(L, '–'); L.classList.add('active'); $('#wrapR').style.display = 'none';
    $('#capL').textContent = T(t).name.slice(0, 12); S.activeDie = L; S.diceMode = 'plain';
  }
}
function waitRollClick(sides) {
  return new Promise(res => {
    const b = $('#rollbtn'); b.disabled = false; b.textContent = 'Heitä';
    const die = S.activeDie;
    const done = () => { b.disabled = true; b.textContent = 'Heitä'; b.onclick = null; die.onclick = null; die.style.cursor = ''; rollResolve = null; res(); };
    b.onclick = done; die.onclick = done; die.style.cursor = 'pointer'; rollResolve = done;
  });
}
async function animateDie(sides, v, fast) {
  const dur = fast ? 520 : 950;
  if (sides === 10) {
    const d = S.activeDie, n = d.querySelector('.dnum'); d.classList.remove('land'); d.classList.add('rolling'); sfx.roll(dur / S.speed / 1000);
    const iv = setInterval(() => n.textContent = rnd(10), 70);
    await sleep(dur); clearInterval(iv); d.classList.remove('rolling'); n.textContent = v; void d.offsetWidth; d.classList.add('land');
  } else {
    const c = $('#d6'); c.classList.toggle('fast', !!fast); cube.spin += 2 + Math.floor(Math.random() * 2);
    const [rx, ry] = CUBE_ROT[v]; c.style.transform = `rotateX(${rx - 360 * cube.spin}deg) rotateY(${ry - 360 * (cube.spin + 1)}deg)`;
    await sleep(dur);
  }
  await sleep(fast ? 120 : 380);
}
async function rollOnce(t, sides, label, minor, hint, opts = {}) {
  if (sides === 6) return rnd(6); // D6-noppaa ei näytetä: arvonnat tehdään automaattisesti
  setDiceInfo(t, label, sides, opts);
  if (!minor && T(t).human && !S.autoRolls) { setMsg(`${nameHTML(t)}: <b>${esc(label)}</b>`); $('#info').innerHTML = hint || ''; await waitRollClick(sides); $('#info').innerHTML = ''; } else await sleep(minor ? 120 : 400);
  const v = rnd(sides);
  await animateDie(sides, v, minor);
  if (sides === 6) updD6();
  if (opts.vs) S.vsVals[t] = v;
  if (!minor) {
    log(`${esc(T(t).name)}: ${esc(label)} → <b>${v}</b>`);
    const R = $('#rolls'), ch = document.createElement('span'); ch.className = 'rchip'; ch.style.setProperty('--c', `var(--t${t})`);
    ch.innerHTML = `${esc(T(t).name.slice(0, 10))}: ${esc(label.split(/[ :(]/)[0])} <b>${v}</b>`; R.append(ch); while (R.children.length > 6) R.firstChild.remove();
  }
  return v;
}
const hasCard = (t, type) => T(t).hand.find(c => c.type === type);
// minor = pieni heitto (automaattinen); good(v) = tekoäly arvioi onko tulos hyvä (Extra Throw -päätökseen)
async function roll(t, sides, label, { minor = false, good = null, hint = '', vs = false, limit = null } = {}) {
  const o = { vs, limit };
  let v = await rollOnce(t, sides, label, minor, hint, o);
  while (!minor && hasCard(t, 'extra')) {
    const d = await decide(t, {
      msg: `${nameHTML(t)}: ${esc(label)} → <b>${v}</b>. Käytätkö <b>Extra Throw</b> -kortin ja heität uudelleen?`,
      buttons: [{ label: `Hyväksy ${v}`, value: 'ok', primary: true }, { label: 'Extra Throw – heitä uudelleen', value: 're' }],
      ai: () => ({ btn: good && !good(v) ? 're' : 'ok' }),
    });
    if (d.btn !== 're') break;
    await useCard(t, hasCard(t, 'extra'));
    v = await rollOnce(t, sides, label + ' (uusinta)', minor, hint, o);
  }
  return v;
}

// ------------------------------------------------------------------ cards
function dealTactics() {
  const hands = [[], []]; let deck = [];
  T(0).used = []; T(1).used = [];
  let uid = 0;
  const fresh = () => shuffle(TACTICS).map(c => ({ ...c, uid: ++uid }));
  const need = [T(0).coach.tactics, T(1).coach.tactics];
  while (hands[0].length < need[0] || hands[1].length < need[1]) {
    for (const t of [0, 1]) { if (hands[t].length >= need[t]) continue; if (!deck.length) deck = fresh(); hands[t].push(deck.pop()); }
  }
  for (const t of [0, 1]) T(t).hand = hands[t].sort((a, b) => a.type.localeCompare(b.type) || a.v - b.v);
}
async function useCard(t, card) {
  const h = T(t).hand, i = h.indexOf(card); if (i < 0) return;
  h.splice(i, 1); T(t).used.push(card); renderPanels();
  log(`${esc(T(t).name)} käyttää kortin <b>${card.label}</b>`, 'hi');
  const f = $('#flash'); f.innerHTML = `<img src="${card.img}" alt=""><span>${esc(T(t).name)}: ${card.label}</span>`; f.classList.add('show');
  await sleep(900); f.classList.remove('show'); await sleep(200);
}
// tekoälyn korttivalinta: probFn(card|null) -> todennäköisyys
function aiCard(t, types, probFn) {
  const cards = T(t).hand.filter(c => types.includes(c.type)); if (!cards.length) return null;
  const base = probFn(null); let max = base; const ps = cards.map(c => { const p = probFn(c); max = Math.max(max, p); return [c, p]; });
  if (max - base < 0.07) return null;
  return ps.filter(([, p]) => p >= max - 0.03).sort((a, b) => a[0].v - b[0].v)[0][0];
}

// ------------------------------------------------------------------ panels (joukkueet, kädet, rosterit)
function tipAttrs(img, txt, price, pc) { return `data-tipimg="${img}" data-tiptxt="${esc(txt)}"${price ? ` data-tipprice="${esc(price)}"` : ''}${pc ? ` data-tipcc="${pc.cc}" data-tipname="${esc(pc.name)}"` : ''}`; }
function blinkVH(t, on) { const e = $('#coach' + t + ' .vh'); if (e) e.classList.toggle('blink', on); }
function renderCoaches() {
  for (const t of [0, 1]) {
    const el = $('#coach' + t); if (!S.teams.length) { el.innerHTML = ''; continue; }
    const co = T(t).coach;
    el.innerHTML = `<b>${esc(co.name)}</b><span class="cm" title="Hyökkäysvuoroja puoliajalla">H <em>${co.attacks}</em></span><span class="cm" title="Taktiikkakortit">T <em>${co.tactics}</em></span><span class="cm vh" title="Vastahyökkäys: heitä tämä luku tai alle">VH <em>≤${co.counter}</em></span>`;
    el.removeAttribute('title'); el.dataset.tipimg = co.img; el.dataset.tiptxt = co.name; el.onclick = null;
  }
}
function renderPanels() {
  renderCoaches();
  for (const t of [0, 1]) {
    const el = $('#panel' + t); if (!S.teams.length) { el.innerHTML = ''; continue; }
    const tm = T(t), co = tm.coach, pend = pending && pending.team === t ? pending : null;
    const hide = S.hideAI && !tm.human;
    const hand = tm.hand.map((c, i) => {
      const playable = pend && pend.pred && pend.pred(c), sel = pend && pend.sel.card === c;
      const cls = ['tcard', playable ? 'playable' : '', sel ? 'sel' : '', pend && pend.rec === c && !sel ? 'rec' : '', pend && pend.pred && !playable ? 'dim' : ''].join(' ');
      return `<button class="${cls}" data-i="${i}" ${hide ? '' : tipAttrs(c.img, c.label)} title="${hide ? '?' : c.label}"><img src="${hide ? 'assets/tactics/Back.png' : c.img}" alt="${c.label}">${playable && pend.probs && pend.probs.has(c) ? `<span class="cprob">${Math.round(pend.probs.get(c) * 100)} %</span>` : ''}</button>`;
    }).join('') || '<div class="hand-empty">Ei kortteja</div>';
    const roster = [...tm.pieces].sort((a, b) => ['GK', 'DEF', 'MID', 'FWD'].indexOf(a.pos) - ['GK', 'DEF', 'MID', 'FWD'].indexOf(b.pos)).map(p =>
      `<div class="rcard cardbox ${p.inAtt ? 'inatt' : ''} ${S.ball === p ? 'hasball' : ''}" style="background-image:url(${p.img});background-color:${p.cc}" ${tipAttrs(p.img, p.name, fmtEUR(p.price), p)}>${nbar(p, true)}</div>`).join('');
    const teamVal = tm.pieces.reduce((m, p) => m + p.price, 0);
    el.classList.toggle('active', S.turn === t && S.started);
    el.innerHTML = `
      <div class="phead"><span class="dot" style="background:var(--t${t})"></span><span class="pname">${esc(tm.name)}${tm.human ? '' : ' <small>(tekoäly)</small>'}</span><span class="att-dot" style="--c:var(--t${t});--ink:var(--t${t}i)" title="Hyökkäyksiä jäljellä">${S.left[t]}</span><span class="pgoals">${S.score[t]}</span></div>
      
      <div class="htitle"><span>Taktiikkakortit</span><span>${tm.hand.length} kpl</span></div>
      <div class="hand">${hand}</div>
      <div class="htitle"><span>Pelaajakortit</span><span title="${fmtEUR(teamVal)}">Arvo ${fmtM(teamVal)}</span></div><div class="roster">${roster}</div>`;
  }
}
for (const t of [0, 1]) $('#panel' + t).addEventListener('click', e => {
  const c = e.target.closest('.tcard'); if (!c || !pending || pending.team !== t) return;
  const card = T(t).hand[+c.dataset.i]; if (card && pending.pred && pending.pred(card)) pending.toggleCard(card);
});

// tooltip
const tip = $('#tip');
document.addEventListener('mouseover', e => {
  const x = e.target.closest('[data-tipimg]'); if (!x) return;
  const pr = x.dataset.tipprice, cc = x.dataset.tipcc, nm = x.dataset.tipname; tip.innerHTML = `<div class="tipcard cardbox"${cc ? ` style="background-color:${cc}"` : ''}><img src="${x.dataset.tipimg}" alt="">${nm ? nbar({ name: nm, cc }) : ''}${pr ? `<div class="tprice"${cc ? ` style="color:${cc}"` : ''}>${pr}</div>` : ''}</div>`; tip.style.opacity = 1;
});
document.addEventListener('mouseout', e => { if (e.target.closest('[data-tipimg]')) tip.style.opacity = 0; });
document.addEventListener('mousemove', e => {
  if (tip.style.opacity !== '1') return;
  const w = 200, h = tip.offsetHeight; let x = e.clientX + 16, y = e.clientY + 12;
  if (x + w > innerWidth) x = e.clientX - w - 12; if (y + h > innerHeight) y = innerHeight - h - 6;
  tip.style.left = x + 'px'; tip.style.top = Math.max(4, y) + 'px';
});

// ------------------------------------------------------------------ tokens
function buildTokens() {
  const layer = $('#tokens'); layer.innerHTML = '';
  for (const tm of S.teams) for (const pc of tm.pieces) {
    const e = document.createElement('div');
    e.className = `tok off ${pc.pos}`; e.style.setProperty('--tc', `var(--t${pc.team})`);
    e.style.setProperty('--pc', `var(--${{ GK: 'gk', DEF: 'orange', MID: 'blue', FWD: 'green' }[pc.pos]})`);
    e.innerHTML = `<div class="shirt">${POS_LABEL[pc.pos]}</div><div class="nm">${esc(pc.name)}</div>`;
    e.dataset.tipimg = pc.img; e.dataset.tipprice = fmtEUR(pc.price); e.dataset.tipcc = pc.cc; e.dataset.tipname = pc.name; e.style.setProperty('--ti', colorById(S.colors[pc.team]).ink);
    e.onclick = () => { if (pending && pending.pickTarget) pending.pickTarget(pc); };
    layer.append(e); pc.el = e;
  }
  $('#coords').innerHTML = '';
}
function sync() {
  const cells = {};
  for (const tm of S.teams) for (const pc of tm.pieces) { if (pc.r == null) continue; (cells[pc.r + ',' + pc.c] ||= []).push(pc); }
  for (const tm of S.teams) for (const pc of tm.pieces) {
    const e = pc.el; if (!e) continue;
    if (pc.pen) { pc.x = pc.pen.x; pc.y = pc.pen.y; pc.ox = 0; pc.oy = 0; e.style.left = `${pc.x}%`; e.style.top = `${pc.y}%`; e.classList.remove('off'); e.classList.remove('selectable', 'selected', 'carrier', 'offside'); e.style.zIndex = 5; continue; }
    if (pc.r == null) { e.classList.add('off'); continue; }
    const grp = cells[pc.r + ',' + pc.c], i = grp.indexOf(pc), n = grp.length, off = i - (n - 1) / 2;
    pc.x = (8 - pc.r + 0.5) / 8 * 100; pc.y = (pc.c + 0.5) / 6 * 100; pc.ox = off * 5; pc.oy = off * 3.2;
    if (pc.pos === 'GK') { pc.x = pc.r === 8 ? -3.1 : 103.1; pc.ox = 0; pc.oy = 0; }
    e.style.left = `calc(${pc.x}% + ${pc.ox}cqw)`; e.style.top = `calc(${pc.y}% + ${pc.oy}cqw)`;
    e.classList.remove('off');
    e.classList.toggle('selectable', S.selectable.has(pc)); e.classList.toggle('selected', S.selected === pc);
    e.classList.toggle('carrier', S.ball === pc); e.classList.toggle('offside', !!(S.offsideSet && S.offsideSet.has(pc)));
    e.style.zIndex = S.ball === pc ? 5 : '';
  }
  const b = $('#ball');
  const B = S.ballOverride || S.ball;
  if (B && (S.ballOverride || B.r != null)) { b.classList.remove('off'); const key = B.x + ',' + B.y + ',' + B.ox + ',' + B.oy; if (key !== S.ballKey) {
      const from = S.ballPos, to = { x: B.x, y: B.y, ox: B.ox + 3.4, oy: B.oy + 2.2 };
      S.ballKey = key; S.ballAngle = (S.ballAngle || 0) + 540; b.style.transform = `translate(-50%,-50%) rotate(${S.ballAngle}deg)`;
      if (from) ballTrail(from, to);
      b.classList.remove('fly'); void b.offsetWidth; b.classList.add('fly'); clearTimeout(S.flyT); S.flyT = setTimeout(() => b.classList.remove('fly'), 700);
      S.ballPos = to;
    } b.style.left = `calc(${B.x}% + ${B.ox + 3.4}cqw)`; b.style.top = `calc(${B.y}% + ${B.oy + 2.2}cqw)`; } else b.classList.add('off');
}
// pallon lentorata: haalenevat haamupallot reitin varrella
function ballTrail(a, b) {
  const board = $('#board');
  for (let i = 1; i <= 5; i++) {
    const t = i / 6, g = document.createElement('div'); g.className = 'ballghost';
    g.style.left = `calc(${a.x + (b.x - a.x) * t}% + ${a.ox + (b.ox - a.ox) * t}cqw)`;
    g.style.top = `calc(${a.y + (b.y - a.y) * t}% + ${a.oy + (b.oy - a.oy) * t}cqw)`;
    g.style.animationDelay = `${i * 70}ms`; board.append(g); setTimeout(() => g.remove(), 1100);
  }
}
function highlight(pcs) { for (const t of S.teams) for (const p of t.pieces) p.el.classList.toggle('hl', pcs.includes(p)); }
function renderAll() { renderPanels(); renderStatus(); sync(); }

// ------------------------------------------------------------------ päätökset (ihmiset klikkaa, tekoäly päättää)
let pending = null;
/* spec: { msg, info?(sel), targets?:[piece], cardPred?, buttons:[{label,value,needsTarget,primary}], ai?() } */
// klikattavat ruudut kentällä (liikkumisen kohderuudun valinta)
function showCells(cells, sel, onPick) {
  hideCells(); if (!cells || !cells.length) return;
  const board = $('#board');
  for (const c of cells) {
    if (c.disabled) continue;
    const e = document.createElement('div'); e.className = 'mvcell' + (c.opp ? ' opp' : ''); e.dataset.r = c.nr; e.dataset.c = c.nc;
    e.style.left = `${(8 - c.nr) / 8 * 100}%`; e.style.top = `${c.nc / 6 * 100}%`;
    e.title = c.opp ? `Ruudussa vastustaja ${c.opp.name}` : 'Vapaa ruutu';
    e.onclick = () => { sel.cell = { r: c.nr, c: c.nc }; $$('.mvcell').forEach(x => x.classList.toggle('chosen', x === e)); onPick(); };
    board.append(e);
  }
}
function hideCells() { $$('.mvcell').forEach(e => e.remove()); }
// taktiikkakortin lento kädestä pelaajakortin päälle ja takaisin
function cardRect(t, card) { const i = T(t).hand.indexOf(card), el = $(`#panel${t} .tcard[data-i="${i}"]`); return el ? el.getBoundingClientRect() : null; }
function flyCard(card, from, to, cb) {
  if (!from || !to) { cb && cb(); return; }
  const i = document.createElement('img'); i.src = card.img; i.className = 'flycard'; i.alt = '';
  Object.assign(i.style, { left: from.left + 'px', top: from.top + 'px', width: from.width + 'px', height: from.height + 'px' });
  document.body.append(i);
  requestAnimationFrame(() => requestAnimationFrame(() => Object.assign(i.style, { left: to.left + 'px', top: to.top + 'px', width: to.width + 'px', height: to.height + 'px' })));
  setTimeout(() => { i.remove(); cb && cb(); }, 520 / Math.min(S.speed, 2));
}
// valittu kortti näkyy pienenä pelaajakortin päällä; sitä klikkaamalla se palaa käteen
function syncSelCard(t, spec, sel) {
  const P = pending; if (!P) return;
  const target = spec.cardOn || null, cw = target ? $(`#duel .dc[data-uid="${target.uid}"] .cw`) : null, have = $('.selcard');
  if (sel.card && (!have || P.attached !== sel.card)) {
    if (have) have.remove();
    if (!cw) { P.attached = null; return; }
    const card = sel.card, r = cw.getBoundingClientRect(), k = $('#duel').classList.contains('small') ? 0.38 : 0.42, w = r.width * k;
    P.attached = card;
    flyCard(card, cardRect(t, card), { left: r.right + r.width * 0.08 - w, top: r.bottom + r.height * 0.03 - w, width: w, height: w }, () => {
      if (pending !== P || sel.card !== card) return;
      const c2 = $(`#duel .dc[data-uid="${target.uid}"] .cw`); if (!c2 || $('.selcard')) return;
      const el = document.createElement('img'); el.className = 'usedcard selcard'; el.src = card.img; el.alt = card.label; el.title = 'Klikkaa palauttaaksesi kortin käteen';
      el.onclick = e => { e.stopPropagation(); P.toggleCard(card); }; c2.append(el);
    });
  } else if (!sel.card && P.attached) {
    const card = P.attached; P.attached = null;
    if (have) { const from = have.getBoundingClientRect(); have.remove(); flyCard(card, from, cardRect(t, card)); }
  }
}
function decide(t, spec) {
  if (!T(t).human) {
    return (async () => {
      setMsg(`${nameHTML(t)} miettii…`); await sleep(520);
      const r = spec.ai ? spec.ai() : { btn: spec.buttons[0].value };
      return { btn: r.btn, target: r.target || null, card: r.card || null, cell: r.cell || null };
    })();
  }
  return new Promise(resolve => {
    const sel = { target: null, card: null, cell: null };
    S.selectable = new Set(spec.targets || []); S.selected = null;
    showCells(spec.cells, sel, () => ui());
    pending = { team: t, pred: spec.cardPred || null, sel, attached: null };
    const ui = () => {
      setMsg(spec.msg);
      const sg = spec.suggest ? spec.suggest(sel) : null; pending.rec = sg ? sg.card : null;
      pending.probs = new Map(); if (spec.prob && spec.cardPred) for (const c of T(t).hand) if (spec.cardPred(c)) { const p = spec.prob(c, sel); if (p != null) pending.probs.set(c, p); }
      $('#info').innerHTML = (spec.info ? spec.info(sel) || '' : '') + (sg ? `<br>${sg.text}` : '');
      const sc = sel.card || (sg && sg.card);
      $('#cardprev').innerHTML = sc ? `<img src="${sc.img}" alt=""><div>${sel.card ? 'Valittu kortti' : 'Suositeltu kortti'}: <b>${sc.label}</b>${sel.card ? '' : '<br><small>Klikkaa tätä korttia tai korttia kädessäsi ottaaksesi sen käyttöön</small>'}</div>` : '';
      if (spec.preview) spec.preview(sel);
      const a = $('#actions'); a.innerHTML = '';
      for (const b of spec.buttons) {
        const e = btn(b.label, 'abtn' + (b.primary ? ' primary' : ''), () => finish(b));
        e.disabled = !!(b.needsTarget && !sel.target) || !!(b.needsCell && !sel.cell) || !!b.disabled; a.append(e);
      }
      S.selected = sel.target; renderPanels(); sync(); syncSelCard(t, spec, sel);
      const cp = $('#cardprev'); cp.style.cursor = sc ? 'pointer' : ''; cp.onclick = sc ? () => pending && pending.toggleCard(sc) : null;
    };
    pending.toggleCard = c => { sel.card = sel.card === c ? null : c; ui(); };
    pending.pickTarget = pc => { if (!S.selectable.has(pc)) return; sel.target = pc; ui(); };
    const finish = b => {
      $$('.selcard').forEach(e => e.remove()); pending = null; S.selectable = new Set(); S.selected = null; $('#actions').innerHTML = ''; $('#info').innerHTML = ''; $('#cardprev').innerHTML = ''; $('#cardprev').onclick = null; if (spec.preview) hideDuel();
      renderPanels(); sync(); hideCells(); resolve({ btn: b.value, target: sel.target, card: sel.card, cell: sel.cell });
    };
    ui();
  });
}

// ------------------------------------------------------------------ pelin säännöt: syöttö, riisto, laukaus
function resetPositions() {
  for (const tm of S.teams) for (const pc of tm.pieces) { if (pc.home) { pc.r = pc.home.r; pc.c = pc.home.c; } pc.inAtt = false; pc.line = -1; }
  S.ball = null; S.ballOverride = null; sync();
}
// pallonriisto: palauttaa true jos hyökkääjä säilyttää pallon
async function tackle(a, att, def, defBonus = 0) {
  startVs();
  const d = 1 - a; highlight([att, def]);
  showDuel(att, def, `Hyökkäystaito <mark>${att.as}</mark>`, `Puolustustaito <mark>${def.ds}</mark>${defBonus ? ' +' + defBonus : ''}`);
  log(`Pallonriisto: <b>${esc(att.name)}</b> (HT ${att.as}) vs <b>${esc(def.name)}</b> (PT ${def.ds}${defBonus ? '+' + defBonus : ''})`, 'hi');
  const pAtt = (c, bA = 0) => pGE(att.as + bA + (c && c.type === 'attack' ? c.v : 0), def.ds + defBonus);
  const da = await decide(a, {
    cardOn: att,
    msg: `${nameHTML(a)}: pallonriisto – ${esc(att.name)} (hyökkäystaito ${att.as}) vastaan ${esc(def.name)} (puolustustaito ${def.ds}). Valitse tarvittaessa <b>Hyökkäys +n</b> tai <b>Skill Pass</b>.`,
    cardPred: c => c.type === 'attack' || c.type === 'skill',
    buttons: [{ label: 'Jatka', value: 'go', primary: true }],
    info: sel => {
      if (sel.card && sel.card.type === 'skill') return 'Skill Pass: vastustaja ei voi riistää ilman Steal the Ball -korttia.';
      const b = sel.card && sel.card.type === 'attack' ? sel.card.v : 0;
      return `Voitat riiston, kun hyökkäys ${att.as + b}+D10 ≥ puolustus ${def.ds + defBonus}+D10. todennäköisyys <mark>${Math.round(pAtt(sel.card) * 100)} %</mark>`;
    },
    suggest: sel => recommend(a, ['attack', 'skill'], c => c && c.type === 'skill' ? 0.95 : pAtt(c), sel),
    prob: c => c.type === 'skill' ? 0.95 : pAtt(c),
    ai: () => {
      const sk = hasCard(a, 'skill');
      if (sk && pAtt(null) < 0.75) return { btn: 'go', card: sk };
      return { btn: 'go', card: aiCard(a, ['attack'], c => pAtt(c)) };
    },
  });
  let skill = false, bA = 0;
  if (da.card) { await useCard(a, da.card); duelCard(att, da.card); if (da.card.type === 'skill') skill = true; else if (da.card.type === 'attack') bA = da.card.v; }
  const pDef = c => skill ? (c && c.type === 'steal' ? 0.6 : 0.02) : c && c.type === 'steal' ? 1 : 1 - pGE(att.as + bA, def.ds + defBonus + (c && c.type === 'defense' ? c.v : 0));
  const dd = await decide(d, {
    cardOn: def,
    msg: `${nameHTML(d)}: puolustus! ${skill ? 'Hyökkääjä käytti <b>Skill Passin</b> – vain <b>Steal the Ball</b> auttaa.' : 'Valitse <b>Puolustus +n</b> tai <b>Steal the Ball</b>.'}`,
    cardPred: c => skill ? c.type === 'steal' : (c.type === 'defense' || c.type === 'steal'),
    buttons: [{ label: 'Jatka', value: 'go', primary: true }],
    info: sel => {
      if (sel.card && sel.card.type === 'steal') return skill ? 'Steal the Ball: riisto ratkaistaan normaalisti.' : 'Steal the Ball: saat pallon automaattisesti!';
      const b = sel.card && sel.card.type === 'defense' ? sel.card.v : 0;
      return `Voitat pallon, kun puolustus ${def.ds + defBonus + b}+D10 > hyökkäys ${att.as + bA}+D10. todennäköisyys <mark>${Math.round(pDef(sel.card) * 100)} %</mark>`;
    },
    suggest: sel => recommend(d, skill ? ['steal'] : ['defense', 'steal'], pDef, sel),
    prob: c => pDef(c),
    ai: () => {
      const st = hasCard(d, 'steal');
      if (st && (!skill || pGE(att.as + bA, def.ds + defBonus) > 0.45)) return { btn: 'go', card: st };
      if (skill) return { btn: 'go' };
      return { btn: 'go', card: aiCard(d, ['defense'], c => pDef(c)) };
    },
  });
  let steal = false, bD = 0;
  if (dd.card) { await useCard(d, dd.card); duelCard(def, dd.card); if (dd.card.type === 'steal') steal = true; else bD = dd.card.v; }
  let keep;
  if (steal && !skill) { log(`${esc(def.name)} varastaa pallon!`, 'hi'); keep = false; }
  else if (skill && !steal) { log(`Skill Pass! ${esc(att.name)} säilyttää pallon.`, 'hi'); keep = true; }
  else {
    const va = await roll(a, 10, `${att.name} hyökkää`, { vs: true, good: v => v >= 6, hint: `Hyökkäys ${att.as + bA}+D10 vs puolustus ${def.ds + bD + defBonus}+D10. Voittotodennäköisyys <mark>${Math.round(pGE(att.as + bA, def.ds + bD + defBonus) * 100)} %</mark>.` });
    const A = att.as + va + bA, need = A - def.ds - bD - defBonus + 1;
    const vd = await roll(d, 10, `${def.name} puolustaa`, { vs: true, good: v => v >= need, hint: `Hyökkääjä heitti <b>${va}</b> → summa <b>${A}</b>. Voitat pallon, jos puolustus ${def.ds + bD + defBonus}+D10 on yli ${A}: ${fmtNeed(need, '≥')}.` });
    const D = def.ds + vd + bD + defBonus; keep = A >= D;
    log(`Hyökkäys ${att.as}+${va}${bA ? '+' + bA : ''} = <b>${A}</b> vs puolustus ${def.ds}+${vd}${bD ? '+' + bD : ''}${defBonus ? '+' + defBonus : ''} = <b>${D}</b> → ${keep ? `${esc(att.name)} säilyttää pallon` : `${esc(def.name)} voittaa pallon`}`, 'hi');
  }
  sfx.success(); highlight([]); hideDuel(); return keep;
}
// laukaus: palauttaa 'goal' | 'save'
async function shoot(a, shooter) {
  startVs();
  const d = 1 - a, gk = T(d).gk; highlight([shooter, gk]);
  S.ball = shooter; sync();
  showDuel(shooter, gk, `Potkutaito <mark>${shooter.shot}</mark>`, `Torjuntataito <mark>${gk.save}</mark>`);
  log(`<b>${esc(shooter.name)}</b> laukoo! (potku ${shooter.shot}) vs ${esc(gk.name)} (torjunta ${gk.save})`, 'hi');
  const pGoal = (c, bD = 0) => pGE(shooter.shot + (c && c.type === 'shot' ? c.v : 0), gk.save + bD, true);
  const ca = await decide(a, {
    cardOn: shooter,
    msg: `${nameHTML(a)}: <b>${esc(shooter.name)}</b> laukoo! Valitse halutessasi <b>Potku +n</b> -kortti.`,
    cardPred: c => c.type === 'shot', buttons: [{ label: 'Potkaise!', value: 'go', primary: true }],
    info: sel => { const b = sel.card ? sel.card.v : 0; return `Maali, kun potku ${shooter.shot + b}+D10 > torjunta ${gk.save}+D10. maali <mark>${Math.round(pGoal(sel.card) * 100)} %</mark>`; },
    suggest: sel => recommend(a, ['shot'], c => pGoal(c), sel),
    prob: c => pGoal(c),
    ai: () => ({ btn: 'go', card: aiCard(a, ['shot'], c => pGoal(c)) }),
  });
  let bA = 0; if (ca.card) { await useCard(a, ca.card); bA = ca.card.v; duelCard(shooter, ca.card); }
  const pSave = c => 1 - pGE(shooter.shot + bA, gk.save + (c && c.type === 'save' ? c.v : 0), true);
  const cd = await decide(d, {
    cardOn: gk,
    msg: `${nameHTML(d)}: ${esc(gk.name)} yrittää torjua! Valitse halutessasi <b>Torjunta +n</b> -kortti.`,
    cardPred: c => c.type === 'save', buttons: [{ label: 'Torju!', value: 'go', primary: true }],
    info: sel => { const b = sel.card ? sel.card.v : 0; return `Torjut, kun torjunta ${gk.save + b}+D10 ≥ potku ${shooter.shot + bA}+D10. torjunta <mark>${Math.round(pSave(sel.card) * 100)} %</mark>`; },
    suggest: sel => recommend(d, ['save'], pSave, sel),
    prob: c => pSave(c),
    ai: () => ({ btn: 'go', card: aiCard(d, ['save'], pSave) }),
  });
  let bD = 0; if (cd.card) { await useCard(d, cd.card); bD = cd.card.v; duelCard(gk, cd.card); }
  const va = await roll(a, 10, `Potku (${shooter.name})`, { vs: true, good: v => v >= 6, hint: `Potku ${shooter.shot + bA}+D10 vs torjunta ${gk.save + bD}+D10. Maalin todennäköisyys <mark>${Math.round(pGE(shooter.shot + bA, gk.save + bD, true) * 100)} %</mark>.` });
  const kick = shooter.shot + va + bA, needS = kick - gk.save - bD;
  const vd = await roll(d, 10, `Torjunta (${gk.name})`, { vs: true, good: v => v >= needS, hint: `Potkaisija heitti <b>${va}</b> → potku <b>${kick}</b>. Torjut, jos torjunta ${gk.save + bD}+D10 ≥ ${kick}: ${fmtNeed(needS, '≥')}.` });
  const save = gk.save + vd + bD;
  log(`Potku ${shooter.shot}+${va}${bA ? '+' + bA : ''} = <b>${kick}</b> vs torjunta ${gk.save}+${vd}${bD ? '+' + bD : ''} = <b>${save}</b>`, 'hi');
  highlight([]); hideDuel();
  const goalX = a === 0 ? 103.1 : -3.1, deep = a === 0 ? 1.2 : -1.2;
  if (kick > save) {
    // pallo lentää verkkoon maalivahdin ohi
    S.ballOverride = { x: goalX, y: 50 + (Math.random() < 0.5 ? -1 : 1) * (9 + Math.random() * 8), ox: deep, oy: 0, r: 1 }; sync(); await sleep(800);
    S.score[a]++; { const lp = S.lastPass; S.goals.push({ team: a, scorer: shooter, assist: lp && lp.to === shooter && lp.from !== shooter && lp.from.team === a ? lp.from : null }); S.lastPass = null; } renderAll(); sfx.goal(); S.endNote = `Maali! ${esc(shooter.name)} (${esc(T(a).name)}), tilanne ${S.score[0]}–${S.score[1]}.`; log(`MAALI! ${esc(shooter.name)} (${esc(T(a).name)}) – ${S.score[0]}–${S.score[1]}`, 'goal');
    await banner('MAALI!', `${esc(shooter.name)} · ${S.score[0]} – ${S.score[1]}`, 2200); return 'goal';
  }
  // pallo lentää maalivahdin käsiin
  S.ballOverride = { x: goalX, y: 50, ox: 0, oy: 0, r: 1 }; sync(); await sleep(800); S.ballOverride = null; S.ball = gk; sync();
  sfx.cheer(false); S.endNote = `${esc(gk.name)} torjui laukauksen.`; log(`${esc(gk.name)} torjuu!`, 'hi'); await banner('TORJUNTA!', esc(gk.name), 1100); return 'save';
}
// kamppailu irtopallosta (8.3): vuorotellen d10, voittaja siirtää lähintä pelaajaansa yhden ruudun
async function scramble(ctx, r, c) {
  const { p, q } = ctx;
  log(`Irtopallo ruudussa ${COLS[c]}${r} – kamppailu!`, 'hi');
  S.ball = null; sync(); const bl = $('#ball'); bl.classList.remove('off'); bl.style.left = `${(8 - r + .5) / 8 * 100}%`; bl.style.top = `${(c + .5) / 6 * 100}%`;
  const nearest = pool => pool.filter(x => x.r != null).reduce((b, x) => (!b || distance(x, { r, c }) < distance(b, { r, c })) ? x : b, null);
  for (let guard = 0; guard < 30; guard++) {
    const aP = nearest(ctx.parts), dP = nearest(T(q).pieces.filter(x => x.pos !== 'GK'));
    const va = await roll(p, 10, 'Kamppailu pallosta', { minor: true }), vd = await roll(q, 10, 'Kamppailu pallosta', { minor: true });
    if (va === vd) continue;
    const w = va > vd ? aP : dP;
    const dr = r - w.r, dc = c - w.c;
    if (Math.abs(dc) >= Math.abs(dr) && dc !== 0) w.c += Math.sign(dc); else w.r += Math.sign(dr);
    sync(); await sleep(350);
    if (w.r === r && w.c === c) {
      log(`${esc(w.name)} saa pallon!`, 'hi');
      if (w.team === p) { ctx.ball = w; return 'att'; }
      return await turnover(ctx, w);
    }
  }
  return await turnover(ctx, nearest(T(q).pieces.filter(x => x.pos !== 'GK')));
}
async function turnover(ctx, holder) {
  const won = `${esc(holder.name)} (${esc(T(holder.team).name)}) riisti pallon ja ${esc(T(ctx.p).name)} hyökkäys päättyy.`;
  S.endNote = won; S.counterRan = false;
  ctx.ball = holder; S.ball = holder; sync();
  await counterAttack(ctx, holder);
  if (!S.counterRan) S.endNote = 'Vastahyökkäys ei onnistunut, mutta ' + won;
  return 'lost';
}
// harhasyöttö (8.3)
async function looseBall(ctx, from) {
  const { p, q } = ctx;
  log('Syöttö menee ohi!', 'hi');
  // pallo päätyy satunnaiseen syötön kohteen viereiseen ruutuun (ylös, alas, vasen tai oikea)
  const nbs = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dr, dc]) => ({ r: from.r + dr, c: from.c + dc })).filter(x => x.r >= 1 && x.r <= 8 && x.c >= 0 && x.c <= 5);
  const t = nbs[Math.floor(Math.random() * nbs.length)], r = t.r, nc = t.c;
  S.ball = null; S.ballOverride = { x: (8 - r + 0.5) / 8 * 100, y: (nc + 0.5) / 6 * 100, ox: 0, oy: 0, r }; sync(); await sleep(1200); S.ballOverride = null;
  const dpc = defAt(q, r, nc); if (dpc) { log(`${esc(dpc.name)} katkaisee pallon.`, 'hi'); return await turnover(ctx, dpc); }
  const mate = ctx.parts.find(x => x.r === r && x.c === nc && x !== from);
  if (mate) { ctx.ball = mate; log(`${esc(mate.name)} saa pallon.`, 'hi'); return 'att'; }
  return await scramble(ctx, r, nc);
}
// syöttö: palauttaa 'ok' (hyökkäys jatkuu) tai 'lost'
async function passBall(ctx, from, to, card) {
  const { p, q } = ctx; let bonus = 0;
  if (card && card.type === 'pass') { bonus = card.v; await useCard(p, card); }
  const dist = distance(from, to), need = from.pass - dist + bonus;
  highlight([from, to]);
  log(`${esc(from.name)} syöttää → ${esc(to.name)} (${dist} ruutua): syöttötaito ${from.pass}${bonus ? ' + ' + bonus : ''} − ${dist} = ${need}, onnistuu jos D10 ≤ ${need}`, 'hi');
  showDuel(from, to, `Syöttötaito <mark>${from.pass}</mark>${bonus ? ' +' + bonus : ''}`, `${dist} ${dist === 1 ? 'ruutu' : 'ruutua'}`, { arrow: true, small: true });
  if (bonus) duelCard(from, card);
  const v = await roll(p, 10, `Syöttö ${from.name} → ${to.name}`, { good: x => x <= need, limit: { n: need, dir: '≤' }, hint: `Laskenta: ${passCalc(from.pass, dist, bonus).txt}. Syöttö onnistuu, kun ${fmtNeed(need, '≤')}.` });
  highlight([]); hideDuel();
  const dpc = defAt(q, to.r, to.c);
  if (v <= need && need > 0) {
    log('Syöttö onnistuu.'); sfx.success(); S.lastPass = { from, to };
    // pallo liikkuu hitaasti syötön kohteeseen ennen mahdollista pallonriistoa
    ctx.ball = to; S.ball = to; sync(); await sleep(1300);
    if (dpc) {
      const keep = await tackle(p, to, dpc);
      if (keep) { ctx.ball = to; return 'ok'; }
      await turnover(ctx, dpc); return 'lost';
    }
    ctx.ball = to; return 'ok';
  }
  log('Syöttö epäonnistuu.');
  const r = await looseBall(ctx, to);
  if (r === 'att') return 'ok'; return 'lost';
}
// torjunnan jälkeen: rebound / kulmapotku. Palauttaa 'continue' tai 'end'
async function afterSave(ctx) {
  const { p, q } = ctx, gk = T(q).gk;
  const v = await roll(q, 10, `${gk.name}: pallo torjunnan jälkeen`, { minor: true });
  if (gk.rebound.includes(v)) {
    const col = await roll(q, 6, 'Rebound: sarake', { minor: true });
    const r = HOME[q].DEF, c = col - 1;
    log(`Rebound! Pallo kimpoaa ruutuun ${COLS[c]}${r}.`, 'hi');
    S.ball = null; sync();
    const dpc = defAt(q, r, c); if (dpc) { S.endNote = `${esc(dpc.name)} (${esc(T(q).name)}) sai pallon torjunnan jälkeen.`; log(`${esc(dpc.name)} saa pallon – hyökkäys päättyy.`); return 'end'; }
    const res = await scramble(ctx, r, c); return res === 'att' ? 'continue' : 'end';
  }
  if (v === gk.corner) {
    log(`Kulmapotku!`, 'hi'); await banner('KULMAPOTKU', '', 900);
    return await cornerKick(ctx);
  }
  S.endNote = `${esc(gk.name)} torjui ja piti pallon.`; log(`${esc(gk.name)} pitää pallon.`); return 'end';
}
// korostettu kulmaruutu kentällä
function cornerMark(r, c) {
  let m = $('#cornerMark');
  if (!m) { m = document.createElement('div'); m.id = 'cornerMark'; m.textContent = 'KULMA'; $('#board').append(m); }
  if (r == null) { m.style.display = 'none'; return; }
  m.style.display = 'grid'; m.style.left = `${(8 - r) / 8 * 100}%`; m.style.top = `${c / 6 * 100}%`;
}
const restoreOthers = ctx => { for (const t of S.teams) for (const pc of t.pieces) if (!ctx.parts.includes(pc) && pc.home) { pc.r = pc.home.r; pc.c = pc.home.c; } sync(); };
const defsAt = (team, r, c) => T(team).pieces.filter(x => x.pos !== 'GK' && !x.inAtt && x.r === r && x.c === c);
async function cornerKick(ctx) {
  const { p, q } = ctx;
  sfx.whistle();
  const side = await roll(p, 6, 'Kulma: puoli', { minor: true });
  const cc = side <= 3 ? 0 : 5, cr = p === 0 ? 1 : 8;
  cornerMark(cr, cc);
  // 1) kulmapotkun antajan valinta: hän ja pallo siirtyvät korostettuun kulmaruutuun
  const tk = await decide(p, {
    msg: `${nameHTML(p)}: valitse kulmapotkun antaja. Hän siirtyy pallon kanssa korostettuun kulmaruutuun.`,
    targets: ctx.parts, buttons: [{ label: 'Valitse antaja', value: 'ok', needsTarget: true, primary: true }],
    info: () => '', ai: () => ({ btn: 'ok', target: [...ctx.parts].sort((a, b) => b.pass - a.pass)[0] }),
  });
  const taker = tk.target; taker.r = cr; taker.c = cc; S.ball = taker; sync(); await sleep(600);
  // 2) muut pelaajat pois kentältä ja uudelleensijoitus maalinteko-ruutuihin
  const rows = p === 0 ? [1, 2] : [7, 8], squares = [];
  for (const r of rows) for (let c = 1; c <= 4; c++) squares.push({ r, c });
  // kussakin ruudussa saa olla enintään yksi pelaaja per joukkue → enintään 8 puolustajaa ja 8 hyökkääjää (muut pysyvät pois kentältä)
  let attackers = shuffle(ctx.parts.filter(x => x !== taker)), defenders = shuffle(T(q).pieces.filter(x => x.pos === 'DEF' || x.pos === 'MID'));
  const extra = attackers.slice(squares.length); attackers = attackers.slice(0, squares.length);
  defenders = defenders.slice(0, squares.length);
  ctx.parts = ctx.parts.filter(x => !extra.includes(x)); extra.forEach(x => { x.inAtt = false; x.line = -1; });
  // kaikki pelaajat pysyvät kentällä: hyökkäykseen valitsemattomat palaavat omalle alueelleen puolustamaan
  for (const pc of T(p).pieces) if (pc.pos !== 'GK' && pc !== taker && !ctx.parts.includes(pc) && pc.home) { pc.r = pc.home.r; pc.c = pc.home.c; }
  // puolustavan joukkueen hyökkääjät kärkkyvät omalla kentänpuoliskollaan vastahyökkäystä
  for (const pc of T(q).pieces) if (pc.pos === 'FWD' && pc.home) { pc.r = pc.home.r; pc.c = pc.home.c; }
  for (const pc of [...attackers, ...defenders]) { pc.r = null; pc.c = null; }
  sync(); await sleep(400);
  const sqD = shuffle(squares), sqA = shuffle(squares);
  defenders.forEach((d, i) => { d.r = sqD[i].r; d.c = sqD[i].c; });
  sync(); await sleep(700);
  attackers.forEach((x, i) => { x.r = sqA[i].r; x.c = sqA[i].c; });
  sync(); await sleep(700);
  log('Kulmapotku: pelaajat sijoitettu maalialueelle.', 'hi');
  // 3) kulmapotkun vastaanottaja
  const rc = await decide(p, {
    msg: `${nameHTML(p)}: Kenelle ${esc(taker.name)} syöttää kulmapotkun?`, targets: attackers, cardPred: c => c.type === 'pass',
    buttons: [{ label: 'Potkaise kulma', value: 'ok', needsTarget: true, primary: true }],
    info: sel => sel.target ? `Syöttö ${taker.pass}${sel.card ? ' + ' + sel.card.v : ''} − ${distance(taker, sel.target)} ruutua` : '',
    prob: (c, sel) => sel.target ? clamp(taker.pass - distance(taker, sel.target) + c.v, 0, 10) / 10 : null,
    ai: () => ({ btn: 'ok', target: [...attackers].sort((a, b) => (b.shot - distance(taker, b) * 0.6) - (a.shot - distance(taker, a) * 0.6))[0] }),
  });
  const rec = rc.target; let bonus = 0;
  if (rc.card) { await useCard(p, rc.card); bonus = rc.card.v; }
  cornerMark(null);
  const dist = distance(taker, rec), need = taker.pass + bonus - dist;
  log(`Kulma: ${esc(taker.name)} → ${esc(rec.name)} (${dist} ruutua): syöttötaito ${taker.pass}${bonus ? ' + ' + bonus : ''} − ${dist} = ${need}`, 'hi');
  showDuel(taker, rec, `Syöttötaito <mark>${taker.pass}</mark>`, `${dist} ${dist === 1 ? 'ruutu' : 'ruutua'}`, { arrow: true, small: true });
  if (bonus) duelCard(taker, rc.card);
  const v = await roll(p, 10, 'Kulmapotku', { good: x => x <= need, limit: { n: need, dir: '≤' }, hint: `Kulma onnistuu, kun ${fmtNeed(need, '≤')}.` });
  hideDuel();
  const dpcs = defsAt(q, rec.r, rec.c).sort((a, b) => b.ds - a.ds), dpc = dpcs[0] || null;
  if (v <= need && need > 0) {
    if (dpc) { const keep = await tackle(p, rec, dpc); if (!keep) { restoreOthers(ctx); await turnover(ctx, dpc); return 'end'; } }
    S.lastPass = { from: taker, to: rec }; ctx.ball = rec; return 'continue';
  }
  log('Kulmapotku epäonnistuu.'); restoreOthers(ctx);
  if (dpc) { log(`${esc(dpc.name)} puhdistaa pallon.`, 'hi'); await turnover(ctx, dpc); }
  else { const gk = T(q).gk; S.endNote = `Kulmapotku epäonnistui, ${esc(gk.name)} sai pallon.`; }
  return 'end';
}
// vastahyökkäys (8.6)
// onnistunut varautuminen: kaksi hyökkäyksessä ollutta pelaajaa (ensisijaisesti puolustajat) palaa puolustamaan satunnaisiin ruutuihin vastahyökkäyksen reitille
async function returnDefenders(ctx, striker) {
  const { p, q } = ctx, dir = q === 0 ? -1 : 1, goalRow = ATT_ROWS[q][2], rows = [];
  for (let r = striker.r + dir; ; r += dir) { rows.push(r); if (r === goalRow || rows.length > 8) break; }
  const cands = ctx.parts.filter(x => x.pos !== 'GK').sort((a, b) => (b.pos === 'DEF') - (a.pos === 'DEF') || b.ds - a.ds).slice(0, 2);
  const taken = new Set(T(p).pieces.filter(x => x.pos !== 'GK' && !x.inAtt && x.r != null).map(x => x.r + ',' + x.c));
  for (const x of cands) {
    let sq, tries = 0;
    do { sq = { r: rows[Math.floor(Math.random() * rows.length)], c: Math.floor(Math.random() * 6) }; tries++; } while (taken.has(sq.r + ',' + sq.c) && tries < 80);
    taken.add(sq.r + ',' + sq.c); x.r = sq.r; x.c = sq.c; x.inAtt = false; x.line = -1;
  }
  sync(); await sleep(900); return cands;
}
async function counterAttack(ctx, holder) {
  const { p, q } = ctx, tm = T(q), co = tm.coach;
  const fwds = tm.pieces.filter(x => x.pos === 'FWD');
  log(`${esc(tm.name)} voittaa pallon – vastahyökkäysmahdollisuus!`, 'hi');
  let striker = holder.pos === 'FWD' ? holder : null, counterStarted = false;
  if (!striker) {
    const d = await decide(q, {
      msg: `${nameHTML(q)}: pallo voitettu (${esc(holder.name)}). Aloitetaanko vastahyökkäys? Syötä pallo <b>kärkipelaajalle</b>.${hasCard(q, 'counter') ? ' Sinulla on <b>Counter Attack</b> -kortti: valitse se, niin vastahyökkäys alkaa heti ilman syötön selvittämistä.' : ''}`,
      targets: fwds, cardPred: c => c.type === 'pass' || c.type === 'counter',
      buttons: [{ label: 'Syötä kärkipelaajalle', value: 'go', needsTarget: true, primary: true }, { label: 'Ei vastahyökkäystä', value: 'no' }],
      info: sel => sel.target ? `Laskenta: ${passCalc(holder.pass, distance(holder, sel.target), sel.card && sel.card.type === 'pass' ? sel.card.v : 0).txt} → onnistuu, kun heität ${holder.pass - distance(holder, sel.target) + (sel.card && sel.card.type === 'pass' ? sel.card.v : 0)} tai alle.${sel.card && sel.card.type === 'counter' ? ' Counter Attack -kortti: vastahyökkäys alkaa heti ilman syöttöheittoa ja tarkistusta.' : ''}` : '',
      prob: (c, sel) => c.type === 'counter' ? 1 : sel.target ? clamp(holder.pass - distance(holder, sel.target) + (c.type === 'pass' ? c.v : 0), 0, 10) / 10 : null,
      suggest: sel => sel.target ? recommend(q, ['pass'], c => clamp(holder.pass - distance(holder, sel.target) + (c ? c.v : 0), 0, 10) / 10, sel) : null,
      ai: () => { const t = [...fwds].sort((a, b) => (holder.pass - distance(holder, b)) - (holder.pass - distance(holder, a)))[0]; return { btn: 'go', target: t, card: hasCard(q, 'counter') || aiCard(q, ['pass'], c => clamp(holder.pass - distance(holder, t) + (c ? c.v : 0), 0, 10) / 10) }; },
    });
    if (d.btn !== 'go') return;
    if (d.card && d.card.type === 'counter') {
      // Counter Attack -kortti: vastahyökkäys alkaa ilman syötön selvittämistä ja ilman tarkistusta
      await useCard(q, d.card); striker = d.target; counterStarted = true;
      log(`${esc(striker.name)} saa pallon Counter Attack -kortilla – vastahyökkäys alkaa heti.`, 'hi');
    } else {
    let b = 0; if (d.card && d.card.type === 'pass') { await useCard(q, d.card); b = d.card.v; }
    const need = holder.pass - distance(holder, d.target) + b;
    log(`Syöttö kärkipelaajalle ${esc(d.target.name)}: D10 ≤ ${need}`);
    const v = await roll(q, 10, 'Syöttö kärkipelaajalle', { good: x => x <= need, limit: { n: need, dir: '≤' }, hint: `Syöttö onnistuu, kun ${fmtNeed(need, '≤')}.` });
    if (v > need || need <= 0) { log('Syöttö epäonnistuu – ei vastahyökkäystä.'); return; }
    striker = d.target;
    }
  }
  // vastahyökkäyksen tarkistus
  blinkVH(q, !counterStarted);
  const chk = counterStarted ? { card: null, skip: true } : await decide(q, {
    msg: `${nameHTML(q)}: vastahyökkäys! Heitä <mark class="need">${co.counter} tai alle</mark> (myös täsmälleen ${co.counter} käy; valmentajan VH-arvo ${co.counter}) tai pelaa <b>Counter Attack</b> -kortti.`,
    cardPred: c => c.type === 'counter', buttons: [{ label: 'Tarkista', value: 'go', primary: true }],
    info: sel => sel.card ? 'Counter Attack -kortti: vastahyökkäys alkaa ilman heittoa.' : `Ilman korttia onnistumisen todennäköisyys on ${co.counter * 10} %.`,
    suggest: sel => sel.card || !hasCard(q, 'counter') || co.counter >= 10 ? null : { card: hasCard(q, 'counter'), text: `Suositus: käytä <b>Counter Attack</b> -kortti, niin vastahyökkäys alkaa varmasti (${co.counter * 10} % → <mark>100 %</mark>).` },
    prob: () => 1,
    ai: () => ({ btn: 'go', card: hasCard(q, 'counter') }),
  });
  if (chk.skip) { /* kortti jo käytetty */ } else if (chk.card) { await useCard(q, chk.card); } else {
    const v = await roll(q, 10, `Vastahyökkäys: heitä ${co.counter} tai alle`, { good: x => x <= co.counter, limit: { n: co.counter, dir: '≤' }, hint: `Vastahyökkäys käynnistyy, kun ${fmtNeed(co.counter, '≤')}.` });
    if (v > co.counter) { blinkVH(q, false); log('Vastahyökkäys ei käynnisty.'); return; }
  }
  blinkVH(q, false);
  log(`${esc(striker.name)} lähtee vastahyökkäykseen!`, 'hi');
  S.lastPass = holder !== striker ? { from: holder, to: striker } : null;
  // puolustajan vastatarkistus
  let defBonus = 0;
  blinkVH(p, true);
  const pc = await decide(p, {
    msg: `${nameHTML(p)}: vastahyökkäykseen varautuminen – heitä <mark class="need">${T(p).coach.counter} tai alle</mark> (myös täsmälleen ${T(p).coach.counter} käy; valmentajan VH-arvo ${T(p).coach.counter}) tai pelaa Counter Attack -kortti saadaksesi kaksi puolustajaa takaisin puolustamaan satunnaisiin paikkoihin.`,
    cardPred: c => c.type === 'counter', buttons: [{ label: 'Tarkista', value: 'go', primary: true }],
    info: sel => sel.card ? 'Counter Attack -kortti: kaksi pelaajaa ehtii takaisin puolustamaan varmasti.' : `Ilman korttia onnistumisen todennäköisyys on ${T(p).coach.counter * 10} %.`,
    suggest: sel => sel.card || !hasCard(p, 'counter') || T(p).coach.counter >= 10 ? null : { card: hasCard(p, 'counter'), text: `Suositus: käytä <b>Counter Attack</b> -kortti, niin kaksi pelaajaa ehtii takaisin puolustamaan varmasti (${T(p).coach.counter * 10} % → <mark>100 %</mark>).` },
    prob: () => 1,
    ai: () => ({ btn: 'go', card: hasCard(p, 'counter') }),
  });
  if (pc.card) { await useCard(p, pc.card); defBonus = 2; } else {
    const v = await roll(p, 10, `Vastahyökkäykseen varautuminen: heitä ${T(p).coach.counter} tai alle`, { good: x => x <= T(p).coach.counter, limit: { n: T(p).coach.counter, dir: '≤' } });
    if (v <= T(p).coach.counter) defBonus = 2;
  }
  blinkVH(p, false);
  S.counterRan = true;
  if (defBonus) {
    const back = await returnDefenders(ctx, striker);
    log(`${esc(T(p).name)} ehtii takaisin: ${back.map(x => esc(x.name)).join(' ja ')} palaavat puolustamaan.`, 'hi');
  }
  defBonus = 0;
  // juoksu
  S.ball = striker; const dir = q === 0 ? -1 : 1, goalRow = ATT_ROWS[q][2];
  while (striker.r !== goalRow) {
    striker.r += dir;
    const col = await roll(q, 6, `${striker.name}: sarake (rivi ${striker.r})`, { minor: true });
    striker.c = col - 1; sync(); await sleep(350);
    const dpc = defAt(p, striker.r, striker.c);
    if (dpc) { const keep = await tackle(q, striker, dpc, defBonus); if (!keep) { S.ball = dpc; sync(); S.endNote = `${esc(dpc.name)} (${esc(T(p).name)}) pysäytti vastahyökkäyksen ja voitti pallon.`; log('Vastahyökkäys pysäytetty.', 'hi'); return; } }
  }
  if (striker.c === 0) striker.c = 1; if (striker.c === 5) striker.c = 4; sync(); await sleep(300);
  await shoot(q, striker);
}

// ------------------------------------------------------------------ hyökkäys
function passInfo() { return ''; }
function aiAttack(ctx, canShoot, tgts) {
  const { p, q } = ctx, h = ctx.ball;
  if (canShoot) return { btn: 'shoot' };
  const mvs = moveOptions(ctx).filter(o => !o.disabled);
  // etäisyys maalinteko-alueelle (0 = alueella)
  const zd = (r, c) => (p === 0 ? Math.max(0, r - 2) : Math.max(0, 7 - r)) + (c < 1 ? 1 - c : c > 4 ? c - 4 : 0);
  const fwd = o => p === 0 ? o.nr < h.r : o.nr > h.r;
  // maalinteko-alueella oleva pelaaja ei auta, jos hänelle ei voi syöttää (esim. paitsio) – silloin pallo kuljetetaan alueelle itse
  const reachable = (tgts || ctx.parts.filter(x => x !== h)).some(x => isShotSq(p, x.r, x.c));
  // Move-kortti: siirrä pallota vailla oleva pelaaja alueelle, jos kukaan ei ole siellä
  if (!reachable && hasCard(p, 'move')) {
    for (const x of ctx.parts.filter(y => y !== h && !isShotSq(p, y.r, y.c))) {
      const spot = neighborCells(p, x).find(o => !o.disabled && !o.opp && isShotSq(p, o.nr, o.nc));
      if (spot) return { btn: 'movecard', target: x, cell: { r: spot.nr, c: spot.nc } };
    }
  }
  if (!reachable) {
    // kenelläkään ei ole paikkaa maalinteko-alueella: AI etenee aina alueelle mieluummin kuin syöttää alueen ulkopuolelle
    const cur = zd(h.r, h.c), cand = mvs.filter(o => zd(o.nr, o.nc) < cur).sort((a, b) => zd(a.nr, a.nc) - zd(b.nr, b.nc) || (fwd(a) ? -1 : 1) - (fwd(b) ? -1 : 1) || (a.opp ? 1 : 0) - (b.opp ? 1 : 0));
    if (cand.length) return { btn: 'mv', cell: { r: cand[0].nr, c: cand[0].nc } };
  }
  const adv = mvs.find(o => !o.opp && isShotSq(p, o.nr, o.nc));
  if (adv && Math.random() < 0.6) return { btn: 'mv', cell: { r: adv.nr, c: adv.nc } };
  let best = null, bv = -1;
  for (const t of (tgts || ctx.parts.filter(x => x !== h))) {
    const need = h.pass - distance(h, t), ps = clamp(need, 0, 10) / 10, dp = defAt(q, t.r, t.c);
    const pt = dp ? pGE(t.as, dp.ds) : 1;
    const val = isShotSq(p, t.r, t.c) ? 3 : (t.line >= 2 ? 1.3 : t.line === 1 ? 0.9 : 0.35) / (1 + zd(t.r, t.c) * 0.5);
    const v = ps * (0.35 + 0.65 * pt) * val + Math.random() * 0.05;
    if (v > bv) { bv = v; best = t; }
  }
  if (!best) return { btn: 'stop' };
  return { btn: 'pass', target: best, card: aiCard(p, ['pass'], c => clamp(h.pass - distance(h, best) + (c ? c.v : 0), 0, 10) / 10) };
}
// paitsio: vastaanottaja on puolustuksen viimeisen kenttäpelaajan takana (lähempänä maalia) ja pallon edessä
function isOffside(ctx, t) {
  const { p, q } = ctx, h = ctx.ball, defs = T(q).pieces.filter(x => x.pos !== 'GK' && x.r != null);
  if (!defs.length || t === h) return false;
  if (h.line >= 2 || (p === 0 ? h.r <= ATT_ROWS[0][2] : h.r >= ATT_ROWS[1][2])) return false; // pallo hyökkäyslinjalla: ei paitsiota
  if (p === 0) return t.r < Math.min(...defs.map(x => x.r)) && t.r < h.r;
  return t.r > Math.max(...defs.map(x => x.r)) && t.r > h.r;
}
// pallonhaltija etenee viereiseen ruutuun (tyhjä tai vastustajan pelaaja → pallonriisto)
function squareOccupants(r, c, except) { return S.teams.flatMap(t => t.pieces).filter(x => x.pos !== 'GK' && x.r === r && x.c === c && x !== except); }
// viereiset ruudut (myös vinot): ei ruutua, jossa on oma pelaaja tai kaksi pelaajaa
function neighborCells(p, pc) {
  const out = [];
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    if (!dr && !dc) continue;
    const nr = pc.r + dr, nc = pc.c + dc; if (nr < 1 || nr > 8 || nc < 0 || nc > 5) continue;
    const occ = squareOccupants(nr, nc, pc), mate = occ.some(x => x.team === p), opp = occ.find(x => x.team !== p) || null;
    out.push({ nr, nc, dr, dc, opp, disabled: mate || occ.length >= 2 });
  }
  return out;
}
function moveOptions(ctx) {
  const h = ctx.ball;
  return neighborCells(ctx.p, h).map(o => ({ ...o, disabled: o.disabled || ctx.movedWith === h }));
}
async function moveBall(ctx, o) {
  const h = ctx.ball; ctx.moves++; ctx.movedWith = h;
  log(`${esc(h.name)} etenee ruutuun${o.opp ? ', jossa on vastustaja ' + esc(o.opp.name) : ''}.`, 'hi');
  h.r = o.nr; h.c = o.nc; sync(); await sleep(500);
  if (o.opp) { const keep = await tackle(ctx.p, h, o.opp); if (!keep) { await turnover(ctx, o.opp); return 'lost'; } }
  return 'ok';
}
// Move-kortti: siirtää pallottoman pelaajan yhden ruudun mihin tahansa viereiseen ruutuun
async function playMoveCard(ctx, preTarget, preCell) {
  const { p } = ctx, card = hasCard(p, 'move'); if (!card) return;
  let pc = preTarget, cell = preCell;
  const free = ctx.parts.filter(x => x !== ctx.ball && neighborCells(p, x).some(o => !o.disabled));
  if (pc && !free.includes(pc)) pc = null;
  if (!pc) {
    cell = null;
    const d1 = await decide(p, { msg: `${nameHTML(p)}: Move – valitse pelaaja, jonka siirrät yhden ruudun.`, targets: free, buttons: [{ label: 'Valitse pelaaja', value: 'ok', needsTarget: true, primary: true }, { label: 'Peruuta', value: 'cancel' }], info: () => '' });
    if (d1.btn !== 'ok' || !d1.target) { S.selected = null; sync(); return; } pc = d1.target;
  }
  if (!cell || !neighborCells(p, pc).some(o => !o.disabled && o.nr === cell.r && o.nc === cell.c)) {
    cell = null;
    S.selected = pc; sync();
    const cells = neighborCells(p, pc);
    const d2 = await decide(p, { msg: `${nameHTML(p)}: Move – valitse korostetuista ruuduista, johon ${esc(pc.name)} siirtyy.`, cells, buttons: [{ label: 'Siirrä', value: 'ok', needsCell: true, primary: true }, { label: 'Peruuta', value: 'cancel' }], info: () => '' });
    if (d2.btn !== 'ok' || !d2.cell) { S.selected = null; sync(); return; } cell = d2.cell;
  }
  S.selected = null;
  await useCard(p, card);
  log(`${esc(pc.name)} siirtyy Move-kortilla ruutuun.`, 'hi');
  pc.r = cell.r; pc.c = cell.c; sync(); await sleep(700);
}
async function attackLoop(ctx) {
  const { p, q } = ctx;
  for (let guard = 0; guard < 40; guard++) {
    const h = ctx.ball; S.ball = h; sync();
    const canShoot = isShotSq(p, h.r, h.c), offs = ctx.parts.filter(x => x !== h && isOffside(ctx, x)), targets = ctx.parts.filter(x => x !== h && !offs.includes(x)), mv = moveOptions(ctx);
    S.offsideSet = new Set(offs); sync();
    const d = await decide(p, {
      msg: `${nameHTML(p)}: pallo pelaajalla <b>${esc(h.name)}</b>. ${ctx.movedWith === h ? 'Olet jo edennyt – syötä tai laukaise.' : canShoot ? 'Olet maalinteko­ruudussa – laukaise tai syötä.' : 'Valitse syöttökohde kentältä (klikkaa pelaajaa) ja halutessasi <b>Syöttö +n</b> -kortti, tai etene itse viereiseen ruutuun (myös vinoon, vain kerran – sen jälkeen on syötettävä tai laukaistava).'}`,
      targets, cells: mv, cardOn: h, cardPred: c => c.type === 'pass',
      buttons: [{ label: 'Syötä', value: 'pass', needsTarget: true, primary: !canShoot }, ...(canShoot ? [{ label: 'Laukaise!', value: 'shoot', primary: true }] : []), { label: 'Etene valittuun ruutuun', value: 'mv', needsCell: true, disabled: !mv.some(o => !o.disabled) }, ...(hasCard(p, 'move') ? [{ label: 'Pelaa Move-kortti', value: 'movecard' }] : []), { label: 'Päätä hyökkäys', value: 'stop' }],
      info: () => '', ai: () => aiAttack(ctx, canShoot, targets),
      prob: (c, sel) => sel.target ? clamp(h.pass - distance(h, sel.target) + c.v, 0, 10) / 10 : null,
      suggest: sel => sel.target ? recommend(p, ['pass'], c => clamp(h.pass - distance(h, sel.target) + (c ? c.v : 0), 0, 10) / 10, sel) : null,
      preview: sel => sel.target ? showDuel(h, sel.target, `Syöttö <mark>${h.pass}</mark>`, `${distance(h, sel.target)} ${distance(h, sel.target) === 1 ? 'ruutu' : 'ruutua'}`, { arrow: true, small: true }) : hideDuel(),
    });
    if (d.btn === 'stop') { log('Hyökkäys päätetään.'); S.endNote = 'Hyökkäys päätettiin.'; return; }
    if (d.btn === 'mv') {
      const o = mv.find(x => d.cell && x.nr === d.cell.r && x.nc === d.cell.c && !x.disabled);
      if (o && (await moveBall(ctx, o)) !== 'ok') return; continue;
    }
    if (d.btn === 'movecard') { await playMoveCard(ctx, d.target, d.cell); continue; }
    if (d.btn === 'shoot') {
      if ((await shoot(p, h)) === 'goal') return;
      if ((await afterSave(ctx)) === 'end') return; continue;
    }
    if ((await passBall(ctx, h, d.target, d.card)) !== 'ok') return;
  }
}
async function runAttack(p, lu) {
  const ctx = { p, q: 1 - p, parts: [], ball: null, moves: 0 }; S.endNote = ''; S.lastPass = null;
  S.phase = 'attack'; updD6();
  log(`${esc(T(p).name)} hyökkää: ${lu.lines.map(l => l.length).join('/')} pelaajaa`, 'hi');
  for (let l = 0; l < 4; l++) for (const pc of lu.lines[l] || []) {
    const row = ATT_ROWS[p][l];
    const v = await roll(p, 6, `${pc.name}: sarake (${LINE_NAMES[l]})`, { minor: true });
    let c = v - 1; while (ctx.parts.some(x => x.r === row && x.c === c)) c = (c + 1) % 6;
    pc.r = row; pc.c = c; pc.line = l; pc.inAtt = true; ctx.parts.push(pc); sync(); renderPanels(); await sleep(250);
  }
  ctx.ball = lu.starter; S.ball = lu.starter; sync(); await sleep(400);
  const st = lu.starter, blocker = defAt(ctx.q, st.r, st.c);
  let lost = false;
  if (blocker) {
    // aloituksen antajan ruudussa on vastustaja: hän voi yrittää riistää pallon
    const dd = await decide(ctx.q, {
      msg: `${nameHTML(ctx.q)}: vastustaja <b>${esc(blocker.name)}</b> on samassa ruudussa kuin aloituksen antaja <b>${esc(st.name)}</b>. Yritätkö riistää pallon?`,
      buttons: [{ label: 'Yritä riistää', value: 'go', primary: true }, { label: 'Anna olla', value: 'no' }],
      info: () => `Hyökkäystaito ${st.as} vs puolustustaito ${blocker.ds}: riisto onnistuu noin <mark>${Math.round((1 - pGE(st.as, blocker.ds)) * 100)} %</mark>.`,
      ai: () => ({ btn: pGE(st.as, blocker.ds) < 0.75 ? 'go' : 'no' }),
    });
    if (dd.btn === 'go') {
      log(`Aloituksen antajan ruudussa vastustaja: ${esc(blocker.name)} yrittää riistoa.`, 'hi');
      if (!(await tackle(p, st, blocker))) { lost = true; await turnover(ctx, blocker); }
    }
  }
  if (!lost) await attackLoop(ctx);
  hideDuel(); highlight([]);
  const who = T(p).human ? p : T(ctx.q).human ? ctx.q : p;
  S.offsideSet = new Set(); sync();
  await decide(who, { msg: `<b>Hyökkäys päättyi.</b> ${S.endNote || ''}`, buttons: [{ label: 'Jatka', value: 'ok', primary: true }], ai: () => ({ btn: 'ok' }) });
  S.phase = ''; updD6(); hideDuel();
  S.ball = null; resetPositions(); renderAll(); await sleep(500);
}

// ------------------------------------------------------------------ hyökkäyksen kokoonpano
function aiLineup(p) {
  const tm = T(p), max = tm.coach.max, field = tm.pieces.filter(x => x.pos !== 'GK');
  const used = new Set(), take = (list, n, key) => { const r = list.filter(x => !used.has(x)).sort((a, b) => key(b) - key(a)).slice(0, n); r.forEach(x => used.add(x)); return r; };
  const g = take(field.filter(x => x.pos !== 'DEF'), max[2], x => x.shot + x.as * 0.5 + (x.pos === 'FWD' ? 2 : 0));
  // joka kymmenennellä kerralla (10 %) hyökkäyslinjalle arvotaan myös yksi puolustaja
  if (Math.random() < 0.1) {
    const defs = field.filter(x => x.pos === 'DEF' && !used.has(x));
    if (defs.length) { const d = defs[Math.floor(Math.random() * defs.length)]; if (g.length >= max[2]) { const out = g.pop(); used.delete(out); } g.push(d); used.add(d); }
  }
  const b = take(field.filter(x => x.pos === 'MID'), Math.min(max[1], 3), x => x.pass);
  const o = take(field.filter(x => x.pos === 'DEF'), Math.min(max[0], 2), x => x.pass);
  if (!b.length) b.push(...take(field, 1, x => x.pass)); if (!o.length) o.push(...take(field, 1, x => x.pass)); if (!g.length) g.push(...take(field, 1, x => x.shot));
  const m = g.length > 1 ? [g.shift()] : [];
  return { lines: [o, b, g, m], starter: [...o].sort((a, b) => b.pass - a.pass)[0] };
}
// hyökkäyskokoonpanon muisti selaimen localStorageen: montako mitäkin pelipaikkaa kullekin linjalle
const LU_KEY = 'fb442.lineup.';
function saveLineupPref(p, asg, starter) {
  try {
    const plan = [0, 1, 2, 3].map(l => { const c = { DEF: 0, MID: 0, FWD: 0 }; asg.forEach((ln, x) => { if (ln === l) c[x.pos]++; }); return c; });
    localStorage.setItem(LU_KEY + p, JSON.stringify({ plan, starter: starter ? starter.pos : 'DEF' }));
  } catch (e) { /* ei tallennusta */ }
}
function loadLineupPref(p, field, max) {
  try {
    const d = JSON.parse(localStorage.getItem(LU_KEY + p) || 'null'); if (!d) return null;
    const key = (l, x) => l === 0 || l === 1 ? x.pass : x.shot + x.as * 0.5, used = new Set(), asg = new Map(); let starter = null, green = 0;
    for (let l = 0; l < 4; l++) for (const pos of ['DEF', 'MID', 'FWD']) {
      let n = d.plan[l][pos] || 0;
      const pool = field.filter(x => x.pos === pos && !used.has(x)).sort((a, b) => key(l, b) - key(l, a));
      while (n-- > 0 && pool.length) {
        if (l === 0 && asg.size && [...asg.values()].filter(v => v === 0).length >= max[0]) break;
        if (l === 1 && [...asg.values()].filter(v => v === 1).length >= max[1]) break;
        if (l >= 2 && green >= max[2]) break;
        const x = pool.shift(); used.add(x); asg.set(x, l); if (l >= 2) green++;
      }
    }
    if (![0, 1].every(l => [...asg.values()].includes(l)) || ![...asg.values()].some(l => l >= 2)) return null;
    const o = [...asg].filter(([, l]) => l === 0).map(([x]) => x);
    starter = o.filter(x => x.pos === d.starter).sort((a, b) => b.pass - a.pass)[0] || o.sort((a, b) => b.pass - a.pass)[0] || null;
    return { asg, starter };
  } catch (e) { return null; }
}
function lineupModal(p) {
  return new Promise(res => {
    const tm = T(p), max = tm.coach.max, field = tm.pieces.filter(x => x.pos !== 'GK'), asg = new Map(); let starter = null;
    // edellinen valinta oletuksena
    const prev = S.lastLineup && S.lastLineup[p];
    if (prev) { prev.asg.forEach((l, uid) => { const x = field.find(f => f.uid === uid); if (x) asg.set(x, l); }); starter = field.find(f => f.uid === prev.starter) || null; }
    else { const sv = loadLineupPref(p, field, max); if (sv) { sv.asg.forEach((l, x) => asg.set(x, l)); starter = sv.starter; } }
    const m = openModal();
    const cnt = l => [...asg.values()].filter(x => x === l).length;
    const draw = () => {
      const os = field.filter(x => asg.get(x) === 0); if (!os.includes(starter)) starter = os[0] || null;
      const mx = l => max[Math.min(l, 2)], cG = () => cnt(2) + cnt(3), used = l => l >= 2 ? cG() : cnt(l);
      const lines = [0, 1, 2, 3].map(l => {
        const mem = field.filter(x => asg.get(x) === l);
        return `<div class="lu-line ${'obgm'[l]}"><b>${['Puolustus', 'Keskikenttä', 'Hyökkäys', 'Maalilinja'][l]}</b> (${l >= 2 ? '' : mem.length + '/' + mx(l)}${l === 2 ? cG() + '/' + mx(l) : ''}${l === 3 ? mem.length + ' lähinnä maalia' : ''})<div class="chips">${mem.map(x => `<button class="chip ${l === 0 && x === starter ? 'ball' : ''}" data-st="${field.indexOf(x)}" ${l === 0 ? '' : 'disabled'} title="${l === 0 ? 'Klikkaa: aloittaa pallolla' : ''}">${esc(x.name)}</button>`).join('')}</div></div>`;
      }).join('');
      const list = field.map((x, i) => `<div class="lu-p"><div class="thumb cardbox" style="background-image:url(${x.img});background-color:${x.cc}" ${tipAttrs(x.img, x.name, fmtEUR(x.price), x)}>${nbar(x, true)}</div><div><b>${esc(x.name)}</b><div class="st">Pot ${x.shot} · Syö ${x.pass} · HT ${x.as} · PT ${x.ds} · ${fmtM(x.price)}</div></div><div class="btns">${[0, 1, 2, 3].map(l => `<button class="lbtn ${'obgm'[l]} ${asg.get(x) === l ? 'on' : ''}" data-i="${i}" data-l="${l}" ${asg.get(x) !== l && used(l) >= mx(l) ? 'disabled' : ''} title="${LINE_NAMES[l]}">${'PKHM'[l]}</button>`).join('')}</div></div>`).join('');
      const ok = cnt(0) >= 1 && cnt(1) >= 1 && cG() >= 1;
      m.innerHTML = `<h2>${nameHTML(p)} – hyökkäyksen kokoonpano</h2>

        <div class="lu-lines">${lines}</div><div class="lu-list">${list}</div>
        <div class="row"><button class="bigbtn" id="luok" ${ok ? '' : 'disabled style="opacity:.4"'}>Aloita hyökkäys</button><button class="bigbtn alt" id="luauto">Ehdota</button><button class="bigbtn alt" id="lucancel">Peruuta</button></div>`;
      $$('.lbtn', m).forEach(b => b.onclick = () => { const x = field[+b.dataset.i], l = +b.dataset.l; if (asg.get(x) === l) asg.delete(x); else asg.set(x, l); draw(); });
      $$('.chip', m).forEach(b => b.onclick = () => { if (b.dataset.st != null && !b.disabled) { starter = field[+b.dataset.st]; draw(); } });
      $('#luok', m).onclick = () => { if (!ok) return; S.lastLineup = S.lastLineup || [null, null]; S.lastLineup[p] = { asg: new Map([...asg].map(([x, l]) => [x.uid, l])), starter: starter && starter.uid }; saveLineupPref(p, asg, starter); closeModal(); res({ lines: [0, 1, 2, 3].map(l => field.filter(x => asg.get(x) === l)), starter }); };
      $('#luauto', m).onclick = () => { const s = aiLineup(p); asg.clear(); s.lines.forEach((ls, l) => ls.forEach(x => asg.set(x, l))); starter = s.starter; draw(); };
      $('#lucancel', m).onclick = () => { closeModal(); res(null); };
    };
    draw();
  });
}
async function chooseLineup(p) { if (!T(p).human) { setMsg(`${nameHTML(p)} valitsee hyökkääjät…`); await sleep(600); return aiLineup(p); } return await lineupModal(p); }

// ------------------------------------------------------------------ vuorot ja puoliajat
async function takeTurn(p) {
  S.turn = p; renderAll();
  const total = T(p).coach.attacks, n = total - S.left[p] + 1;
  const d = await decide(p, {
    msg: `${nameHTML(p)}: hyökkäysvuoro ${n}/${total}. Hyökkäätkö vai jätätkö vuoron väliin?`,
    buttons: [{ label: 'Hyökkää', value: 'att', primary: true }, { label: 'En hyökkää (menetän vuoron)', value: 'skip' }],
    ai: () => ({ btn: 'att' }),
  });
  S.left[p]--; renderAll();
  if (d.btn === 'skip') { log(`${esc(T(p).name)} ei hyökkää tällä vuorolla.`); return; }
  const lu = await chooseLineup(p);
  if (!lu) { log('Hyökkäys peruttiin – vuoro käytetty.'); return; }
  await runAttack(p, lu);
}
async function playHalf(h) {
  S.half = h; dealTactics(); S.left = [T(0).coach.attacks, T(1).coach.attacks];
  let p = h === 1 ? S.starter : 1 - S.starter; S.turn = p; renderAll();
  log(`—— ${h}. puoliaika alkaa. Jaettiin taktiikkakortit: ${T(0).hand.length} / ${T(1).hand.length}`, 'hi');
  sfx.whistle(); await banner(`${h}. PUOLIAIKA`, `${esc(T(p).name)} aloittaa`, 1700);
  while (S.left[0] > 0 || S.left[1] > 0) { if (S.left[p] > 0) await takeTurn(p); p = 1 - p; }
  if (h === 1) for (const t of [0, 1]) { T(t).hand = []; }
  renderAll(); sfx.whistle(h === 2 ? 2 : 1);
  if (h === 1) await banner('TAUKO', `${S.score[0]} – ${S.score[1]}`, 1600);
}
// yksi rangaistuspotku: potkaisija vs maalivahti, maalintekokortit sallittu. Palauttaa true jos maali
async function penaltyKick(a, k) {
  const d = 1 - a, gk = T(d).gk; highlight([k, gk]); startVs();
  // rangaistuspotkun näyttämö: vain potkaisija, maalivahti ja pallo kentällä
  const dir = a === 0 ? 1 : -1, spotX = 50 + dir * 38, goalX = a === 0 ? 103.1 : -3.1, deep = a === 0 ? 1.2 : -1.2;
  for (const t of S.teams) for (const pc of t.pieces) { pc.pen = null; pc.r = null; pc.el && pc.el.classList.remove('diving'); }
  // pelaajat juoksevat kentälle: potkaisija keskipisteeltä, maalivahti sivusta maalille
  const place = (pc, p) => { pc.el.style.transition = 'none'; pc.pen = p; sync(); void pc.el.offsetWidth; pc.el.style.transition = ''; };
  S.ball = null; S.ballOverride = null; sync();
  place(k, { x: 50, y: 82 }); place(gk, { x: a === 0 ? 99 : 1, y: 8 }); await sleep(120);
  k.pen = { x: spotX - dir * 10, y: 50 }; gk.pen = { x: a === 0 ? 99 : 1, y: 50 }; sync(); await sleep(900);
  S.ballOverride = { x: spotX, y: 50, ox: 0, oy: 0, r: 1 }; sync(); await sleep(250);
  showDuel(k, gk, `Potkutaito <mark>${k.shot}</mark>`, `Torjuntataito <mark>${gk.save}</mark>`);
  const pGoal = (c, bD = 0) => pGE(k.shot + (c && c.type === 'shot' ? c.v : 0), gk.save + bD, true);
  const ca = await decide(a, {
    cardOn: k,
    msg: `${nameHTML(a)}: rangaistuspotku – <b>${esc(k.name)}</b> (potku ${k.shot}) vs ${esc(gk.name)}. Valitse halutessasi <b>Potku +n</b> -kortti.`,
    cardPred: c => c.type === 'shot', buttons: [{ label: 'Potkaise!', value: 'go', primary: true }],
    info: sel => `Maali ${Math.round(pGoal(sel.card) * 100)} %`, prob: c => pGoal(c), suggest: sel => recommend(a, ['shot'], c => pGoal(c), sel),
    ai: () => ({ btn: 'go', card: aiCard(a, ['shot'], c => pGoal(c)) }),
  });
  let bA = 0; if (ca.card) { await useCard(a, ca.card); bA = ca.card.v; duelCard(k, ca.card); }
  const pSave = c => 1 - pGE(k.shot + bA, gk.save + (c && c.type === 'save' ? c.v : 0), true);
  const cd = await decide(d, {
    cardOn: gk,
    msg: `${nameHTML(d)}: ${esc(gk.name)} torjuu rangaistuspotkua. Valitse halutessasi <b>Torjunta +n</b> -kortti.`,
    cardPred: c => c.type === 'save', buttons: [{ label: 'Torju!', value: 'go', primary: true }],
    info: sel => `Torjunta ${Math.round(pSave(sel.card) * 100)} %`, prob: c => pSave(c), suggest: sel => recommend(d, ['save'], pSave, sel),
    ai: () => ({ btn: 'go', card: aiCard(d, ['save'], pSave) }),
  });
  let bD = 0; if (cd.card) { await useCard(d, cd.card); bD = cd.card.v; duelCard(gk, cd.card); }
  const va = await roll(a, 10, `Rangaistuspotku: ${k.name}`, { vs: true, good: x => x >= 6, hint: `Potku ${k.shot + bA}+D10 vs torjunta ${gk.save + bD}+D10. Maalin todennäköisyys <mark>${Math.round(pGE(k.shot + bA, gk.save + bD, true) * 100)} %</mark>.` });
  const kick = k.shot + va + bA, needS = kick - gk.save - bD;
  const vd = await roll(d, 10, `Torjunta: ${gk.name}`, { vs: true, good: x => x >= needS, hint: `Potkaisija heitti <b>${va}</b> → potku <b>${kick}</b>. Torjut, jos torjunta ${gk.save + bD}+D10 ≥ ${kick}: ${fmtNeed(needS, '≥')}.` });
  const goal = kick > gk.save + vd + bD;
  log(`${goal ? 'Maali' : 'Torjuttu'}: ${esc(k.name)} ${k.shot}+${va}${bA ? '+' + bA : ''} vs ${esc(gk.name)} ${gk.save}+${vd}${bD ? '+' + bD : ''}`, goal ? 'goal' : 'hi');
  highlight([]); hideDuel();
  // animaatio: potkaisija juoksee pallolle, potkaisee, pallo lentää maalin kulmaan ja maalivahti sukeltaa
  const s = Math.random() < 0.5 ? -1 : 1, ty = 50 + s * (9 + Math.random() * 7);
  k.pen = { x: spotX - dir * 3, y: 50 }; sync(); await sleep(650);
  k.pen = { x: spotX - dir * 1, y: 50 }; sync(); await sleep(150);
  const gy = goal ? (Math.random() < 0.75 ? 50 - s * (6 + Math.random() * 6) : 50) : ty;
  S.ballOverride = { x: goalX, y: ty, ox: goal ? deep : 0, oy: 0, r: 1 };
  gk.el.style.setProperty('--dive', `${(gy >= 50 ? 1 : -1) * (gy === 50 ? 0 : 70) * dir * -1}deg`); gk.el.classList.add('diving'); gk.pen = { x: gk.pen.x, y: gy }; sync(); await sleep(1100);
  if (goal) sfx.goal();
  return goal;
}
// rangaistuspotkukilpailun tulostaulu kentän sivuilla: potkijat, onnistuneet/ohi menneet potkut ja maalitilanne
const penBoard = {
  init(ks) {
    this.hide(); const wrap = $('#pitchwrap');
    [0, 1].forEach(t => {
      const b = document.createElement('div'); b.className = 'penboard ' + (t === 0 ? 'l' : 'r'); b.id = 'penb' + t; b.style.setProperty('--c', `var(--t${t})`);
      b.innerHTML = `<div class="ph"><b>${esc(T(t).name)}</b><span class="pn" id="pens${t}">0</span></div><div class="prows">${ks[t].map(k => `<div class="prow" data-name="${esc(k.name)}"><span>${esc(k.name)}</span><i class="pdot"></i></div>`).join('')}</div>`;
      wrap.append(b);
    });
    const c = document.createElement('div'); c.id = 'penscore'; c.innerHTML = 'Rangaistuspotkukilpailu <b id="penscoreval">0 – 0</b>'; wrap.append(c);
  },
  add(t, name, goal, rd, sc) {
    const rows = $('#penb' + t + ' .prows'); let row = [...rows.children][rd];
    if (!row) { row = document.createElement('div'); row.className = 'prow'; row.innerHTML = `<span>${esc(name)}</span><i class="pdot"></i>`; rows.append(row); }
    row.querySelector('.pdot').className = 'pdot ' + (goal ? 'scored' : 'missed'); row.querySelector('span').textContent = name;
    $('#pens' + t).textContent = sc[t]; $('#penscoreval').textContent = `${sc[0]} – ${sc[1]}`;
  },
  hide() { $$('.penboard,#penscore').forEach(e => e.remove()); },
};
function penClear() { for (const t of S.teams) for (const pc of t.pieces) { pc.pen = null; pc.el && pc.el.classList.remove('diving'); } S.ballOverride = null; S.ball = null; sync(); }
async function shootout() {
  sfx.whistle();
  await banner('RANGAISTUSPOTKUT', '', 1500);
  // viisi parasta potkijaa: korkein potkutaito valitaan automaattisesti
  const ks = [0, 1].map(t => [...T(t).pieces.filter(x => x.pos !== 'GK')].sort((x, y) => y.shot - x.shot || Math.random() - 0.5).slice(0, 5));
  const sc = [0, 0], goals = [[], []], misses = [[], []]; S.ball = null;
  penBoard.init(ks);
  for (let rd = 0; rd < 30; rd++) {
    for (const t of [0, 1]) {
      S.turn = t; renderStatus();
      const k = ks[t][rd % 5], goal = await penaltyKick(t, k);
      if (goal) { sc[t]++; goals[t].push(k.name); } else misses[t].push(k.name);
      penBoard.add(t, k.name, goal, rd, sc);
      await banner(goal ? 'MAALI' : 'TORJUTTU', `${esc(k.name)} · ${sc[0]} – ${sc[1]}`, 900);
      if (rd < 5) { // ratkesiko jo ennen viidettä kierrosta?
        const left0 = 5 - rd - (t === 0 ? 1 : 0), left1 = 5 - rd - 1;
        if (sc[0] > sc[1] + left1 || sc[1] > sc[0] + left0) { await sleep(800); penBoard.hide(); penClear(); return { sc, goals, misses }; }
      }
    }
    if (rd >= 4 && sc[0] !== sc[1]) break;
  }
  await sleep(800); penBoard.hide(); penClear();
  return { sc, goals, misses };
}
// joukkueen vaakuna: kilpi joukkueen väreillä ja nimen alkukirjaimilla
function crestSVG(t, size) {
  const c = colorById(S.colors[t]), nm = T(t).name.trim(), words = nm.split(/\s+/).filter(Boolean);
  const ini = (words.length > 1 ? words.map(w => w[0]).join('').slice(0, 3) : nm.slice(0, 3)).toUpperCase();
  const main = c.hex, band = mixHex(c.hex, c.ink, .22), ink = c.ink, id = 'cr' + t + Math.floor(Math.random() * 1e6);
  const shield = 'M10 8 H90 V60 C90 90 70 108 50 116 C30 108 10 90 10 60 Z';
  return `<svg class="crest" width="${size}" height="${Math.round(size * 1.2)}" viewBox="0 0 100 120" role="img" aria-label="Joukkueen vaakuna"><defs><clipPath id="${id}"><path d="${shield}"/></clipPath></defs>
    <path d="${shield}" fill="${main}"/>
    <g clip-path="url(#${id})"><rect x="26" y="0" width="16" height="130" fill="${band}"/><rect x="58" y="0" width="16" height="130" fill="${band}"/><rect x="0" y="86" width="100" height="40" fill="${mixHex(main, '#000000', .25)}" opacity=".45"/></g>
    <path d="${shield}" fill="none" stroke="#fff" stroke-width="5"/><path d="${shield}" fill="none" stroke="#111" stroke-width="1.5" transform="translate(0 0)"/>
    <circle cx="50" cy="26" r="9" fill="#fff" stroke="#111" stroke-width="2"/><path d="M50 21 l4.5 3.3 -1.7 5.3 h-5.6 l-1.7 -5.3z" fill="#111"/>
    <text x="50" y="76" text-anchor="middle" font-family="Impact,'Arial Black',sans-serif" font-size="${ini.length > 2 ? 30 : 36}" fill="${ink}" stroke="${ink === '#ffffff' ? '#000' : '#fff'}" stroke-opacity=".35" stroke-width="1" letter-spacing="1">${esc(ini)}</text></svg>`;
}
// Pelaa kulmatilanne: pelaaja potkaisee kulman, hyökkäys jatkuu maalintekoon asti
async function cornerScenario() {
  await placementPhase(); dealTactics(); S.half = 1; S.left = [1, 0]; S.turn = 0; renderAll();
  const lu = aiLineup(0), parts = lu.lines.flat();
  const ctx = { p: 0, q: 1, parts, ball: null, moves: 0 }; S.endNote = '';
  parts.forEach((pc, i) => { pc.inAtt = true; pc.line = lu.lines.findIndex(l => l.includes(pc)); });
  S.phase = 'attack'; updD6();
  await banner('KULMATILANNE', `${esc(T(0).name)} hyökkää`, 1400);
  const r = await cornerKick(ctx);
  if (r === 'continue') await attackLoop(ctx);
  hideDuel(); highlight([]); S.offsideSet = new Set(); sync();
  await decide(0, { msg: `<b>Kulmatilanne päättyi.</b> ${S.endNote || ''}`, buttons: [{ label: 'Jatka', value: 'ok', primary: true }], ai: () => ({ btn: 'ok' }) });
  S.phase = ''; updD6(); resetPositions(); cornerMark(null);
  const m = openModal(`<h1>Kulmatilanne päättyi</h1><h2>${esc(T(0).name)} ${S.score[0]} – ${S.score[1]} ${esc(T(1).name)}</h2><p>${S.endNote || ''}</p><div class="row"><button class="bigbtn" id="again">Takaisin alkuun</button></div>`);
  await new Promise(r => $('#again', m).onclick = r); closeModal();
}
async function finish(preset, only) {
  let pen = preset || null;
  if (!preset && S.score[0] === S.score[1]) {
    const d = await decide(0, {
      msg: `Peli päättyi tasan ${S.score[0]}–${S.score[1]}. Haluatko rangaistuspotkukilpailun?`,
      buttons: [{ label: 'Kyllä', value: 'yes', primary: true }, { label: 'Ei', value: 'no' }], ai: () => ({ btn: 'yes' }),
    });
    if (d.btn === 'yes') pen = await shootout();
  }
  const sc = pen && pen.sc;
  const w = S.score[0] > S.score[1] ? 0 : S.score[1] > S.score[0] ? 1 : sc ? (sc[0] > sc[1] ? 0 : 1) : -1;
  const crest = w >= 0 ? crestSVG(w, 150) : crestSVG(0, 100) + crestSVG(1, 100);
  const list = a => a.length ? a.map(esc).join(', ') : '–';
  const penHtml = pen ? `<div class="penres"><h3>Rangaistuspotkukilpailu ${sc[0]}–${sc[1]}</h3>${[0, 1].map(t => `<p><b>${esc(T(t).name)}</b><br>Maalintekijät: ${list(pen.goals[t])}<br>Missanneet: ${list(pen.misses[t])}</p>`).join('')}</div>` : '';
  const goalHtml = !only && S.goals.length ? `<div class="goalres"><h3>Maalit</h3>${[0, 1].map(t => { const gs = S.goals.filter(x => x.team === t); return `<p><b>${esc(T(t).name)}</b><br>${gs.length ? gs.map(x => `⚽ ${esc(x.scorer.name)}${x.assist ? ` <span class="ast">(syöttö ${esc(x.assist.name)})</span>` : ''}`).join('<br>') : '–'}</p>`; }).join('')}</div>` : '';
  const m = openModal(`<div class="crestwrap">${crest}</div><h1>${w < 0 ? 'Tasapeli!' : esc(T(w).name) + ' voittaa!'}</h1>
    ${only ? '' : `<h2>${esc(T(0).name)} ${S.score[0]} – ${S.score[1]} ${esc(T(1).name)}</h2>`}${goalHtml}${penHtml}
    <p>Kiitos pelistä!</p><div class="row"><button class="bigbtn" id="again">Pelaa uudelleen</button></div>`);
  await new Promise(r => $('#again', m).onclick = r); closeModal();
}

// ------------------------------------------------------------------ aloitus: valikko, arvonta, sijoittelu
const PL_CLUBS = ['Arsenal', 'Aston Villa', 'Bournemouth', 'Brentford', 'Brighton', 'Burnley', 'Chelsea', 'Crystal Palace', 'Everton', 'Fulham', 'Leeds United', 'Liverpool', 'Manchester City', 'Manchester United', 'Newcastle United', 'Nottingham Forest', 'Sunderland', 'Tottenham Hotspur', 'West Ham United', 'Wolverhampton'];
function menu() {
  return new Promise(res => {
    const sw = (name, sel) => PL_COLORS.map(c => `<label class="sw" title="${c.n}"><input type="radio" name="${name}" value="${c.id}" ${c.id === sel ? 'checked' : ''}><span style="background:${c.hex};color:${c.ink}"></span></label>`).join('');
    const lgOpts = '<option value="">Oma nimi</option>' + LEAGUES.map(l => `<option value="${l.id}">${l.n}</option>`).join('');
    const clOpts = id => { const l = LEAGUES.find(x => x.id === id); return l ? l.clubs.map(c => `<option value="${c[0]}">${c[0]}</option>`).join('') : '<option value="">–</option>'; };
    const auto = randomClub();
    const m = openModal(`<div class="startview">
      <img class="logo" src="assets/logo.png" alt="4-4-2">
      <p class="intro">Valmentajasi, 11 pelaajaa ja yksi ottelu. Rakenna hyökkäys, syötä läpi puolustuksen ja yritä iskeä pallo verkkoon. Jokaisen syötön, riiston ja laukauksen ratkaisee nopanheitto, mutta taktiikkakortit voivat kääntää sen sinun hyväksesi. Pelaa kaksi puoliaikaa, tee enemmän maaleja kuin vastustaja ja nouse voittajaksi!</p>
      <div class="opts modes"><label><input type="radio" name="mode" value="ai" checked> Yksin tekoälyä vastaan</label><label><input type="radio" name="mode" value="pvp"> Kaksi pelaajaa</label></div>
      <div class="teamrow">
        <div class="col"><label>Joukkueesi</label>
          <div class="pick"><select id="lg0">${lgOpts}</select><select id="cl0" disabled>${clOpts('')}</select></div>
          <input type="text" id="n0" value="Oma joukkue" maxlength="24"><div class="swatches" id="sw0">${sw('c0', 'royal')}</div></div>
        <div class="col"><label id="l1">Vastustaja</label>
          <div class="pick"><select id="lg1">${lgOpts}</select><select id="cl1">${clOpts(auto.leagueId)}</select></div>
          <input type="text" id="n1" value="${auto.name}" maxlength="24"><div class="swatches" id="sw1">${sw('c1', auto.col)}</div></div></div>
      <div class="opts"><label><input type="checkbox" id="same"> Saman tasoiset valmentajat</label><label><input type="checkbox" id="hide"> Piilota tietokoneen taktiikkakortit</label></div>
      <div class="scenbtns"><button class="scenbtn" id="penbtn">Pelaa rangaistuspotkukilpailu</button><button class="scenbtn" id="cornerbtn">Pelaa kulmatilanne</button></div>
      <div class="smalllinks"><button class="linkbtn" id="mrules">Säännöt</button><button class="linkbtn" id="mcards">Kortit</button></div>
      <div class="startbar"><button class="bigbtn" id="startbtn">Aloita</button></div></div>`);
    $('#overlay').classList.add('start'); m.classList.add('start');
    $('#lg1', m).value = auto.leagueId; $('#cl1', m).value = auto.name;
    const mode = () => $('input[name=mode]:checked', m).value;
    const pick = n => $(`input[name=${n}]:checked`, m).value;
    const setSw = (n, id) => { const e = $(`input[name=${n}][value=${id}]`, m); if (e) e.checked = true; };
    // sarja- ja seuravalinta kummallekin joukkueelle
    [0, 1].forEach(k => {
      const lg = $('#lg' + k, m), cl = $('#cl' + k, m), nm = $('#n' + k, m);
      const applyClub = () => { const c = ALL_CLUBS[cl.value]; if (c) { nm.value = c.name; setSw('c' + k, c.col); } };
      lg.onchange = () => { if (!lg.value) { cl.innerHTML = clOpts(''); cl.disabled = true; return; } cl.innerHTML = clOpts(lg.value); cl.disabled = false; applyClub(); };
      cl.onchange = applyClub;
      nm.oninput = () => { const c = findClub(nm.value); if (c) { lg.value = c.leagueId; cl.innerHTML = clOpts(c.leagueId); cl.disabled = false; cl.value = c.name; setSw('c' + k, c.col); } else { lg.value = ''; cl.innerHTML = clOpts(''); cl.disabled = true; } };
    });
    $$('input[name=mode]', m).forEach(r => r.onchange = () => {
      const f = $('#n1', m);
      if (mode() === 'pvp') { if (findClub(f.value)) { f.value = 'Pelaaja 2'; f.oninput(); } $('#l1', m).textContent = 'Pelaaja 2'; setSw('c1', pick('c0') === 'red' ? 'royal' : 'red'); }
      else { $('#l1', m).textContent = 'Vastustaja'; if (!f.value.trim() || f.value === 'Pelaaja 2') { const c = randomClub(); $('#lg1', m).value = c.leagueId; $('#cl1', m).innerHTML = clOpts(c.leagueId); $('#cl1', m).disabled = false; $('#cl1', m).value = c.name; f.value = c.name; setSw('c1', c.col); } }
    });
    const go = scenario => {
      const md = mode(), f = $('#n1', m);
      if (md === 'ai' && !f.value.trim()) f.value = auto.name;
      let c0 = pick('c0'), c1 = pick('c1');
      if (c0 === c1) c1 = PL_COLORS.map(c => c.id).filter(id => id !== c0)[Math.floor(Math.random() * 9)];
      const names = [$('#n0', m).value.trim() || 'Oma joukkue', f.value.trim() || (md === 'ai' ? auto.name : 'Pelaaja 2')];
      const cfg = { mode: md, names, colors: [c0, c1], sameCoach: $('#same', m).checked, scenario };
      S.hideAI = $('#hide', m).checked && md === 'ai'; $('#overlay').classList.remove('start'); closeModal(); res(cfg);
    };
    $('#startbtn', m).onclick = () => go(null);
    $('#penbtn', m).onclick = () => go('pen');
    $('#cornerbtn', m).onclick = () => go('corner');
    $('#mcards', m).onclick = () => { $('#overlay').classList.remove('start'); closeModal(); showGallery(); $('#gc').onclick = () => { closeModal(); menuBack(res); }; };
    $('#mrules', m).onclick = () => { closeModal(); showRules(() => menuBack(res)); };
  });
}
function menuBack(res) { menu().then(res); }
function showRules(back) {
  const m = openModal(`<div class="rules"><h1>Pelisäännöt</h1>
  <p class="lead">Football 4–4–2 on vuoropohjainen jalkapallopeli kahdelle (tai yksin tekoälyä vastaan). Peli ratkeaa nopanheitoilla, taktiikkakorteilla ja oikealla vuoroilla hyökkäämisellä.</p>

  <h3>1. Pelin tavoite</h3>
  <ol><li>Tee ottelun kahdessa puoliajassa enemmän maaleja kuin vastustaja.</li>
  <li>Jos peli päättyy tasan, voit pelata rangaistuspotkukilpailun (kohta 15).</li></ol>

  <h3>2. Joukkue ja kortit</h3>
  <ol><li>Joukkueeseen kuuluu valmentaja, maalivahti, 4 puolustajaa (P), 4 keskikenttäpelaajaa (K) ja 2 hyökkääjää (H). Pelaajat ja valmentaja arvotaan kortti­pakoista.</li>
  <li>Pelaajakortin arvot: <b>Pot</b> (potkutaito), <b>Syö</b> (syöttötaito), <b>HT</b> (hyökkäystaito) ja <b>PT</b> (puolustustaito). Maalivahdilla on Tor (torjunta), Syö, Rebound ja Kulma.</li>
  <li>Valmentajan arvot: <b>H</b> = hyökkäysvuorot puoliajalla, <b>T</b> = taktiikkakorttien määrä puoliajalla, <b>VH</b> = vastahyökkäysarvo ja kuvio = montako pelaajaa saa olla hyökkäyksessä kullakin linjalla.</li>
  <li>Pelaajilla on hinta arvojensa mukaan (kallein hyökkääjä 100 M€). Hinta ja joukkueen budjetti ovat tietoa, eivät vaikuta pelaamiseen.</li></ol>

  <h3>3. Kenttä</h3>
  <ol><li>Kenttä on ruudukko: 6 riviä × 8 saraketta. Oma joukkue pelaa vasemmalta oikealle.</li>
  <li><b>Maalinteko-alue</b> on vastustajan maalin edessä oleva tummanvihreä alue (2 saraketta × 4 riviä). Laukoa saa vain sieltä.</li>
  <li>Maalivahti seisoo maalissa, ei kentän ruudussa.</li>
  <li>Etäisyys lasketaan ruutuina vaaka- ja pystysuunnassa, ei vinoon.</li></ol>

  <h3>4. Ottelun valmistelu</h3>
  <ol><li>Valitse pelitila, joukkueiden nimet ja värit. Tekoälylle arvotaan Premier League -joukkue, jonka nykyiset pelaajanimet tulevat kortteihin rooleittain. Halutessasi valmentajille annetaan samat arvot.</li>
  <li>Arvonnassa jaetaan joukkueet ja näytetään pelaajat sekä joukkueiden budjetti.</li>
  <li>Aloittaja ratkaistaan D10-heitolla: suurempi luku hyökkää ensin. Tasalukema heitetään uudelleen.</li>
  <li>Pelaajat sijoitetaan automaattisesti 4–4–2-muodostelmaan: puolustajat, keskikenttä ja hyökkääjät omille riveilleen satunnaisiin sarakkeisiin.</li></ol>

  <h3>5. Ottelun kulku</h3>
  <ol><li>Ottelu koostuu kahdesta puoliajasta. Kumpikin joukkue saa puoliajalla valmentajansa H-arvon verran hyökkäysvuoroja. Joukkueet hyökkäävät vuorotellen.</li>
  <li>Toisen puoliajan aloittaa se joukkue, joka ei aloittanut ensimmäistä.</li>
  <li>Vuorollaan voit hyökätä tai ohittaa vuoron (vuoro kuluu).</li>
  <li>Kummallekin jaetaan puoliajan alussa taktiikkakortteja valmentajan T-arvon verran (kohta 11). Käyttämättömät kortit poistuvat ensimmäisen puoliajan jälkeen. Toisen puoliajan jäljelle jäävät kortit säilyvät rangaistuspotkuja varten.</li></ol>

  <h3>6. Hyökkäyksen aloitus</h3>
  <ol><li>Valitse hyökkäykseen osallistuvat pelaajat linjoille: <b>P</b> puolustus, <b>K</b> keskikenttä, <b>H</b> hyökkäys ja <b>M</b> maalilinja (lähinnä maalia). Pelaajan oma pelipaikka ei rajoita linjan valintaa.</li>
  <li>Valmentajan kuvio rajoittaa pelaajien enimmäismäärän: H ja M yhteensä enintään kuvion kolmannen luvun verran. Jokaisella linjalla (P, K ja H tai M) on oltava vähintään yksi pelaaja.</li>
  <li>Edellinen kokoonpanosi tulee oletukseksi, ja se säilyy selaimessa. Voit myös painaa "Ehdota".</li>
  <li>Pelaajien sarakkeet arvotaan. Linjat siirtyvät vastustajan joukkueen kohdalle: P-linja vastustajan hyökkääjien riville, K keskikentän riville, H puolustajien riville ja M maalin viereiselle riville.</li>
  <li>Pallolla aloittaa valitsemasi P-linjan pelaaja. Jos hänen ruudussaan on vastustaja, vastustaja saa yrittää riistää pallon (kohta 8).</li></ol>

  <h3>7. Pallolla toimiminen</h3>
  <p>Pallonhaltija voi tehdä yhden seuraavista:</p>
  <ol><li><b>Syöttää</b> toiselle hyökkääjälle (kohta 8).</li>
  <li><b>Edetä</b> mihin tahansa viereiseen ruutuun (myös vinoon ja kulmiin). Ruudussa ei saa olla omaa pelaajaa eikä kahta pelaajaa. Jos ruudussa on yksi vastustaja, käydään pallonriisto. Jokainen pallonhaltija saa edetä vain kerran, minkä jälkeen on syötettävä tai laukaistava.</li>
  <li><b>Laukoa</b>, jos seisoo maalinteko-alueella (kohta 10).</li>
  <li><b>Päättää hyökkäyksen.</b></li></ol>

  <h3>8. Syöttö ja pallonriisto</h3>
  <ol><li>Syöttö onnistuu, jos D10 on enintään <b>syöttötaito + syöttökortti − etäisyys ruutuina</b>. Esimerkiksi syöttötaito 8 ja etäisyys 3: heitä 5 tai alle.</li>
  <li>Epäonnistunut syöttö päätyy satunnaiseen kohteen viereiseen ruutuun. Vastustaja ruudussa saa pallon (hyökkäys päättyy), oma pelaaja ruudussa saa pallon, ja tyhjässä ruudussa käydään kamppailu: molemmat heittävät D10:n, voittaja siirtää lähintä pelaajaansa yhden ruudun, kunnes joku on ruudussa.</li>
  <li>Jos onnistunut syöttö tai eteneminen päättyy vastustajan ruutuun, käydään <b>pallonriisto</b>: hyökkääjän HT + D10 (+ Hyökkäys-kortti) vastaan puolustajan PT + D10 (+ Puolustus-kortti). Hyökkääjä säilyttää pallon, jos hänen summansa on vähintään yhtä suuri.</li>
  <li><b>Skill Pass</b> estää riiston, ellei puolustaja pelaa Steal the Ball -korttia (silloin riisto ratkaistaan normaalisti). Pelkkä <b>Steal the Ball</b> antaa puolustajalle pallon automaattisesti.</li>
  <li>Jos puolustaja voittaa pallon, hyökkäys päättyy. Voitettu pallo voi aloittaa vastahyökkäyksen (kohta 12).</li></ol>

  <h3>9. Paitsio</h3>
  <ol><li>Hyökkääjä on paitsiossa, jos hän on puolustuksen viimeisen kenttäpelaajan takana (lähempänä maalia) ja pallon edellä. Paitsiossa olevalle ei saa syöttää. Hänet on merkitty kentällä.</li>
  <li>Paitsio ei ole voimassa, kun pallo on jo hyökkäyslinjalla tai sen edellä.</li></ol>

  <h3>10. Laukaus ja torjunta</h3>
  <ol><li>Laukoa saa vain maalinteko-alueelta. Laukaus: <b>Pot + D10 + Potku-kortti</b> vastaan <b>maalivahdin Tor + D10 + Torjunta-kortti</b>. Maali syntyy, jos potku on suurempi (tasatilanteessa torjunta).</li>
  <li>Kun maalivahti torjuu, hän heittää D10:n: jos luku on hänen Rebound-arvoissaan, pallo kimpoaa kentälle (satunnaiseen ruutuun puolustuslinjalla, ja kamppailu ratkaisee omistajan). Jos luku on hänen Kulma-arvonsa, hyökkäävä joukkue saa kulmapotkun. Muuten maalivahti pitää pallon ja hyökkäys päättyy.</li></ol>

  <h3>11. Taktiikkakortit</h3>
  <ol><li>Kortti pelataan ennen heittoa, yksi kortti heittoa kohti. Poikkeus: Extra Throw.</li>
  <li><b>Hyökkäys +n</b> (riisto), <b>Puolustus +n</b> (riisto), <b>Syöttö +n</b>, <b>Potku +n</b> ja <b>Torjunta +n</b> lisäävät vastaavaa taitoa kortin arvon verran.</li>
  <li><b>Skill Pass</b> ja <b>Steal the Ball</b>: katso kohta 8.</li>
  <li><b>Counter Attack</b> käynnistää vastahyökkäyksen ilman syötön selvittämistä ja ilman tarkistusta (kohta 12). Sillä voi myös varautua vastustajan vastahyökkäykseen.</li>
  <li><b>Extra Throw</b> antaa heittää oman heittosi uudelleen.</li>
  <li><b>Move</b> siirtää yhden pallottoman oman hyökkääjän yhden ruudun mihin tahansa viereiseen ruutuun (myös vinoon). Kohderuudussa ei saa olla omaa pelaajaa eikä kahta pelaajaa. Kortti pelataan omalla vuorollasi pallonhaltijan valinnan sijaan, eikä se kuluta toimintoa.</li></ol>

  <h3>12. Vastahyökkäys</h3>
  <ol><li>Kun puolustaja voittaa pallon hyökkäyksen aikana, hän voi aloittaa vastahyökkäyksen. Jos pallo ei ole hyökkääjällä, se syötetään ensin kärkipelaajalle normaalilla syöttöheitolla.</li>
  <li>Vastahyökkäys alkaa, jos D10 on enintään valmentajan <b>VH</b>-arvo. Counter Attack -kortti korvaa sekä syöttöheiton että tarkistuksen.</li>
  <li>Hyökännyt joukkue voi varautua heittämällä D10 ≤ oman VH-arvonsa (tai pelaamalla Counter Attack -kortin). Onnistuessa kaksi sen hyökkäyksessä ollutta pelaajaa (ensisijaisesti puolustajat) palaa puolustamaan: heidän paikkansa arvotaan vastahyökkäyksen reitille.</li>
  <li>Kärkipelaaja etenee rivi kerrallaan satunnaiseen sarakkeeseen. Jos ruudussa on puolustaja (joka ei ollut mukana hyökkäyksessä), käydään pallonriisto. Perillä kärki laukoo.</li>
  <li>Vastahyökkäys ei kuluta hyökkäysvuoroa.</li></ol>

  <h3>13. Kulmapotku</h3>
  <ol><li>Kulmapotku syntyy, kun maalivahdin torjunnan jälkeinen D10 on hänen Kulma-arvonsa. Kulma on satunnaisesti toisessa maalin kulmassa, ja se korostetaan kentällä.</li>
  <li>Hyökkääjä valitsee kulmapotkun antajan, joka siirtyy pallon kanssa kulmaruutuun.</li>
  <li>Muut pelaajat poistetaan kentältä ja sijoitetaan maalinteko-alueen kahdeksaan ruutuun satunnaisesti: puolustajat ensin, sitten hyökkääjät. Kussakin ruudussa on enintään yksi pelaaja per joukkue, joten alueelle mahtuu enintään 8 puolustajaa ja 8 hyökkääjää.</li>
  <li>Antaja valitsee vastaanottajan ja syöttää normaalisti. Koska ruudussa on puolustaja, onnistuneeseen syöttöön seuraa pallonriisto. Kulma epäonnistuessaan päättyy puolustajan hyväksi.</li></ol>

  <h3>14. Hyökkäyksen päättyminen</h3>
  <ol><li>Hyökkäys päättyy maaliin, torjuntaan, pallon menetykseen tai kun päätät sen itse.</li>
  <li>Peli kertoo tapahtuman, ja jatkat "Jatka"-napilla. Sen jälkeen pelaajat palaavat paikoilleen.</li></ol>

  <h3>15. Rangaistuspotkukilpailu</h3>
  <ol><li>Jos peli päättyy tasan, saat valita Kyllä tai Ei rangaistuspotkukilpailulle. Ei tarkoittaa tasapeliä.</li>
  <li>Kummankin joukkueen 5 parasta potkijaa (korkein Pot) potkivat vuorotellen. Potku ratkeaa kuten laukaus: potkaisija vastaan maalivahti, ja Potku- ja Torjunta-kortit ovat käytössä.</li>
  <li>Kilpailu päättyy, kun toinen on varmasti edellä. Jos viiden potkun jälkeen ollaan tasan, jatketaan äkkikuolemalla samoilla potkijoilla.</li>
  <li>Lopputulos näyttää maalintekijät ja missanneet.</li></ol>

  <h3>16. Nopat ja heittojen selkeys</h3>
  <ol><li>Kaikki heitot tehdään D10:llä. Tulosta verrataan rajaan, jonka peli näyttää sanoin, esimerkiksi "heitä 5 tai alle" tai "heitä 4 tai yli". Rajaluku sallitaan.</li>
  <li>Kun heitetään rajaa vastaan (esim. syöttö), harmaa noppa näyttää rajan. Kun joukkueet heittävät toisiaan vastaan, kaksi joukkueen väristä noppaa jää näkyviin, jotta toisena heittävä voi verrata lukua.</li></ol>

  <h3>17. Erikoistilanteet aloitusnäytöstä</h3>
  <ul><li><b>Pelaa rangaistuspotkukilpailu:</b> arvonnan jälkeen pelataan suoraan rangaistuspotkut.</li>
  <li><b>Pelaa kulmatilanne:</b> pelataan yksi kulmapotku maalintekoon asti.</li></ul>

  <div class="row"><button class="bigbtn" id="rc">Sulje</button></div></div>`);
  m.classList.add('wide'); $('#rc', m).onclick = () => { closeModal(); back && back(); };
}

async function drawOverlay() {
  const m = openModal(`<h2>Arvonta</h2><p>Valmentajat ja pelaajat arvotaan kortti­pakoista…</p><div class="drawgrid">${[0, 1].map(t => `<div class="dteam"><h3><span class="dot" style="display:inline-block;width:14px;height:14px;border-radius:50%;background:var(--t${t})"></span>${esc(T(t).name)}<span class="teamsum" title="${fmtEUR(T(t).pieces.reduce((m, x) => m + x.price, 0))}">Joukkueen budjetti ${fmtM(T(t).pieces.reduce((m, x) => m + x.price, 0))}</span></h3><div class="dslots" id="ds${t}">${T(t).pieces.length ? '' : ''}</div></div>`).join('')}</div><div class="row"><button class="bigbtn" id="drawgo" disabled style="opacity:.4">Arvotaan…</button></div>`);
  m.classList.add('wide');
  const order = tm => [tm.coach, ...tm.pieces];
  const slots = [0, 1].map(t => order(T(t)).map(c => { const d = document.createElement('div'); d.className = 'dslot spin'; d.innerHTML = `<div class="card cardbox" style="background-image:url(${c.img});${c.cc ? 'background-color:' + c.cc : ''}">${c.cc ? nbar(c) : ''}</div><div class="tg">${esc(c.name)}</div>${c.price ? `<div class="pprice" title="${fmtEUR(c.price)}">${fmtM(c.price)}</div>` : ''}`; $('#ds' + t, m).append(d); return d; }));
  await sleep(500);
  for (let i = 0; i < slots[0].length; i++) for (const t of [0, 1]) { slots[t][i].classList.remove('spin'); slots[t][i].classList.add('show'); await sleep(170); }
  const b = $('#drawgo', m); b.disabled = false; b.style.opacity = 1; b.textContent = 'Arvo aloittaja ▶';
  await new Promise(r => b.onclick = r); closeModal();
}
async function placementPhase() {
  for (const t of [0, 1]) {
    const tm = T(t), gk = tm.gk; gk.r = HOME[t].gk; gk.c = 2.5; gk.home = { r: gk.r, c: gk.c }; sync();
    log(`${esc(tm.name)}: maalivahti ${esc(gk.name)} sijoitetaan maaliin.`); await sleep(300);
    for (const pos of ['DEF', 'MID', 'FWD']) {
      const row = HOME[t][pos]; const rem = tm.pieces.filter(x => x.pos === pos);
      let auto = true;
      while (rem.length) {
        let pc;
        if (!auto) {
          const d = await decide(t, {
            msg: `${nameHTML(t)}: sijoita ${{ DEF: 'puolustajat (rivi ' + row + ')', MID: 'keskikenttäpelaajat (rivi ' + row + ')', FWD: 'hyökkääjät (rivi ' + row + ')' }[pos]}. Valitse seuraava pelaaja – sarake arvotaan.`,
            buttons: [...rem.map(x => ({ label: `${esc(x.name)} · PT ${x.ds} / HT ${x.as}`, value: x.uid })), { label: 'Arvo loput', value: '__auto' }],
          });
          if (d.btn === '__auto') { auto = true; continue; }
          pc = rem.find(x => x.uid === d.btn);
        } else pc = rem[Math.floor(Math.random() * rem.length)];
        rem.splice(rem.indexOf(pc), 1);
        const v = await roll(t, 6, `${pc.name}: sarake`, { minor: true });
        let c = v - 1; while (tm.pieces.some(x => x !== pc && x.r === row && x.c === c)) c = (c + 1) % 6;
        pc.r = row; pc.c = c; pc.home = { r: row, c }; sync(); await sleep(auto ? 160 : 300);
      }
    }
  }
  renderAll(); log('Joukkueet ovat paikoillaan (4–4–2).', 'hi');
}
async function firstAttacker() {
  S.turn = 0; renderAll();
  await banner('ALOITTAJAN ARVONTA', 'Suurempi D10 hyökkää ensin – arvotaan automaattisesti', 1200);
  while (true) {
    startVs();
    const a = await roll(0, 10, 'Aloittajan arvonta', { minor: true, vs: true }), b = await roll(1, 10, 'Aloittajan arvonta', { minor: true, vs: true });
    log(`Aloittajan arvonta: ${esc(T(0).name)} <b>${a}</b> – ${esc(T(1).name)} <b>${b}</b>`);
    if (a !== b) { S.starter = a > b ? 0 : 1; break; } log('Tasan – heitetään uudelleen.');
  }
  log(`${esc(T(S.starter).name)} aloittaa ensimmäisenä hyökkääjänä.`, 'hi');
  await banner(esc(T(S.starter).name), 'hyökkää ensin', 1500);
}
async function runMatch(cfg) {
  S.colors = cfg.colors;
  S.colors.forEach((id, t) => { const c = colorById(id), r = document.documentElement.style; r.setProperty('--t' + t, c.hex); r.setProperty('--t' + t + 'i', c.ink); r.setProperty('--t' + t + 'u', c.ui); });
  Object.assign(S, { lastLineup: [null, null], score: [0, 0], goals: [], lastPass: null, half: 1, left: [0, 0], turn: 0, ball: null, selectable: new Set(), selected: null, mode: cfg.mode, started: false });
  let cs = shuffle(COACHES);
  if (cfg.sameCoach) { const tier = [[0, 1], [2, 3], [4, 5]][Math.floor(Math.random() * 3)]; cs = shuffle([COACHES[tier[0]], COACHES[tier[1]]]); }
  // seuralla voi olla kiinteä valmentaja (esim. FC Grani 03: Lefa = Guardiolan arvot)
  [0, 1].forEach(t => { const cl = findClub(cfg.names[t]); if (cl && cl.coach) { const base = COACHES.find(x => x.id === cl.coach[0]); if (cs[1 - t] && cs[1 - t].id === base.id) cs[1 - t] = shuffle(COACHES.filter(x => x.id !== base.id))[0]; cs[t] = { ...base, name: cl.coach[1] }; } });
  const gk = shuffle(GOALIES);
  // seuralla voi olla kiinteä maalivahtikortti (esim. FC Grani 03 = Neuerin arvot)
  [0, 1].forEach(t => { const cl = findClub(cfg.names[t]); if (cl && cl.gkId) { const i = gk.findIndex(x => x.id === cl.gkId); if (i >= 0) { [gk[t], gk[i]] = [gk[i], gk[t]];} } });
  const  df = shuffle(DEFENDERS), md = shuffle(MIDFIELDERS), fw = shuffle(FORWARDS);
  S.teams = [0, 1].map(t => {
    const mkp = d => ({ ...d, img: `assets/players/m/${d.id}.png`, cc: colorById(S.colors[t]).card, uid: `t${t}-${d.id}`, team: t, r: null, c: null, home: null, inAtt: false, line: -1, el: null });
    const pieces = [mkp(gk[t]), ...df.slice(t * 4, t * 4 + 4).map(mkp), ...md.slice(t * 4, t * 4 + 4).map(mkp), ...fw.slice(t * 2, t * 2 + 2).map(mkp)];
    // tekoälyn Premier League -joukkueen nykyiset pelaajat rooleittain
    const club = findClub(cfg.names[t]);
    if (club && club.sq) {
      const used = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
      pieces.forEach(pc => { const nm = (club.sq[pc.pos] || [])[used[pc.pos]++]; if (nm) pc.name = nm; });
    }
    return { idx: t, name: cfg.names[t], human: t === 0 || cfg.mode === 'pvp', coach: cs[t], pieces, gk: pieces[0], hand: [], used: [] };
  });
  $('#log').innerHTML = ''; buildTokens(); renderAll();
  await drawOverlay();
  S.started = true; sfx.bgStart();
  if (cfg.scenario === 'pen') { dealTactics(); S.half = 2; renderAll(); await finish(await shootout(), true); return; }
  if (cfg.scenario === 'corner') { await cornerScenario(); return; }
  await firstAttacker();
  await placementPhase();
  await playHalf(1);
  await playHalf(2);
  await finish();
}

// ------------------------------------------------------------------ käyttöliittymän kytkennät
function showGallery() {
  const grp = (t, list, w) => `<h3>${t}</h3><div class="gal" style="--w:${w}px">${list.map(c => `<figure><img src="${c.img}" alt="${esc(c.name || c.label)}" loading="lazy"><figcaption>${esc(c.name || c.label)}${c.price ? ' · ' + fmtM(c.price) : ''}</figcaption></figure>`).join('')}</div>`;
  const m = openModal(`<h2>Kaikki kortit</h2>${grp('Taktiikkakortit', TACTICS, 120)}${grp('Valmentajat', COACHES, 190)}${grp('Maalivahdit', GOALIES, 190)}${grp('Puolustajat', DEFENDERS, 190)}${grp('Keskikenttä', MIDFIELDERS, 190)}${grp('Hyökkääjät', FORWARDS, 190)}<div class="row"><button class="bigbtn" id="gc">Sulje</button></div>`);
  $('#gc', m).onclick = closeModal;
}
function bindUI() {
  $('#duelToggle').onclick = () => { S.duelHidden = !S.duelHidden; $('#duel').classList.toggle('dhide', S.duelHidden); $('#duelToggle').textContent = S.duelHidden ? 'Näytä kortit' : 'Piilota kortit'; };
  $('#btnRules').onclick = () => { if (!$('#overlay').classList.contains('hidden')) return; showRules(); };
  $('#homeLink').onclick = e => { e.preventDefault(); if (!S.started || confirm('Palataanko alkuun? Käynnissä oleva peli keskeytyy.')) location.reload(); };
}
async function main() {
  initDice(); bindUI(); renderStatus();
  while (true) { sfx.bgStop(); const cfg = await menu(); await runMatch(cfg); }
}
main();
