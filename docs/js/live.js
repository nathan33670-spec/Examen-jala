// Mode « compétition en cours » : assistant réglementaire (IA au choix), minuteurs, journal du
// juge-arbitre et classement de poule à partir des résultats réels.
import { esc, toast, richText, fmtDuration } from './ui.js';
import { state, save, INCIDENTS } from './store.js';
import { ask, aiConfig, aiReady, saveAiConfig, clearAiConfig, PROVIDERS, EFFORTS, validBase, testAi, passageLink } from './ai.js';
import { rankPoule } from './practice.js';

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const hhmm = (t) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

// ------------------------------------------------------------------ minuteurs

/** Durées issues des règlements (RGC 2.16, 2.17, 3.3 ; Règles du badminton 16.2). */
export const PRESETS = [
  { id: 'repos20', label: 'Repos 20 min', sec: 1200, ref: 'RGC 2.16 : 20 à 30 min selon le règlement particulier' },
  { id: 'repos30', label: 'Repos 30 min', sec: 1800, ref: 'RGC 2.16' },
  { id: 'appel', label: 'Appel → forfait 5 min', sec: 300, ref: 'Non présent 5 min après l’appel : forfait possible' },
  { id: 'prep', label: 'Préparation 2 min', sec: 120, ref: 'RGC 2.17 : au moins 2 minutes entre l’appel et le début' },
  { id: 'int60', label: 'Intervalle 60 s', sec: 60, ref: 'Règle 16.2.1' },
  { id: 'int120', label: 'Entre sets 120 s', sec: 120, ref: 'Règle 16.2.2' },
];

const fired = new Set();
let ticker = null;

function beep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.35, 0.7].forEach((d) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.2, ctx.currentTime + d);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + d + 0.25);
      o.start(ctx.currentTime + d); o.stop(ctx.currentTime + d + 0.3);
    });
    setTimeout(() => ctx.close(), 1500);
  } catch { /* son indisponible */ }
}

function timerText(t, now = Date.now()) {
  const left = Math.round((t.end - now) / 1000);
  return left >= 0 ? fmtDuration(left) : `+${fmtDuration(-left)}`;
}

/** Tourne en permanence : alerte à l'échéance d'un minuteur, quel que soit l'écran affiché. */
export function initLive() {
  for (const t of state.live.timers) if (t.end <= Date.now()) fired.add(t.id);
  clearInterval(ticker);
  ticker = setInterval(() => {
    const now = Date.now();
    for (const t of state.live.timers) {
      const el = document.querySelector(`[data-timer="${t.id}"]`);
      if (el) {
        el.querySelector('.tt').textContent = timerText(t, now);
        el.classList.toggle('over', t.end <= now);
        el.querySelector('.pbar i').style.width = `${Math.max(0, Math.min(100, ((t.end - now) / 1000 / t.dur) * 100))}%`;
      }
      if (t.end <= now && !fired.has(t.id)) {
        fired.add(t.id);
        toast(`⏱ ${t.label || 'Minuteur'} : temps écoulé`, 6000);
        if (navigator.vibrate) navigator.vibrate([300, 150, 300, 150, 300]);
        beep();
      }
    }
  }, 1000);
}

function addTimer(label, sec) {
  state.live.timers.unshift({ id: uid(), label: label.slice(0, 60), end: Date.now() + sec * 1000, dur: sec });
  state.live.timers = state.live.timers.slice(0, 30);
  save(true);
}

function timersHtml() {
  const list = state.live.timers;
  return list.length ? `<div class="ltimers">${list.map((t) => `<div class="ltimer${t.end <= Date.now() ? ' over' : ''}" data-timer="${t.id}">
      <span class="ri-main"><strong class="tt">${timerText(t)}</strong><span class="small muted">${esc(t.label || 'Minuteur')} · fin ${hhmm(t.end)}</span>
      <span class="pbar"><i style="width:${Math.max(0, Math.min(100, ((t.end - Date.now()) / 1000 / t.dur) * 100))}%"></i></span></span>
      <span class="btn-row"><button class="btn small secondary" data-tplus="${t.id}" aria-label="Ajouter une minute">+1 min</button><button class="btn small secondary" data-trestart="${t.id}">Relancer</button><button class="btn small danger" data-tdel="${t.id}" aria-label="Supprimer">×</button></span>
    </div>`).join('')}</div>` : '<p class="small muted">Aucun minuteur en cours.</p>';
}

// ------------------------------------------------------------------ journal

function journalText() {
  const items = [...state.live.incidents].sort((a, b) => a.t - b.t);
  const day = items.length ? new Date(items[0].t).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '';
  return [`Journal du juge-arbitre${day ? ` — ${day}` : ''}`, '',
    ...items.map((x) => `${hhmm(x.t)} · ${INCIDENTS[x.type]}${x.court ? ` · ${x.court}` : ''}${x.text ? ` — ${x.text}` : ''}`)].join('\n');
}

function journalHtml() {
  const items = state.live.incidents;
  return items.length ? `<ul class="log">${items.map((x) => `<li><span class="time">${hhmm(x.t)}</span>
      <span class="ri-main"><span><span class="badge">${esc(INCIDENTS[x.type])}</span>${x.court ? ` <strong>${esc(x.court)}</strong>` : ''}</span>${x.text ? `<span class="small">${esc(x.text)}</span>` : ''}</span>
      <button class="icon-btn" data-idel="${x.id}" aria-label="Supprimer l’entrée">×</button></li>`).join('')}</ul>` : '<p class="small muted">Aucun événement noté.</p>';
}

// ------------------------------------------------------------------ assistant

let controller = null;

function aiStatus() {
  const c = aiConfig();
  if (!aiReady(c)) return 'Sans IA configurée : les passages les plus pertinents des règlements sont affichés. <a href="#/reglages/ia">Configurer une IA</a>';
  const p = PROVIDERS[c.provider];
  return `Réponse rédigée par ${esc(p.name)} · ${esc(c.model || p.model)} — <a href="#/reglages/ia">modifier</a>`;
}

function sourcesHtml(ctx, open) {
  if (!ctx.passages.length) return '<p class="muted">Aucun passage trouvé dans les règlements : reformulez avec les mots du règlement (forfait, temps de repos, volant…).</p>';
  return `<details class="sources"${open ? ' open' : ''}><summary>Sources consultées (${ctx.passages.length})</summary>
    <ol>${ctx.passages.map((p) => `<li><a href="${passageLink(p)}">${esc(p.label)}</a><p class="small muted">${esc(p.text.length > (open ? 600 : 220) ? `${p.text.slice(0, open ? 600 : 220)}…` : p.text)}</p></li>`).join('')}</ol>
    ${ctx.questions.length ? `<p class="small">Questions d’entraînement liées : ${ctx.questions.map((q) => `<a href="#/question/${encodeURIComponent(q.id)}">${esc(q.id)}</a>`).join(' · ')}</p>` : ''}</details>`;
}

function answerHtml(text, ctx) {
  return richText(text).replace(/\[(\d{1,2})\]/g, (m, n) => {
    const p = ctx.passages[Number(n) - 1];
    return p ? `<a class="cite" href="${passageLink(p)}" title="${esc(p.label)}">[${n}]</a>` : m;
  });
}

async function runAsk(main, question) {
  const out = main.querySelector('#answer');
  controller?.abort();
  controller = new AbortController();
  const mine = controller;
  const ready = aiReady();
  out.innerHTML = '<div class="loading"><div class="spinner"></div><p class="small muted">Recherche dans les règlements…</p></div>';
  let ctx = { passages: [], questions: [] };
  try {
    const { text } = await ask(question, {
      signal: mine.signal,
      onContext(c) {
        ctx = c;
        out.innerHTML = ready
          ? `<div class="answer card flat"><p class="small muted">Rédaction de la réponse…</p></div>${sourcesHtml(c, false)}`
          : sourcesHtml(c, true);
      },
      onText(t) {
        if (!out.isConnected) { mine.abort(); return; }
        out.querySelector('.answer').innerHTML = answerHtml(t, ctx);
      },
    });
    if (ready && out.isConnected) {
      out.querySelector('.answer').innerHTML = `${answerHtml(text || '(réponse vide)', ctx)}<p class="small muted">Réponse générée par une IA à partir des extraits ci-dessous : vérifiez le texte officiel avant de décider.</p>`;
    }
  } catch (err) {
    if (err.name === 'AbortError' || !out.isConnected) return;
    out.innerHTML = `<div class="notice">IA indisponible : ${esc(err.message)}. Passages trouvés localement :</div>${sourcesHtml(ctx, true)}`;
  }
}

// ------------------------------------------------------------------ écran principal

export function renderLive(main) {
  main.innerHTML = `
    <h1>Compétition en cours</h1>
    <section class="panel">
      <h2>Assistant réglementaire</h2>
      <form id="askForm">
        <label class="sr-only" for="askQ">Votre question</label>
        <textarea id="askQ" rows="3" maxlength="1000" placeholder="Ex. : un joueur arrive 6 minutes après l’appel de son match, que faire ?"></textarea>
        <div class="btn-row"><button class="btn" type="submit">Demander</button></div>
        <p class="small muted">${aiStatus()}</p>
      </form>
      <div id="answer" aria-live="polite"></div>
    </section>

    <section class="panel">
      <h2>Minuteurs</h2>
      <input type="text" id="tLabel" maxlength="40" placeholder="Terrain, joueur ou match (facultatif)" aria-label="Nom du minuteur">
      <div class="chips">${PRESETS.map((p) => `<button class="btn small secondary" data-preset="${p.id}" title="${esc(p.ref)}">${esc(p.label)}</button>`).join('')}</div>
      <div class="row"><input type="number" id="tMin" min="1" max="600" value="10" aria-label="Durée en minutes" style="width:90px"> <span class="small muted">min</span>
        <button class="btn small secondary" data-act="custom">Lancer</button></div>
      <div id="timers">${timersHtml()}</div>
    </section>

    <section class="panel">
      <h2>Journal du juge-arbitre</h2>
      <form id="logForm" class="log-form">
        <select id="iType" aria-label="Type d’événement">${Object.entries(INCIDENTS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select>
        <input type="text" id="iCourt" maxlength="30" placeholder="Terrain / match" aria-label="Terrain ou match">
        <textarea id="iText" rows="2" maxlength="1000" placeholder="Faits, décision prise, article appliqué…" aria-label="Description"></textarea>
        <button class="btn small" type="submit">Noter (${hhmm(Date.now())})</button>
      </form>
      <div id="journal">${journalHtml()}</div>
      <div class="btn-row">
        <button class="btn small secondary" data-act="copy">Copier pour le rapport</button>
        <button class="btn small secondary" data-act="download">Télécharger (.txt)</button>
        <button class="btn small danger" data-act="clearlog">Vider</button>
      </div>
      <p class="small muted">Le journal reste sur cet appareil. Il aide à rédiger le rapport du juge-arbitre (Poona / BadNet).</p>
    </section>

    <h2>Outils</h2>
    <div class="rows">
      <a class="row-item" href="#/live/poule"><span class="ri-main"><strong>Classement de poule</strong><span class="small muted">Saisir les scores réels, départager les égalités (RGC)</span></span><span class="ri-side" aria-hidden="true">›</span></a>
      <a class="row-item" href="#/recherche"><span class="ri-main"><strong>Rechercher dans les règlements</strong><span class="small muted">Recherche plein texte, hors ligne</span></span><span class="ri-side" aria-hidden="true">›</span></a>
      <a class="row-item" href="#/checklists"><span class="ri-main"><strong>Check-lists</strong><span class="small muted">Avant, pendant et après la compétition</span></span><span class="ri-side" aria-hidden="true">›</span></a>
      <a class="row-item" href="#/outil/echeancier"><span class="ri-main"><strong>Échéancier</strong><span class="small muted">Nombre de matchs, durée, heure de fin</span></span><span class="ri-side" aria-hidden="true">›</span></a>
      <a class="row-item" href="#/docs"><span class="ri-main"><strong>Règlements</strong><span class="small muted">Guide du Badminton, Règles officielles, ligue</span></span><span class="ri-side" aria-hidden="true">›</span></a>
    </div>`;

  const redrawTimers = () => { main.querySelector('#timers').innerHTML = timersHtml(); };
  const redrawLog = () => { main.querySelector('#journal').innerHTML = journalHtml(); };

  main.querySelector('#askForm').onsubmit = (e) => {
    e.preventDefault();
    const q = main.querySelector('#askQ').value.trim();
    if (q.length < 4) { toast('Précisez votre question'); return; }
    runAsk(main, q);
  };
  main.querySelector('#askQ').onkeydown = (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) main.querySelector('#askForm').requestSubmit();
  };
  main.querySelector('#logForm').onsubmit = (e) => {
    e.preventDefault();
    const text = main.querySelector('#iText').value.trim();
    const court = main.querySelector('#iCourt').value.trim();
    state.live.incidents.unshift({ id: uid(), t: Date.now(), type: main.querySelector('#iType').value, court, text });
    state.live.incidents = state.live.incidents.slice(0, 500);
    save(true);
    main.querySelector('#iText').value = '';
    redrawLog();
    toast('Événement noté');
  };
  main.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const label = () => main.querySelector('#tLabel').value.trim();
    if (b.dataset.preset) {
      const p = PRESETS.find((x) => x.id === b.dataset.preset);
      addTimer([label(), p.label].filter(Boolean).join(' · '), p.sec);
      redrawTimers();
    }
    if (b.dataset.act === 'custom') {
      const min = Math.max(1, Math.min(600, Number(main.querySelector('#tMin').value) || 10));
      addTimer([label(), `${min} min`].filter(Boolean).join(' · '), min * 60);
      redrawTimers();
    }
    const t = state.live.timers.find((x) => x.id === (b.dataset.tplus || b.dataset.trestart || b.dataset.tdel));
    if (t && b.dataset.tplus) { t.end = Math.max(t.end, Date.now()) + 60000; t.dur += 60; fired.delete(t.id); }
    if (t && b.dataset.trestart) { t.end = Date.now() + t.dur * 1000; fired.delete(t.id); }
    if (t && b.dataset.tdel) state.live.timers = state.live.timers.filter((x) => x !== t);
    if (t) { save(true); redrawTimers(); }
    if (b.dataset.idel) {
      state.live.incidents = state.live.incidents.filter((x) => x.id !== b.dataset.idel);
      save(true); redrawLog();
    }
    if (b.dataset.act === 'copy') {
      try { await navigator.clipboard.writeText(journalText()); toast('Journal copié'); } catch { toast('Copie impossible : utilisez le téléchargement'); }
    }
    if (b.dataset.act === 'download') {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([journalText()], { type: 'text/plain;charset=utf-8' }));
      a.download = `journal-ja-${new Date().toISOString().slice(0, 10)}.txt`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
    if (b.dataset.act === 'clearlog' && state.live.incidents.length && window.confirm('Vider le journal de la compétition ?')) {
      state.live.incidents = []; save(true); redrawLog();
    }
  };
}

// ------------------------------------------------------------------ classement de poule réel

/** « 21-15 18-21 21-19 » → sets du point de vue du premier joueur ; null si le score n'est pas complet. */
export function parseScore(s) {
  const sets = [...String(s || '').matchAll(/(\d{1,2})\s*[-/:]\s*(\d{1,2})/g)].map((m) => [Number(m[1]), Number(m[2])]);
  if (sets.length < 2 || sets.length > 3 || sets.some(([x, y]) => x === y)) return null;
  const won = sets.filter(([x, y]) => x > y).length;
  const lost = sets.length - won;
  if (Math.max(won, lost) !== 2 || (sets.length === 3 && Math.min(won, lost) !== 1)) return null;
  return { sets, firstWins: won === 2 };
}

export function renderPouleLive(main) {
  const P = state.live.poule;
  const draw = () => {
    const names = P.names;
    const pairs = [];
    for (let i = 0; i < names.length; i += 1) for (let j = i + 1; j < names.length; j += 1) pairs.push([i, j]);
    const matches = [];
    let missing = 0; let invalid = 0;
    for (const [i, j] of pairs) {
      const raw = P.scores[`${i}-${j}`] || '';
      const r = parseScore(raw);
      if (!raw.trim()) missing += 1;
      else if (!r) invalid += 1;
      else matches.push({ a: names[i], b: names[j], winner: r.firstWins ? names[i] : names[j], sets: r.sets });
    }
    let table = '';
    if (names.length >= 2 && !missing && !invalid) {
      const res = rankPoule(names, matches);
      table = `<div class="table-wrap"><table class="data"><thead><tr><th>Rang</th><th>Joueur / paire</th><th>V</th><th>Sets</th><th>Points</th><th>Départagé par</th></tr></thead><tbody>
        ${res.order.map((p, k) => { const s = res.stats[p]; return `<tr><td>${k + 1}</td><td>${esc(p)}</td><td>${s.pts}</td><td>${s.sf}-${s.sa}</td><td>${s.pf}-${s.pa}</td><td class="small">${esc(res.reasons[p] || '')}</td></tr>`; }).join('')}
      </tbody></table></div>${res.draw ? '<p class="notice">Égalité persistante : tirage au sort par le juge-arbitre pour les joueurs concernés.</p>' : ''}`;
    }
    main.innerHTML = `
      <h1>Classement de poule</h1>
      <p class="small muted">Saisissez les participants (un par ligne), puis les scores du point de vue du premier nommé, par ex. « 21-15 18-21 21-19 ». Départage : victoires, puis match direct (2 ex aequo) ou différence de sets puis de points (3 ou plus), selon le RGC 3.4.1. Pour un forfait ou un abandon, saisissez le score retenu par le règlement.</p>
      <div class="panel">
        <label for="pNames"><strong>Participants</strong></label>
        <textarea id="pNames" rows="${Math.max(3, names.length + 1)}" placeholder="Un joueur ou une paire par ligne (3 à 8)">${esc(names.join('\n'))}</textarea>
      </div>
      ${pairs.length ? `<div class="panel"><h2>Matchs</h2>${pairs.map(([i, j]) => {
        const v = P.scores[`${i}-${j}`] || '';
        const bad = v.trim() && !parseScore(v);
        return `<label class="score-row${bad ? ' bad' : ''}"><span class="small">${esc(names[i])} <span class="muted">contre</span> ${esc(names[j])}</span>
          <input type="text" inputmode="numeric" data-pair="${i}-${j}" value="${esc(v)}" placeholder="21-15 21-18" maxlength="40"></label>`;
      }).join('')}</div>` : ''}
      <div id="pRes">${table || (names.length >= 2 ? `<p class="muted">${missing ? `${missing} match(s) à saisir` : ''}${missing && invalid ? ' · ' : ''}${invalid ? `${invalid} score(s) incomplet(s)` : ''}.</p>` : '')}</div>
      <div class="btn-row"><button class="btn secondary" data-act="clear">Nouvelle poule</button><a class="btn secondary" href="#/live">Retour au live</a></div>`;
  };
  draw();
  main.onchange = (e) => {
    if (e.target.id === 'pNames') {
      P.names = e.target.value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 8).map((x) => x.slice(0, 40));
      P.scores = {};
      save(true); draw();
    } else if (e.target.dataset.pair) {
      P.scores[e.target.dataset.pair] = e.target.value.slice(0, 40);
      save(true); draw();
      main.querySelector(`[data-pair="${e.target.dataset.pair}"]`)?.closest('label')?.nextElementSibling?.querySelector('input')?.focus();
    }
  };
  main.onclick = (e) => {
    if (e.target.closest('[data-act="clear"]') && window.confirm('Effacer les participants et les scores ?')) {
      P.names = []; P.scores = {}; save(true); draw();
    }
  };
}

// ------------------------------------------------------------------ réglages de l'IA

export function renderAiSettings(main) {
  const c = aiConfig();
  const draw = () => {
    const p = PROVIDERS[c.provider];
    main.innerHTML = `
      <h1>Assistant IA</h1>
      <p class="muted">L’assistant du mode compétition cherche d’abord les passages utiles dans les règlements (sur l’appareil, hors ligne), puis peut faire rédiger la réponse par l’IA de votre choix avec votre propre clé d’API.</p>
      <section class="panel">
        <label for="aProv"><strong>Service</strong></label>
        <select id="aProv"><option value="">Aucune IA (recherche locale uniquement)</option>${Object.entries(PROVIDERS).map(([k, v]) => `<option value="${k}" ${k === c.provider ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select>
        ${p ? `
          <p class="small muted">${esc(p.help)}</p>
          <label for="aModel"><strong>Modèle</strong></label>
          ${p.models ? `<select id="aModel">${p.models.map(([id, name]) => `<option value="${id}" ${id === (c.model || p.model) ? 'selected' : ''}>${esc(name)}</option>`).join('')}</select>`
            : `<input type="text" id="aModel" value="${esc(c.model || p.model)}" placeholder="Nom du modèle" autocomplete="off" spellcheck="false">`}
          ${p.kind === 'openai' ? `<label for="aBase"><strong>Adresse de l’API</strong></label><input type="url" id="aBase" value="${esc(c.base || p.base)}" placeholder="https://…/v1" autocomplete="off" spellcheck="false">` : ''}
          ${p.key ? `<label for="aKey"><strong>Clé d’API</strong></label><input type="password" id="aKey" value="${esc(c.key)}" autocomplete="off" spellcheck="false" placeholder="Collez votre clé">` : ''}
          ${p.kind === 'anthropic' ? `<p><strong>Réflexion</strong></p><div class="seg" role="group" aria-label="Réflexion">${Object.entries(EFFORTS).map(([k, v]) => `<button type="button" data-effort="${k}" aria-pressed="${c.effort === k}">${v}</button>`).join('')}</div>` : ''}
          <label class="check-line"><input type="checkbox" id="aRemember" ${c.remember ? 'checked' : ''}> Mémoriser la clé sur cet appareil (sinon, oubliée à la fermeture)</label>` : ''}
        <div class="btn-row">
          <button class="btn" data-act="save">Enregistrer</button>
          ${p ? '<button class="btn secondary" data-act="test">Tester</button>' : ''}
          <button class="btn danger" data-act="forget">Supprimer la clé</button>
        </div>
        <p class="small" id="aMsg" aria-live="polite"></p>
      </section>
      <section class="panel small">
        <h2>Confidentialité et coûts</h2>
        <ul>
          <li>La clé est enregistrée uniquement sur cet appareil ; elle n’est jamais incluse dans l’export des données.</li>
          <li>Quand vous posez une question, celle-ci et les extraits de règlement retenus sont envoyés directement au service choisi, qui applique ses propres règles de confidentialité. Évitez d’y écrire des données personnelles (noms, numéros de licence).</li>
          <li>Les requêtes sont facturées par le fournisseur sur votre compte. Une IA locale (Ollama, LM Studio) ne quitte pas votre ordinateur.</li>
          <li>L’IA peut se tromper : vérifiez toujours l’article cité. Seul le texte officiel fait foi.</li>
        </ul>
      </section>`;
  };
  const collect = () => {
    const v = (id) => main.querySelector(id)?.value.trim();
    c.model = v('#aModel') ?? c.model;
    c.base = v('#aBase') ?? '';
    c.key = v('#aKey') ?? c.key;
    c.remember = main.querySelector('#aRemember')?.checked ?? c.remember;
    const p = PROVIDERS[c.provider];
    if (!p) return '';
    if (c.base && !validBase(c.base.replace(/\/+$/, ''))) return 'Adresse invalide : https:// obligatoire (http:// seulement pour localhost).';
    if (!(c.model || p.model)) return 'Indiquez le nom du modèle.';
    if (p.key && !c.key) return 'Collez votre clé d’API.';
    return '';
  };
  const msg = (t, ok) => { const el = main.querySelector('#aMsg'); el.textContent = t; el.className = `small ${ok ? 'ok-text' : 'ko-text'}`; };
  draw();
  main.onchange = (e) => {
    if (e.target.id === 'aProv') {
      collect();
      c.provider = e.target.value; c.model = ''; c.base = '';
      draw();
    }
  };
  main.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.effort) { collect(); c.effort = b.dataset.effort; draw(); return; }
    if (b.dataset.act === 'forget') {
      clearAiConfig();
      Object.assign(c, aiConfig());
      draw(); toast('Clé et réglages de l’IA supprimés');
      return;
    }
    const err = collect();
    if (err) { msg(err, false); return; }
    if (b.dataset.act === 'save') { saveAiConfig(c); toast(c.provider ? 'Assistant IA enregistré' : 'Recherche locale uniquement'); }
    if (b.dataset.act === 'test') {
      msg('Test en cours…', true);
      try {
        const out = await testAi(c);
        saveAiConfig(c);
        msg(`Connexion réussie${out ? ` (réponse : « ${out.slice(0, 40)} »)` : ''}. Réglages enregistrés.`, true);
      } catch (ex) {
        msg(`Échec : ${ex instanceof TypeError ? 'service injoignable (adresse, réseau ou autorisation CORS)' : ex.message}`, false);
      }
    }
  };
}
