(() => {
  "use strict";

  const STORAGE_KEY = "crocheteca_app_v1";
  const PATTERNS = window.CROCHETECA_PATTERNS || [];
  const EXPRESS = window.CROCHETECA_EXPRESS || [];
  const RITUALS = window.CROCHETECA_RITUALS || [];
  const COSTS = window.CROCHETECA_COSTS || [];
  const STITCHES = window.CROCHETECA_STITCHES || [];
  const ALL_PROJECTS = [...PATTERNS, ...EXPRESS];

  const DEFAULT_STATE = {
    rounds: {},
    targets: {},
    checkedSteps: {},
    checkedMats: {},
    notes: {},
    favorites: [],
    donePatterns: [],
    doneRituals: [],
    lastOpened: null,
    savedCalcs: [],
    currency: "USD $",
    voiceRate: 0.9,
    voiceName: "",
    voiceAutoNext: true,
    onboardingSeen: false
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_STATE);
      return { ...structuredClone(DEFAULT_STATE), ...JSON.parse(raw) };
    } catch {
      return structuredClone(DEFAULT_STATE);
    }
  }

  let state = loadState();
  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
  }

  // UI Runtime state
  let currentTab = "inicio";
  let patternCategory = "Todas";
  let patternQuickFilter = "all";
  let patternQuery = "";
  let ritualCategory = "Todas";
  let costCategory = "Todas";
  let expressCategory = "Todas";

  let activeProject = null;
  let activeRitual = null;
  let voiceStepIdx = 0;
  let isSpeaking = false;
  let availableVoices = [];
  let breathTimer = null;
  let onbStep = 0;
  let onbDemoCount = 0;

  // Helpers
  const $ = (id) => document.getElementById(id);
  const esc = (str) => String(str || "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));

  let toastTimer = null;
  function showToast(msg) {
    const el = $("appToast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
  }

  function getProject(id) {
    return ALL_PROJECTS.find((p) => p.id === id) || null;
  }

  // Stitch SVG Symbols
  function stitchSymbolSvg(sym) {
    const map = {
      chain: '<ellipse cx="16" cy="16" rx="10" ry="5" fill="none" stroke="#14472a" stroke-width="2.2"/>',
      magic: '<circle cx="16" cy="16" r="10" fill="none" stroke="#14472a" stroke-width="2.2" stroke-dasharray="4 3"/><circle cx="16" cy="16" r="3" fill="#d9a35f"/>',
      sc: '<path d="M16 6v20M6 16h20" stroke="#14472a" stroke-width="2.4" stroke-linecap="round"/>',
      hdc: '<path d="M16 6v20M8 6h16" stroke="#14472a" stroke-width="2.4" stroke-linecap="round"/>',
      dc: '<path d="M16 5v22M8 5h16M11 16l10-4" stroke="#14472a" stroke-width="2.2" stroke-linecap="round"/>',
      tr: '<path d="M16 4v24M8 4h16M11 13l10-3M11 19l10-3" stroke="#14472a" stroke-width="2.1" stroke-linecap="round"/>',
      sl: '<circle cx="16" cy="16" r="5" fill="#14472a"/>',
      inc: '<path d="M16 26L8 7M16 26l8-19M6 7h20" stroke="#14472a" stroke-width="2.1" stroke-linecap="round"/>',
      dec: '<path d="M8 26l8-19 8 19M11 19h10" stroke="#14472a" stroke-width="2.1" stroke-linecap="round"/>',
      blo: '<path d="M6 21c4-8 16-8 20 0" fill="none" stroke="#14472a" stroke-width="2.3" stroke-linecap="round"/><circle cx="16" cy="12" r="2.5" fill="#d9a35f"/>',
      fp: '<path d="M16 5v18c0 4 6 4 6 0" fill="none" stroke="#14472a" stroke-width="2.3" stroke-linecap="round"/><path d="M9 5h14" stroke="#d9a35f" stroke-width="2.2" stroke-linecap="round"/>',
      tun: '<path d="M10 6v20M16 6v20M22 6v20M7 16h18" stroke="#14472a" stroke-width="2" stroke-linecap="round"/>'
    };
    return `<svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">${map[sym] || map.sc}</svg>`;
  }

  // Construction Diagrams SVG per Pattern Type
  function constructionDiagram(type) {
    const diagrams = {
      spiral: {
        title: "Construcción circular en espiral",
        desc: "Empiezas desde el centro (anillo mágico) y creces en rondas continuas sin costura visible.",
        svg: '<svg viewBox="0 0 64 64" width="54" height="54"><circle cx="32" cy="32" r="26" fill="#eef5f0" stroke="#1b6b3e" stroke-width="2" stroke-dasharray="5 3"/><circle cx="32" cy="32" r="18" fill="none" stroke="#d9a35f" stroke-width="2"/><circle cx="32" cy="32" r="10" fill="none" stroke="#14472a" stroke-width="2"/><circle cx="32" cy="32" r="3.5" fill="#14472a"/></svg>'
      },
      rows: {
        title: "Construcción en filas de ida y vuelta",
        desc: "Montas una cadena base y avanzas fila por fila girando la labor con bordes parejos.",
        svg: '<svg viewBox="0 0 64 64" width="54" height="54"><rect x="8" y="10" width="48" height="44" rx="8" fill="#eef5f0" stroke="#1b6b3e" stroke-width="2"/><path d="M14 20h36M14 28h36M14 36h36M14 44h36" stroke="#d9a35f" stroke-width="2.4" stroke-linecap="round"/></svg>'
      },
      granny: {
        title: "Estructura Granny Square (esquinas y grupos)",
        desc: "Trabajas grupos de 3 puntos altos dentro de los huecos grandes, formando 4 esquinas simétricas.",
        svg: '<svg viewBox="0 0 64 64" width="54" height="54"><rect x="7" y="7" width="50" height="50" rx="8" fill="#eef5f0" stroke="#14472a" stroke-width="2"/><rect x="15" y="15" width="34" height="34" rx="6" fill="none" stroke="#d9a35f" stroke-width="2.2" stroke-dasharray="6 3"/><rect x="24" y="24" width="16" height="16" rx="4" fill="#1b6b3e" fill-opacity="0.22" stroke="#1b6b3e" stroke-width="2"/></svg>'
      },
      tube: {
        title: "Construcción tubular / en redondo",
        desc: "Base firme o banda elástica desde la que suben las paredes en cilindro continuo.",
        svg: '<svg viewBox="0 0 64 64" width="54" height="54"><ellipse cx="32" cy="17" rx="20" ry="7" fill="#eef5f0" stroke="#14472a" stroke-width="2"/><path d="M12 17v28c0 4 9 7 20 7s20-3 20-7V17" fill="#eef5f0" stroke="#14472a" stroke-width="2"/><path d="M12 28c6 4 34 4 40 0M12 38c6 4 34 4 40 0" fill="none" stroke="#d9a35f" stroke-width="2" stroke-dasharray="4 3"/></svg>'
      },
      triangle: {
        title: "Construcción triangular progresiva",
        desc: "Crece o disminuye de manera simétrica en cada vuelta para dibujar puntas limpias.",
        svg: '<svg viewBox="0 0 64 64" width="54" height="54"><polygon points="32,8 56,54 8,54" fill="#eef5f0" stroke="#14472a" stroke-width="2" stroke-linejoin="round"/><path d="M23 30h18M17 42h30" stroke="#d9a35f" stroke-width="2.2" stroke-linecap="round"/></svg>'
      },
      amigurumi: {
        title: "Tejido 3D en espiral (Amigurumi)",
        desc: "Aumentos y disminuciones invisibles que esculpen volumen suave antes de rellenar.",
        svg: '<svg viewBox="0 0 64 64" width="54" height="54"><circle cx="22" cy="18" r="7" fill="#f5e7d2" stroke="#14472a" stroke-width="2"/><circle cx="42" cy="18" r="7" fill="#f5e7d2" stroke="#14472a" stroke-width="2"/><circle cx="32" cy="36" r="19" fill="#eef5f0" stroke="#14472a" stroke-width="2"/><circle cx="26" cy="33" r="2.2" fill="#14472a"/><circle cx="38" cy="33" r="2.2" fill="#14472a"/><path d="M28 40q4 4 8 0" fill="none" stroke="#d9a35f" stroke-width="2.2" stroke-linecap="round"/></svg>'
      },
      rib: {
        title: "Punto elástico acanalado (Hebra trasera)",
        desc: "Al tomar solo la hebra trasera (BLO) creas canales flexibles que se adaptan sin apretar.",
        svg: '<svg viewBox="0 0 64 64" width="54" height="54"><rect x="8" y="12" width="48" height="40" rx="8" fill="#eef5f0" stroke="#14472a" stroke-width="2"/><path d="M18 14v36M27 14v36M37 14v36M46 14v36" stroke="#d9a35f" stroke-width="2.5" stroke-linecap="round"/></svg>'
      },
      hexagon: {
        title: "Hexágono geométrico de 6 vértices",
        desc: "Seis esquinas parejas que crecen desde el centro para piezas planas modernas.",
        svg: '<svg viewBox="0 0 64 64" width="54" height="54"><polygon points="32,7 54,19 54,45 32,57 10,45 10,19" fill="#eef5f0" stroke="#14472a" stroke-width="2"/><polygon points="32,17 45,24 45,40 32,47 19,40 19,24" fill="none" stroke="#d9a35f" stroke-width="2"/></svg>'
      }
    };
    const d = diagrams[type] || diagrams.spiral;
    return `${d.svg}<div><strong>${d.title}</strong><span>${d.desc}</span></div>`;
  }

  // NAVIGATION
  function switchTab(tab, updateHash = true) {
    currentTab = tab;
    document.querySelectorAll(".tab-view").forEach((v) => v.classList.toggle("active", v.id === `view-${tab}`));
    document.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (updateHash) history.replaceState(null, "", `#${tab}`);
  }

  // RENDER HOME
  function renderHome() {
    const doneMainCount = state.donePatterns.filter((id) => id.startsWith("p")).length;
    const doneRitCount = state.doneRituals.length;
    const activeCount = Object.values(state.rounds).filter((v) => v > 0).length;

    $("homeStatsStrip").innerHTML = `
      <div class="stat-pill"><strong>${doneMainCount}/100</strong><span>Patrones listos</span></div>
      <div class="stat-pill"><strong>${doneRitCount}/21</strong><span>Rituales hechos</span></div>
      <div class="stat-pill"><strong>${activeCount}</strong><span>En tus agujas</span></div>
    `;

    // Continue Banner
    const slot = $("continueBannerSlot");
    const last = state.lastOpened ? getProject(state.lastOpened) : PATTERNS[0];
    if (last) {
      const rVal = state.rounds[last.id] || 0;
      const rGoal = state.targets[last.id] || last.rounds;
      const label = state.lastOpened ? "Continuar donde lo dejaste" : "Recomendado para empezar hoy";
      slot.innerHTML = `
        <div class="continue-card">
          <div class="continue-left">
            <img src="${last.art}" alt="${esc(last.title)}" />
            <div>
              <small>${label}</small>
              <strong>${esc(last.title)}</strong>
              <span class="continue-meta">${esc(last.category)} · Vuelta ${rVal} de ${rGoal} · Aguja ${esc(last.hook)}</span>
            </div>
          </div>
          <button class="continue-btn" type="button" id="continueOpenBtn">${state.lastOpened ? "Retomar tejido →" : "Empezar ahora →"}</button>
        </div>
      `;
      $("continueOpenBtn").onclick = () => openPatternStudio(last.id);
    }

    // Stitch preview (8 core stitches including aum & pr right on Home)
    $("homeStitchPreview").innerHTML = STITCHES.slice(0, 8).map((s) => `
      <article class="stitch-mini-card" data-stitch="${esc(s.code)}">
        <div class="stitch-code-row">
          <span class="stitch-code">${esc(s.code)}</span>
          ${stitchSymbolSvg(s.symbol)}
        </div>
        <strong>${esc(s.name)}</strong>
        <span>${esc(s.short)}</span>
      </article>
    `).join("");

    $("homeStitchPreview").querySelectorAll(".stitch-mini-card").forEach((c) => {
      c.onclick = () => openGlossary(c.dataset.stitch);
    });
  }

  // RENDER 100 PATTERNS
  function renderPatternCategories() {
    const cats = ["Todas", ...new Set(PATTERNS.map((p) => p.category))];
    const wrap = $("patternCategoryPills");
    wrap.innerHTML = cats.map((cat) => {
      const count = cat === "Todas" ? PATTERNS.length : PATTERNS.filter((p) => p.category === cat).length;
      return `<button type="button" class="cat-pill ${patternCategory === cat ? "active" : ""}" data-cat="${esc(cat)}">${esc(cat)} (${count})</button>`;
    }).join("");
    wrap.querySelectorAll(".cat-pill").forEach((btn) => {
      btn.onclick = () => {
        patternCategory = btn.dataset.cat;
        renderPatternCategories();
        renderPatterns();
      };
    });
  }

  function patternCardHtml(p, prefix = "#") {
    const isDone = state.donePatterns.includes(p.id);
    const isFav = state.favorites.includes(p.id);
    const curRound = state.rounds[p.id] || 0;
    const goal = state.targets[p.id] || p.rounds;
    const badge = isDone ? `<span class="p-status-badge done">✓ Listo</span>` : (curRound > 0 ? `<span class="p-status-badge">Vuelta ${curRound}/${goal}</span>` : (isFav ? `<span class="p-status-badge">♥ Fav</span>` : ""));
    return `
      <article class="p-card" data-pid="${p.id}">
        <div class="p-card-media">
          <img src="${p.art}" alt="${esc(p.title)}" loading="lazy" />
          <span class="p-num">${prefix}${p.n}</span>
          ${badge}
        </div>
        <div class="p-card-body">
          <span class="p-cat">${esc(p.category)}</span>
          <h3>${esc(p.title)}</h3>
          <div class="p-meta-row">
            <span class="meta-tag">${esc(p.level)}</span>
            <span class="meta-tag">⏱ ${esc(p.time)}</span>
            <span class="meta-tag">🪝 ${esc(p.hook)}</span>
          </div>
          <div class="p-card-foot">
            <span>Abrir con voz y contador →</span>
            <span class="p-round-mini">${p.steps.length} pasos</span>
          </div>
        </div>
      </article>
    `;
  }

  function renderPatterns() {
    const q = patternQuery.trim().toLowerCase();
    const list = PATTERNS.filter((p) => {
      if (patternCategory !== "Todas" && p.category !== patternCategory) return false;
      if (patternQuickFilter === "fav" && !state.favorites.includes(p.id)) return false;
      if (patternQuickFilter === "done" && !state.donePatterns.includes(p.id)) return false;
      if (patternQuickFilter === "active" && !((state.rounds[p.id] || 0) > 0 || (state.checkedSteps[p.id] || []).length > 0)) return false;
      if (q) {
        const hay = `${p.title} ${p.category} ${p.yarn} ${p.intro} ${p.stitches.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    $("patternResultsMeta").textContent = `Mostrando ${list.length} de ${PATTERNS.length} patrones guiados`;
    const grid = $("patternGrid");
    if (!list.length) {
      grid.innerHTML = `<div class="panel-box" style="grid-column:1/-1;text-align:center;"><h3>No hay patrones con este filtro</h3><p class="panel-hint">Prueba otra palabra clave o vuelve a "Todos (100)".</p></div>`;
      return;
    }
    grid.innerHTML = list.map((p) => patternCardHtml(p, "Patrón #")).join("");
    grid.querySelectorAll(".p-card").forEach((c) => {
      c.onclick = () => openPatternStudio(c.dataset.pid);
    });
  }

  // RENDER 30 EXPRESS
  function renderExpress() {
    const cats = ["Todas", ...new Set(EXPRESS.map((e) => e.category))];
    const pills = $("expressCategoryPills");
    pills.innerHTML = cats.map((cat) => {
      const count = cat === "Todas" ? EXPRESS.length : EXPRESS.filter((e) => e.category === cat).length;
      return `<button type="button" class="cat-pill ${expressCategory === cat ? "active" : ""}" data-cat="${esc(cat)}">${esc(cat)} (${count})</button>`;
    }).join("");
    pills.querySelectorAll(".cat-pill").forEach((b) => {
      b.onclick = () => { expressCategory = b.dataset.cat; renderExpress(); };
    });

    const list = expressCategory === "Todas" ? EXPRESS : EXPRESS.filter((e) => e.category === expressCategory);
    const grid = $("expressGrid");
    grid.innerHTML = list.map((e) => patternCardHtml(e, "Express #")).join("");
    grid.querySelectorAll(".p-card").forEach((c) => {
      c.onclick = () => openPatternStudio(c.dataset.pid);
    });
  }

  // RENDER 21 RITUALS
  function renderRituals() {
    const doneCount = state.doneRituals.length;
    const pct = Math.round((doneCount / RITUALS.length) * 100);
    $("ritualProgressFill").style.width = `${pct}%`;
    $("ritualProgressLabel").textContent = `${doneCount} de ${RITUALS.length} rituales completados (${pct}%)`;

    const cats = ["Todas", ...new Set(RITUALS.map((r) => r.category))];
    const pills = $("ritualCategoryPills");
    pills.innerHTML = cats.map((cat) => `<button type="button" class="cat-pill ${ritualCategory === cat ? "active" : ""}" data-cat="${esc(cat)}">${esc(cat)}</button>`).join("");
    pills.querySelectorAll(".cat-pill").forEach((b) => {
      b.onclick = () => { ritualCategory = b.dataset.cat; renderRituals(); };
    });

    const list = ritualCategory === "Todas" ? RITUALS : RITUALS.filter((r) => r.category === ritualCategory);
    const grid = $("ritualGrid");
    grid.innerHTML = list.map((r) => {
      const done = state.doneRituals.includes(r.id);
      return `
        <article class="ritual-card ${done ? "completed" : ""}" data-rid="${r.id}">
          <div class="ritual-card-img">
            <img src="${r.art}" alt="${esc(r.title)}" loading="lazy" />
            <span class="p-num">Día ${r.n}</span>
            ${done ? '<span class="p-status-badge done">✓ Completado</span>' : `<span class="p-status-badge">${esc(r.duration)}</span>`}
          </div>
          <div class="ritual-card-body">
            <span class="p-cat">${esc(r.category)}</span>
            <h3>${esc(r.title)}</h3>
            <p>${esc(r.stitchFocus)} · Respiración ${r.breath.inhale}-${r.breath.hold}-${r.breath.exhale}</p>
            <div class="p-card-foot">
              <span>${done ? "Volver a practicar →" : "Abrir ritual guiado →"}</span>
              <span class="p-round-mini">🌿 ${esc(r.duration)}</span>
            </div>
          </div>
        </article>
      `;
    }).join("");
    grid.querySelectorAll(".ritual-card").forEach((c) => {
      c.onclick = () => openRitualModal(c.dataset.rid);
    });
  }

  // RENDER 12 COST SHEETS + CALCULATOR
  function renderCostSheets() {
    const cats = ["Todas", ...new Set(COSTS.map((c) => c.category))];
    const pills = $("costCategoryPills");
    pills.innerHTML = cats.map((cat) => `<button type="button" class="cat-pill ${costCategory === cat ? "active" : ""}" data-cat="${esc(cat)}">${esc(cat)}</button>`).join("");
    pills.querySelectorAll(".cat-pill").forEach((b) => {
      b.onclick = () => { costCategory = b.dataset.cat; renderCostSheets(); };
    });

    const list = costCategory === "Todas" ? COSTS : COSTS.filter((c) => c.category === costCategory);
    const grid = $("costGrid");
    grid.innerHTML = list.map((c) => `
      <article class="p-card" data-cid="${c.id}">
        <div class="p-card-media">
          <img src="${c.art}" alt="${esc(c.title)}" loading="lazy" />
          <span class="p-num">Ficha #${c.n}</span>
          <span class="p-status-badge">${esc(c.example.totalMaterials)}</span>
        </div>
        <div class="p-card-body">
          <span class="p-cat">${esc(c.category)}</span>
          <h3>${esc(c.title)}</h3>
          <p style="font-size:0.84rem;color:var(--ink-muted);margin-bottom:12px;">${esc(c.summary)}</p>
          <div class="p-card-foot">
            <span>Ver ejemplo y lista →</span>
            <span class="p-round-mini">📐 Práctica</span>
          </div>
        </div>
      </article>
    `).join("");
    grid.querySelectorAll(".p-card").forEach((el) => {
      el.onclick = () => openCostModal(el.dataset.cid);
    });
  }

  function formatMoney(val) {
    const cur = state.currency || "USD $";
    const num = Number.isFinite(val) ? val : 0;
    return `${cur}${num.toFixed(2)}`;
  }

  function updateCalculator() {
    const skeins = Math.max(0, parseFloat($("calcSkeins").value) || 0);
    const price = Math.max(0, parseFloat($("calcSkeinPrice").value) || 0);
    const extras = Math.max(0, parseFloat($("calcExtras").value) || 0);
    const pack = Math.max(0, parseFloat($("calcPack").value) || 0);
    const hours = Math.max(0, parseFloat($("calcHours").value) || 0);
    const rate = Math.max(0, parseFloat($("calcHourRate").value) || 0);

    const yarnTotal = skeins * price;
    const extrasTotal = extras + pack;
    const materialsTotal = yarnTotal + extrasTotal;
    const timeTotal = hours * rate;
    const grandTotal = materialsTotal + timeTotal;

    $("calcMaterialsTotal").textContent = formatMoney(materialsTotal);
    $("calcFullNote").textContent = rate > 0
      ? `Con tu referencia de tiempo (${hours} h × ${formatMoney(rate)}): ${formatMoney(grandTotal)}`
      : "Sin valor de hora sumado (modo presupuesto de hobby o regalo)";

    $("bdYarn").textContent = formatMoney(yarnTotal);
    $("bdExtras").textContent = formatMoney(extrasTotal);
    $("bdHoursTxt").textContent = `${hours} h`;
    $("bdTime").textContent = formatMoney(timeTotal);
    $("bdGrand").textContent = formatMoney(grandTotal);

    const denom = grandTotal > 0 ? grandTotal : 1;
    $("barYarn").style.width = `${(yarnTotal / denom) * 100}%`;
    $("barExtra").style.width = `${(extrasTotal / denom) * 100}%`;
    $("barTime").style.width = `${(timeTotal / denom) * 100}%`;
  }

  function renderSavedCalcs() {
    const wrap = $("savedCalcsWrap");
    if (!state.savedCalcs.length) {
      wrap.innerHTML = "";
      return;
    }
    wrap.innerHTML = `
      <strong style="font-size:0.86rem;color:var(--forest);">Tus cálculos guardados (${state.savedCalcs.length})</strong>
      <div class="saved-calcs-list">
        ${state.savedCalcs.map((c, idx) => `
          <div class="saved-calc-item">
            <div>
              <strong>${esc(c.name)}</strong>
              <small>Materiales: ${esc(c.materials)} · Total: ${esc(c.grand)}</small>
            </div>
            <button type="button" class="mini-reset" data-delcalc="${idx}" aria-label="Eliminar cálculo">✕</button>
          </div>
        `).join("")}
      </div>
    `;
    wrap.querySelectorAll("[data-delcalc]").forEach((btn) => {
      btn.onclick = () => {
        state.savedCalcs.splice(Number(btn.dataset.delcalc), 1);
        saveState();
        renderSavedCalcs();
      };
    });
  }

  // PATTERN STUDIO (100 Main + 30 Express)
  function openPatternStudio(id) {
    const p = getProject(id);
    if (!p) return;
    stopSpeech();
    activeProject = p;
    state.lastOpened = p.id;
    saveState();

    // First unchecked step becomes initial voice step
    const checked = state.checkedSteps[p.id] || [];
    const firstUnchecked = p.steps.findIndex((_, i) => !checked.includes(i));
    voiceStepIdx = firstUnchecked >= 0 ? firstUnchecked : 0;

    $("studioCat").textContent = `${p.id.startsWith("e") ? "Express" : "Patrón"} #${p.n} · ${p.category}`;
    $("studioMiniTitle").textContent = p.title;
    $("studioArtImg").src = p.art;
    $("studioArtImg").alt = p.title;
    $("studioLevel").textContent = p.level;
    $("studioTitle").textContent = p.title;
    $("studioIntro").textContent = p.intro;

    $("studioSpecs").innerHTML = `
      <div class="spec-item"><small>Tiempo estimado</small><strong>${esc(p.time)}</strong></div>
      <div class="spec-item"><small>Aguja sugerida</small><strong>${esc(p.hook)}</strong></div>
      <div class="spec-item"><small>Hilo / material</small><strong>${esc(p.yarn)}</strong></div>
      <div class="spec-item"><small>Medida aproximada</small><strong>${esc(p.size)}</strong></div>
    `;
    $("studioDiagramBox").innerHTML = constructionDiagram(p.diagram);

    // Fav & Done buttons
    const updateHeaderBtns = () => {
      const isFav = state.favorites.includes(p.id);
      const isDone = state.donePatterns.includes(p.id);
      $("studioFavBtn").classList.toggle("fav-on", isFav);
      $("studioFavBtn").textContent = isFav ? "♥" : "♡";
      $("studioDoneBtn").classList.toggle("is-done", isDone);
      $("studioDoneBtn").textContent = isDone ? "✓ Terminado" : "Marcar terminado";
    };
    updateHeaderBtns();

    $("studioFavBtn").onclick = () => {
      const idx = state.favorites.indexOf(p.id);
      if (idx >= 0) state.favorites.splice(idx, 1);
      else state.favorites.push(p.id);
      saveState();
      updateHeaderBtns();
      renderPatterns();
      showToast(idx >= 0 ? "Quitado de favoritos" : "Guardado en favoritos ♥");
    };

    $("studioDoneBtn").onclick = () => {
      const idx = state.donePatterns.indexOf(p.id);
      if (idx >= 0) state.donePatterns.splice(idx, 1);
      else state.donePatterns.push(p.id);
      saveState();
      updateHeaderBtns();
      renderHome();
      renderPatterns();
      renderExpress();
      showToast(idx >= 0 ? "Marcado nuevamente en curso" : "¡Patrón terminado! Qué bien se siente 🧶");
    };

    // Counter
    renderStudioCounter();

    // Materials checklist
    const checkedMats = state.checkedMats[p.id] || [];
    $("studioMaterials").innerHTML = p.materials.map((m, idx) => {
      const isC = checkedMats.includes(idx);
      return `<li class="${isC ? "checked" : ""}" data-midx="${idx}"><input type="checkbox" ${isC ? "checked" : ""} /><span>${esc(m)}</span></li>`;
    }).join("");
    $("studioMaterials").querySelectorAll("li").forEach((li) => {
      li.onclick = (ev) => {
        const idx = Number(li.dataset.midx);
        const cb = li.querySelector("input");
        if (ev.target !== cb) cb.checked = !cb.checked;
        const arr = new Set(state.checkedMats[p.id] || []);
        if (cb.checked) arr.add(idx); else arr.delete(idx);
        state.checkedMats[p.id] = [...arr];
        li.classList.toggle("checked", cb.checked);
        saveState();
      };
    });

    // Stitches chips
    $("studioStitches").innerHTML = p.stitches.map((code) => {
      const found = STITCHES.find((s) => s.code === code);
      const label = found ? `${found.code} · ${found.name}` : code;
      return `<button type="button" class="stitch-chip" data-scode="${esc(code)}">${esc(label)}</button>`;
    }).join("");
    $("studioStitches").querySelectorAll(".stitch-chip").forEach((b) => {
      b.onclick = () => openGlossary(b.dataset.scode);
    });

    $("studioCalmTip").innerHTML = `<strong>🌿 Consejo sin estrés</strong>${esc(p.calmTip)}`;

    // Steps
    renderStudioSteps();

    // Notes
    $("studioNotes").value = state.notes[p.id] || "";
    $("studioNotes").oninput = () => {
      state.notes[p.id] = $("studioNotes").value;
      saveState();
    };

    // Voice UI
    updateVoiceControlsUi();

    $("patternModal").hidden = false;
    $("patternModal").setAttribute("aria-hidden", "false");
    $("studioScroll").scrollTop = 0;
    document.body.style.overflow = "hidden";
    renderHome();
  }

  function closePatternStudio() {
    stopSpeech();
    $("patternModal").hidden = true;
    $("patternModal").setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    activeProject = null;
    renderHome();
    renderPatterns();
    renderExpress();
  }

  function renderStudioCounter() {
    if (!activeProject) return;
    const pid = activeProject.id;
    const val = state.rounds[pid] || 0;
    const goal = state.targets[pid] || activeProject.rounds;
    const pct = Math.min(100, Math.round((val / Math.max(1, goal)) * 100));
    $("counterValue").textContent = String(val);
    $("counterGoal").textContent = String(goal);
    $("counterProgressFill").style.width = `${pct}%`;
  }

  function renderStudioSteps() {
    if (!activeProject) return;
    const pid = activeProject.id;
    const checked = state.checkedSteps[pid] || [];
    $("studioStepsProgress").textContent = `${checked.length} / ${activeProject.steps.length} pasos`;

    $("studioSteps").innerHTML = activeProject.steps.map((s, idx) => {
      const done = checked.includes(idx);
      const speakingHere = isSpeaking && voiceStepIdx === idx;
      return `
        <li class="step-row ${done ? "done" : ""} ${speakingHere ? "speaking-now" : ""}" data-sidx="${idx}">
          <input type="checkbox" class="step-check" ${done ? "checked" : ""} aria-label="Marcar paso ${idx + 1}" />
          <div class="step-content">
            <span class="step-label">Paso ${idx + 1} · ${esc(s.label)}</span>
            <p class="step-text">${esc(s.text)}</p>
          </div>
          <button type="button" class="step-voice-mini" data-speakidx="${idx}" title="Escuchar este paso">🔊</button>
        </li>
      `;
    }).join("");

    $("studioSteps").querySelectorAll(".step-check").forEach((cb) => {
      cb.onchange = () => {
        const idx = Number(cb.closest(".step-row").dataset.sidx);
        const set = new Set(state.checkedSteps[pid] || []);
        if (cb.checked) set.add(idx); else set.delete(idx);
        state.checkedSteps[pid] = [...set];
        saveState();
        renderStudioSteps();
      };
    });

    $("studioSteps").querySelectorAll(".step-voice-mini").forEach((btn) => {
      btn.onclick = () => {
        voiceStepIdx = Number(btn.dataset.speakidx);
        speakCurrentStep(true);
      };
    });
  }

  // WEB SPEECH API — MODO VOZ EN ESPAÑOL
  function loadSpanishVoices() {
    if (!("speechSynthesis" in window)) return;
    const all = window.speechSynthesis.getVoices() || [];
    const spanish = all.filter((v) => /^es\b/i.test(v.lang));
    availableVoices = spanish.length ? spanish : all;

    const picker = $("voicePicker");
    if (!picker) return;
    if (!availableVoices.length) {
      picker.innerHTML = `<option value="">Voz del sistema (es)</option>`;
      return;
    }
    picker.innerHTML = availableVoices.map((v) => `<option value="${esc(v.name)}">${esc(v.name.slice(0, 26))} (${esc(v.lang)})</option>`).join("");
    if (state.voiceName && availableVoices.some((v) => v.name === state.voiceName)) {
      picker.value = state.voiceName;
    } else {
      const preferred = availableVoices.find((v) => /es-(MX|ES|US|419)/i.test(v.lang)) || availableVoices[0];
      if (preferred) {
        state.voiceName = preferred.name;
        picker.value = preferred.name;
      }
    }
  }

  function speakText(text, { rate, onEnd, onStart, onError } = {}) {
    if (!("speechSynthesis" in window)) {
      showToast("Tu navegador no soporta voz integrada. Prueba en Chrome o Safari.");
      if (onError) onError();
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "es-MX";
    u.rate = rate || state.voiceRate || 0.9;
    const picked = availableVoices.find((v) => v.name === state.voiceName) || availableVoices.find((v) => /^es/i.test(v.lang));
    if (picked) {
      u.voice = picked;
      u.lang = picked.lang;
    }
    u.onstart = () => { if (onStart) onStart(); };
    u.onend = () => { if (onEnd) onEnd(); };
    u.onerror = () => { if (onError) onError(); };
    window.speechSynthesis.speak(u);
  }

  function stopSpeech() {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    isSpeaking = false;
    updateVoiceControlsUi();
    if (activeProject) renderStudioSteps();
  }

  function updateVoiceControlsUi() {
    const playBtn = $("voicePlayBtn");
    const status = $("voiceStatusText");
    if (!playBtn || !status) return;
    const total = activeProject ? activeProject.steps.length : 1;
    const num = Math.min(total, voiceStepIdx + 1);
    playBtn.classList.toggle("speaking", isSpeaking);
    playBtn.innerHTML = isSpeaking ? `⏸ Pausar lectura (paso ${num})` : `▶ Escuchar paso <span id="voiceStepIdx">${num}</span>`;
    status.textContent = isSpeaking
      ? `Leyendo paso ${num} de ${total} · Sigue tejiendo sin mirar`
      : `Listo en paso ${num} de ${total} · Manos libres`;
  }

  function speakCurrentStep(forcePlay = false) {
    if (!activeProject) return;
    if (isSpeaking && !forcePlay) {
      stopSpeech();
      return;
    }
    const step = activeProject.steps[voiceStepIdx];
    if (!step) return;
    const spoken = `Paso ${voiceStepIdx + 1}. ${step.label}. ${step.text}`;
    isSpeaking = true;
    updateVoiceControlsUi();
    renderStudioSteps();

    const rowEl = document.querySelector(`.step-row[data-sidx="${voiceStepIdx}"]`);
    if (rowEl) rowEl.scrollIntoView({ behavior: "smooth", block: "nearest" });

    speakText(spoken, {
      rate: state.voiceRate,
      onEnd: () => {
        if (!isSpeaking || !activeProject) return;
        if (state.voiceAutoNext && voiceStepIdx < activeProject.steps.length - 1) {
          voiceStepIdx += 1;
          setTimeout(() => {
            if (isSpeaking && activeProject) speakCurrentStep(true);
          }, 1400);
        } else {
          isSpeaking = false;
          updateVoiceControlsUi();
          renderStudioSteps();
          showToast("Lectura completada. ¡Buen trabajo!");
        }
      },
      onError: () => {
        isSpeaking = false;
        updateVoiceControlsUi();
        renderStudioSteps();
      }
    });
  }

  // RITUAL MODAL + BREATHING TIMER
  function stopBreathTimer() {
    clearInterval(breathTimer);
    breathTimer = null;
    const c = $("breathCircle");
    if (c) c.className = "breath-circle";
    if ($("breathToggleBtn")) $("breathToggleBtn").textContent = "▶ Iniciar respiración guiada";
  }

  function openRitualModal(rid) {
    const r = RITUALS.find((x) => x.id === rid);
    if (!r) return;
    stopSpeech();
    stopBreathTimer();
    activeRitual = r;

    $("ritualModalDay").textContent = `Día ${r.n} de 21 · ${r.category}`;
    $("ritualModalImg").src = r.art;
    $("ritualModalImg").alt = r.title;
    $("ritualModalTitle").textContent = r.title;
    $("ritualModalMeta").innerHTML = `
      <span class="meta-tag">⏱ ${esc(r.duration)}</span>
      <span class="meta-tag">🧶 ${esc(r.stitchFocus)}</span>
      <span class="meta-tag">🌬 Ritmo ${r.breath.inhale}-${r.breath.hold}-${r.breath.exhale}</span>
    `;
    $("breathPatternTitle").textContent = `Respiración suave ${r.breath.inhale} · ${r.breath.hold} · ${r.breath.exhale}`;
    $("ritualPostureText").textContent = r.posture;
    $("breathPhase").textContent = "Respira";
    $("breathCount").textContent = String(r.breath.inhale);
    $("ritualModalSteps").innerHTML = r.steps.map((s) => `<li>${esc(s)}</li>`).join("");
    $("ritualModalClosing").textContent = `“${r.closingNote}”`;

    const updateDoneBtn = () => {
      const done = state.doneRituals.includes(r.id);
      $("ritualCompleteBtn").textContent = done ? "✓ Ritual completado (tocar para desmarcar)" : "Marcar ritual de hoy como completado";
    };
    updateDoneBtn();

    $("ritualCompleteBtn").onclick = () => {
      const idx = state.doneRituals.indexOf(r.id);
      if (idx >= 0) state.doneRituals.splice(idx, 1);
      else state.doneRituals.push(r.id);
      saveState();
      updateDoneBtn();
      renderRituals();
      renderHome();
      showToast(idx >= 0 ? "Ritual desmarcado" : `¡Día ${r.n} completado con calma! 🌿`);
    };

    $("breathToggleBtn").onclick = () => {
      if (breathTimer) { stopBreathTimer(); return; }
      const phases = [
        { name: "Inhala", sec: r.breath.inhale, cls: "inhale" },
        { name: "Sostén", sec: r.breath.hold, cls: "hold" },
        { name: "Exhala", sec: r.breath.exhale, cls: "exhale" }
      ];
      let pIdx = 0;
      let left = phases[0].sec;
      const circle = $("breathCircle");
      const paint = () => {
        $("breathPhase").textContent = phases[pIdx].name;
        $("breathCount").textContent = String(left);
        circle.className = `breath-circle ${phases[pIdx].cls}`;
      };
      paint();
      $("breathToggleBtn").textContent = "⏸ Pausar respiración";
      breathTimer = setInterval(() => {
        left -= 1;
        if (left <= 0) {
          pIdx = (pIdx + 1) % phases.length;
          left = phases[pIdx].sec;
        }
        paint();
      }, 1000);
    };

    $("ritualVoiceBtn").onclick = () => {
      const text = `Día ${r.n}. ${r.title}. ${r.posture}. ${r.steps.join(" ")} ${r.closingNote}`;
      speakText(text, { rate: 0.85 });
      showToast("Escuchando ritual en voz pausada 🔊");
    };

    $("ritualModal").hidden = false;
    $("ritualModal").setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  function closeRitualModal() {
    stopBreathTimer();
    stopSpeech();
    $("ritualModal").hidden = true;
    $("ritualModal").setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    activeRitual = null;
  }

  // COST MODAL
  function openCostModal(cid) {
    const c = COSTS.find((x) => x.id === cid);
    if (!c) return;
    $("costModalCat").textContent = `Ficha #${c.n} · ${c.category}`;
    $("costModalImg").src = c.art;
    $("costModalImg").alt = c.title;
    $("costModalTitle").textContent = c.title;
    $("costModalSummary").textContent = c.summary;
    $("costModalFormula").textContent = c.formula;
    $("costModalExample").innerHTML = `
      <h4>Ejemplo práctico: ${esc(c.example.piece)}</h4>
      <div><strong>Hilo:</strong> ${esc(c.example.yarn)}</div>
      <div><strong>Extras:</strong> ${esc(c.example.extras)} · <strong>Tiempo:</strong> ${esc(c.example.hours)}</div>
      <div style="margin-top:6px;color:var(--forest);"><strong>Referencia materiales: ${esc(c.example.totalMaterials)}</strong></div>
      <div style="margin-top:4px;color:var(--ink-muted);font-size:0.83rem;">${esc(c.example.note)}</div>
    `;
    $("costModalChecklist").innerHTML = c.checklist.map((item) => `<li>${esc(item)}</li>`).join("");
    $("costModalTip").innerHTML = `<strong>💡 Detalle útil</strong>${esc(c.tip)}`;

    $("costModal").hidden = false;
    $("costModal").setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  function closeCostModal() {
    $("costModal").hidden = true;
    $("costModal").setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  // GLOSSARY MODAL
  function openGlossary(highlightCode = "") {
    $("glossaryGrid").innerHTML = STITCHES.map((s) => `
      <article class="gloss-item ${s.code === highlightCode ? "highlight" : ""}" id="gloss-${esc(s.code)}">
        <div class="gloss-head">
          <span class="stitch-code">${esc(s.code)}</span>
          ${stitchSymbolSvg(s.symbol)}
        </div>
        <h4>${esc(s.name)}</h4>
        <div class="gloss-short">${esc(s.short)}</div>
        <p>${esc(s.how)}</p>
      </article>
    `).join("");

    $("glossaryModal").hidden = false;
    $("glossaryModal").setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    if (highlightCode) {
      const el = document.getElementById(`gloss-${highlightCode}`);
      if (el) setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
    }
  }

  function closeGlossary() {
    $("glossaryModal").hidden = true;
    $("glossaryModal").setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  // MICRO-ONBOARDING (3 Interactive Steps -> Aha! moment in <2 min)
  function renderOnboardingStep() {
    const dots = $("onbDots").querySelectorAll("span");
    dots.forEach((d, i) => d.classList.toggle("active", i <= onbStep));
    $("onbStepLabel").textContent = `Paso ${onbStep + 1} de 3 · Tu primera pausa`;
    $("onbPrevBtn").hidden = onbStep === 0;
    $("onbNextBtn").textContent = onbStep === 2 ? "¡Empezar a tejer! 🧶" : "Siguiente →";

    const body = $("onbBody");
    if (onbStep === 0) {
      body.innerHTML = `
        <h3 id="onbTitle">1. Elige un patrón según tu ánimo de hoy</h3>
        <p>Tienes <strong>100 patrones paso a paso</strong> en 8 categorías + <strong>30 piezas express de 20 minutos</strong>. Nada para imprimir: todo se abre aquí y se guarda solo.</p>
        <div class="onb-demo-box" style="display:flex;align-items:center;gap:14px;">
          <img src="assets/art/p001.jpg" alt="Posavasos de punto bajo en espiral" style="width:92px;height:70px;object-fit:cover;border-radius:10px;flex-shrink:0;" />
          <div>
            <strong style="color:var(--forest);display:block;">Sugerencia para estrenar hoy:</strong>
            <span style="font-size:0.86rem;color:var(--ink-muted);">Posavasos de punto bajo en espiral · 25 min · 6 vueltas.</span>
          </div>
        </div>
      `;
    } else if (onbStep === 1) {
      body.innerHTML = `
        <h3 id="onbTitle">2. Prueba el Contador de Vueltas</h3>
        <p>Olvídate de perder la cuenta si alguien te habla. Toca el botón <strong>+</strong> aquí abajo para sentir lo cómodo que es sumar una vuelta sin soltar tu labor:</p>
        <div class="onb-demo-box" style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
          <div>
            <small style="font-size:0.74rem;text-transform:uppercase;color:var(--sage);font-weight:800;">Prueba rápida</small>
            <strong style="display:block;font-family:var(--serif);font-size:2rem;color:var(--forest);line-height:1.1;" id="onbCounterNum">Vuelta ${onbDemoCount}</strong>
            <span style="font-size:0.8rem;color:var(--ink-muted);">Cada patrón guarda su propia cuenta automáticamente.</span>
          </div>
          <button type="button" class="cnt-btn plus" id="onbPlusBtn" aria-label="Probar contador">+1</button>
        </div>
      `;
      $("onbPlusBtn").onclick = () => {
        onbDemoCount += 1;
        $("onbCounterNum").textContent = `Vuelta ${onbDemoCount}`;
        if (navigator.vibrate) navigator.vibrate(12);
        if (onbDemoCount === 1) showToast("¡Así de simple! Tu cuenta nunca se pierde.");
      };
    } else {
      body.innerHTML = `
        <h3 id="onbTitle">3. Activa el Modo Voz en español</h3>
        <p>Toca el botón para escuchar cómo Crocheteca te lee cada paso en voz alta mientras tú solo tejes sin mirar la pantalla:</p>
        <div class="onb-demo-box" style="text-align:center;">
          <button type="button" class="btn-primary" id="onbTestVoiceBtn">🔊 Escuchar demostración ahora</button>
          <p style="font-size:0.8rem;color:var(--ink-muted);margin:10px 0 0;">“Vuelta 1: forma un anillo mágico y teje 6 puntos bajos con calma. Tira suavemente de la hebra para cerrar.”</p>
        </div>
      `;
      $("onbTestVoiceBtn").onclick = () => {
        speakText("Hola, bienvenida a Crocheteca. Vuelta uno: forma un anillo mágico y teje seis puntos bajos con calma. Tú solo teje, yo llevo el paso.", { rate: 0.9 });
        showToast("Modo Voz activo en español 🔊");
      };
    }
  }

  function openOnboarding() {
    onbStep = 0;
    onbDemoCount = 0;
    renderOnboardingStep();
    $("onboardingModal").hidden = false;
    $("onboardingModal").setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  function closeOnboarding(openStarter = false) {
    stopSpeech();
    state.onboardingSeen = true;
    saveState();
    $("onboardingModal").hidden = true;
    $("onboardingModal").setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    if (openStarter) openPatternStudio("p1");
  }

  // SOPORTE RÁPIDO MODAL
  function openSupportModal() {
    $("supportCopyToast").hidden = true;
    $("supportModal").hidden = false;
    $("supportModal").setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  function closeSupportModal() {
    $("supportModal").hidden = true;
    $("supportModal").setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  // INIT & EVENTS
  function init() {
    // Nav tabs
    document.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.onclick = () => switchTab(btn.dataset.tab);
    });
    $("brandHome").onclick = () => switchTab("inicio");
    document.querySelectorAll("[data-open-tab]").forEach((card) => {
      card.onclick = () => switchTab(card.dataset.openTab);
    });

    // Hero buttons
    $("heroStartBtn").onclick = () => switchTab("patrones");
    $("heroVoiceDemoBtn").onclick = () => {
      speakText("Bienvenida a Crocheteca. Elige un patrón, marca tus vueltas y disfruta tejer sin estrés, paso a paso y a tu ritmo.", { rate: 0.9 });
      showToast("Reproduciendo demostración del Modo Voz 🔊");
    };
    $("homeAllStitchesBtn").onclick = () => openGlossary();

    // Header & Footer Utility Modals
    $("openGlossaryTop").onclick = () => openGlossary();
    $("openGlossaryFooter").onclick = () => openGlossary();
    $("openGuideTop").onclick = () => openOnboarding();
    $("openGuideFooter").onclick = () => openOnboarding();
    $("openSupportTop").onclick = () => openSupportModal();
    $("openSupportFooter").onclick = () => openSupportModal();

    // Pattern filters
    $("patternSearch").oninput = (e) => {
      patternQuery = e.target.value;
      renderPatterns();
    };
    document.querySelectorAll("[data-pfilter]").forEach((btn) => {
      btn.onclick = () => {
        patternQuickFilter = btn.dataset.pfilter;
        document.querySelectorAll("[data-pfilter]").forEach((b) => b.classList.toggle("active", b === btn));
        renderPatterns();
      };
    });

    // Studio controls
    $("closePatternModal").onclick = closePatternStudio;
    $("patternModal").onclick = (e) => { if (e.target === $("patternModal")) closePatternStudio(); };

    $("counterPlusBtn").onclick = () => {
      if (!activeProject) return;
      const pid = activeProject.id;
      state.rounds[pid] = (state.rounds[pid] || 0) + 1;
      saveState();
      renderStudioCounter();
      if (navigator.vibrate) navigator.vibrate(12);
      const goal = state.targets[pid] || activeProject.rounds;
      if (state.rounds[pid] === goal) showToast(`¡Meta de ${goal} vueltas alcanzada! ✨`);
    };

    $("counterMinusBtn").onclick = () => {
      if (!activeProject) return;
      const pid = activeProject.id;
      state.rounds[pid] = Math.max(0, (state.rounds[pid] || 0) - 1);
      saveState();
      renderStudioCounter();
    };

    $("counterResetBtn").onclick = () => {
      if (!activeProject) return;
      state.rounds[activeProject.id] = 0;
      saveState();
      renderStudioCounter();
      showToast("Contador reiniciado a 0");
    };

    $("counterGoalBtn").onclick = () => {
      if (!activeProject) return;
      const current = state.targets[activeProject.id] || activeProject.rounds;
      const raw = prompt("¿Cuántas vueltas deseas fijar como meta para este patrón?", String(current));
      const num = parseInt(raw, 10);
      if (Number.isFinite(num) && num > 0 && num <= 999) {
        state.targets[activeProject.id] = num;
        saveState();
        renderStudioCounter();
        showToast(`Meta actualizada a ${num} vueltas`);
      }
    };

    // Voice controls
    $("voiceRateSelect").value = String(state.voiceRate || 0.9);
    $("voiceRateSelect").onchange = (e) => {
      state.voiceRate = parseFloat(e.target.value) || 0.9;
      saveState();
      if (isSpeaking) speakCurrentStep(true);
    };
    $("voiceAutoNext").checked = Boolean(state.voiceAutoNext);
    $("voiceAutoNext").onchange = (e) => {
      state.voiceAutoNext = e.target.checked;
      saveState();
    };
    $("voicePicker").onchange = (e) => {
      state.voiceName = e.target.value;
      saveState();
      if (isSpeaking) speakCurrentStep(true);
    };
    $("voicePlayBtn").onclick = () => speakCurrentStep(false);
    $("voicePrevBtn").onclick = () => {
      if (!activeProject) return;
      voiceStepIdx = Math.max(0, voiceStepIdx - 1);
      speakCurrentStep(true);
    };
    $("voiceNextBtn").onclick = () => {
      if (!activeProject) return;
      voiceStepIdx = Math.min(activeProject.steps.length - 1, voiceStepIdx + 1);
      speakCurrentStep(true);
    };

    if ("speechSynthesis" in window) {
      loadSpanishVoices();
      window.speechSynthesis.onvoiceschanged = loadSpanishVoices;
    }

    // Ritual & Cost & Glossary & Support modals
    $("closeRitualModal").onclick = closeRitualModal;
    $("ritualModal").onclick = (e) => { if (e.target === $("ritualModal")) closeRitualModal(); };

    $("closeCostModal").onclick = closeCostModal;
    $("costModal").onclick = (e) => { if (e.target === $("costModal")) closeCostModal(); };

    $("closeGlossaryModal").onclick = closeGlossary;
    $("glossaryModal").onclick = (e) => { if (e.target === $("glossaryModal")) closeGlossary(); };

    $("closeSupportModal").onclick = closeSupportModal;
    $("supportModal").onclick = (e) => { if (e.target === $("supportModal")) closeSupportModal(); };
    $("copySupportMsgBtn").onclick = () => {
      const txt = $("supportDraft").value;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(() => { $("supportCopyToast").hidden = false; });
      } else {
        $("supportDraft").select();
        document.execCommand("copy");
        $("supportCopyToast").hidden = false;
      }
    };

    // Onboarding controls
    $("skipOnboardingBtn").onclick = () => closeOnboarding(false);
    $("onbSkipLink").onclick = () => closeOnboarding(false);
    $("onbPrevBtn").onclick = () => { if (onbStep > 0) { onbStep -= 1; renderOnboardingStep(); } };
    $("onbNextBtn").onclick = () => {
      if (onbStep < 2) { onbStep += 1; renderOnboardingStep(); }
      else closeOnboarding(true);
    };
    $("onboardingModal").onclick = (e) => { if (e.target === $("onboardingModal")) closeOnboarding(false); };

    // Calculator
    $("calcCurrency").value = state.currency || "USD $";
    $("calcCurrency").onchange = (e) => {
      state.currency = e.target.value;
      saveState();
      updateCalculator();
    };
    ["calcName", "calcSkeins", "calcSkeinPrice", "calcExtras", "calcPack", "calcHours", "calcHourRate"].forEach((id) => {
      $(id).addEventListener("input", updateCalculator);
    });
    document.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.onclick = () => {
        const p = btn.dataset.preset;
        if (p === "small") {
          $("calcName").value = "Set de 4 posavasos / llavero";
          $("calcSkeins").value = "0.8"; $("calcSkeinPrice").value = "4.00";
          $("calcExtras").value = "0.60"; $("calcPack").value = "0.50";
          $("calcHours").value = "1.5"; $("calcHourRate").value = "0";
        } else if (p === "amigurumi") {
          $("calcName").value = "Osito amigurumi sentado";
          $("calcSkeins").value = "1.2"; $("calcSkeinPrice").value = "4.50";
          $("calcExtras").value = "1.80"; $("calcPack").value = "0.70";
          $("calcHours").value = "4"; $("calcHourRate").value = "0";
        } else {
          $("calcName").value = "Manta granny de sofá";
          $("calcSkeins").value = "7"; $("calcSkeinPrice").value = "4.20";
          $("calcExtras").value = "0"; $("calcPack").value = "0";
          $("calcHours").value = "12"; $("calcHourRate").value = "0";
        }
        updateCalculator();
      };
    });
    $("saveCalcBtn").onclick = () => {
      const name = $("calcName").value.trim() || "Proyecto de croché";
      state.savedCalcs.unshift({
        name,
        materials: $("calcMaterialsTotal").textContent,
        grand: $("bdGrand").textContent
      });
      if (state.savedCalcs.length > 12) state.savedCalcs.pop();
      saveState();
      renderSavedCalcs();
      showToast("Cálculo guardado en tu navegador ✓");
    };

    // ESC closes active modal
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (!$("glossaryModal").hidden) closeGlossary();
      else if (!$("supportModal").hidden) closeSupportModal();
      else if (!$("onboardingModal").hidden) closeOnboarding(false);
      else if (!$("ritualModal").hidden) closeRitualModal();
      else if (!$("costModal").hidden) closeCostModal();
      else if (!$("patternModal").hidden) closePatternStudio();
    });

    // Initial renders
    renderHome();
    renderPatternCategories();
    renderPatterns();
    renderRituals();
    renderCostSheets();
    renderExpress();
    updateCalculator();
    renderSavedCalcs();

    // Handle deep links (#patrones, #rituales, #costos, #express, #patron/1, #ritual/1, #soporte, #glosario)
    const hash = location.hash.replace(/^#/, "");
    if (["inicio", "patrones", "rituales", "costos", "express"].includes(hash)) {
      switchTab(hash, false);
    } else if (["soporte", "ayuda", "openSupportFooter"].includes(hash)) {
      openSupportModal();
    } else if (["glosario", "puntos"].includes(hash)) {
      openGlossary();
    } else if (hash.startsWith("patron/")) {
      const num = hash.split("/")[1];
      switchTab("patrones", false);
      openPatternStudio(`p${num}`);
    } else if (hash.startsWith("express/")) {
      const num = hash.split("/")[1];
      switchTab("express", false);
      openPatternStudio(`e${num}`);
    } else if (hash.startsWith("ritual/")) {
      const num = hash.split("/")[1];
      switchTab("rituales", false);
      openRitualModal(`r${num}`);
    } else if (!state.onboardingSeen) {
      setTimeout(() => openOnboarding(), 450);
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
