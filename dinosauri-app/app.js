(() => {
  "use strict";

  const ERA_LABELS = { giurassico: "🌴 Giurassico", cretaceo: "☄️ Cretaceo", triassico: "🌋 Triassico" };
  const ERA_ORDER = { triassico: 0, giurassico: 1, cretaceo: 2 };
  const DIET_LABELS = { carnivoro: "🥩 Carnivoro", erbivoro: "🌿 Erbivoro", onnivoro: "🍽️ Onnivoro" };
  const MAX_LENGTH = Math.max(...DINOSAURS.map((d) => d.lengthM));
  const LS_KEY = "dinopedia-favs";

  const state = { search: "", era: "all", diet: "all", sort: "name", favOnly: false };
  const favorites = new Set(JSON.parse(localStorage.getItem(LS_KEY) || "[]"));

  // ---------- Elementi DOM ----------
  const grid = document.getElementById("dinoGrid");
  const emptyState = document.getElementById("emptyState");
  const resultCount = document.getElementById("resultCount");
  const searchInput = document.getElementById("searchInput");
  const sortSelect = document.getElementById("sortSelect");
  const favToggle = document.getElementById("favToggle");
  const favCount = document.getElementById("favCount");
  const modal = document.getElementById("dinoModal");
  const modalContent = document.getElementById("modalContent");

  // ---------- Utility ----------
  const fmtWeight = (kg) => kg >= 1000
    ? (kg / 1000).toLocaleString("it-IT", { maximumFractionDigits: 1 }) + " t"
    : kg.toLocaleString("it-IT") + " kg";
  const fmtNum = (n) => n.toLocaleString("it-IT", { maximumFractionDigits: 1 });
  const byId = (id) => DINOSAURS.find((d) => d.id === id);

  function saveFavorites() {
    localStorage.setItem(LS_KEY, JSON.stringify([...favorites]));
    favCount.textContent = favorites.size;
  }

  // ---------- Conteggio chip ----------
  function renderChipCounts() {
    document.querySelectorAll("[data-count-era]").forEach((el) => {
      const era = el.dataset.countEra;
      el.textContent = `(${DINOSAURS.filter((d) => d.era === era).length})`;
    });
    document.querySelectorAll("[data-count-diet]").forEach((el) => {
      const diet = el.dataset.countDiet;
      el.textContent = `(${DINOSAURS.filter((d) => d.diet === diet).length})`;
    });
    document.getElementById("statTotal").textContent = DINOSAURS.length;
    saveFavorites();
  }

  // ---------- Filtraggio e ordinamento ----------
  function getFiltered() {
    const q = state.search.trim().toLowerCase();
    let list = DINOSAURS.filter((d) => {
      if (state.era !== "all" && d.era !== state.era) return false;
      if (state.diet !== "all" && d.diet !== state.diet) return false;
      if (state.favOnly && !favorites.has(d.id)) return false;
      if (!q) return true;
      const haystack = `${d.name} ${d.fullName} ${d.meaning} ${d.description} ${d.where} ${DIET_LABELS[d.diet]}`.toLowerCase();
      return q.split(/\s+/).every((word) => haystack.includes(word));
    });
    const sorters = {
      name: (a, b) => a.name.localeCompare(b.name, "it"),
      "length-desc": (a, b) => b.lengthM - a.lengthM,
      "weight-desc": (a, b) => b.weightKg - a.weightKg,
      era: (a, b) => ERA_ORDER[a.era] - ERA_ORDER[b.era] || a.name.localeCompare(b.name, "it"),
    };
    return list.sort(sorters[state.sort] || sorters.name);
  }

  // ---------- Rendering griglia ----------
  function render() {
    const list = getFiltered();
    grid.innerHTML = list.map((d) => `
      <article class="dino-card">
        <div class="dino-head era-${d.era}">
          <span class="dino-emoji" aria-hidden="true">${d.emoji}</span>
          <button type="button" class="fav-btn ${favorites.has(d.id) ? "is-fav" : ""}"
                  data-fav="${d.id}" aria-pressed="${favorites.has(d.id)}"
                  title="${favorites.has(d.id) ? "Rimuovi dai preferiti" : "Aggiungi ai preferiti"}"
                  aria-label="${favorites.has(d.id) ? "Rimuovi" : "Aggiungi"} ${d.name} ${favorites.has(d.id) ? "dai" : "ai"} preferiti">
            ${favorites.has(d.id) ? "★" : "☆"}
          </button>
        </div>
        <div class="dino-body">
          <h3 class="dino-name">${d.name}</h3>
          <p class="dino-meaning">${d.meaning} · <em>${d.fullName}</em></p>
          <div class="badges">
            <span class="badge era-${d.era}">${ERA_LABELS[d.era]}</span>
            <span class="badge diet-${d.diet}">${DIET_LABELS[d.diet]}</span>
          </div>
          <p class="dino-desc">${d.description}</p>
          <p class="dino-stats-mini">
            <span>📏 <strong>${fmtNum(d.lengthM)} m</strong></span>
            <span>⚖️ <strong>${fmtWeight(d.weightKg)}</strong></span>
          </p>
          <button type="button" class="btn-primary" data-open="${d.id}">Scopri di più →</button>
        </div>
      </article>`).join("");

    emptyState.hidden = list.length > 0;
    grid.hidden = list.length === 0;
    resultCount.textContent = list.length === DINOSAURS.length
      ? `🦕 Ecco tutti i ${list.length} dinosauri!`
      : `🦕 ${list.length} ${list.length === 1 ? "dinosauro trovato" : "dinosauri trovati"}`;
  }

  // ---------- Modale scheda ----------
  function openModal(id) {
    const d = byId(id);
    if (!d) return;
    const pct = Math.round((d.lengthM / MAX_LENGTH) * 100);
    modalContent.innerHTML = `
      <div class="modal-inner">
        <div class="modal-head">
          <span class="dino-emoji" aria-hidden="true">${d.emoji}</span>
          <h2 id="modalName">${d.name}</h2>
          <p class="latin">${d.fullName} — ${d.meaning}</p>
          <div class="badges">
            <span class="badge era-${d.era}">${ERA_LABELS[d.era]}</span>
            <span class="badge diet-${d.diet}">${DIET_LABELS[d.diet]}</span>
          </div>
        </div>
        <p class="modal-desc">${d.description}</p>
        <div class="modal-stats">
          <div class="modal-stat"><p class="m-label">📏 Lunghezza</p><p class="m-value">${fmtNum(d.lengthM)} m</p><p class="m-sub">dal muso alla coda</p></div>
          <div class="modal-stat"><p class="m-label">↕️ Altezza</p><p class="m-value">${fmtNum(d.heightM)} m</p><p class="m-sub">circa</p></div>
          <div class="modal-stat"><p class="m-label">⚖️ Peso</p><p class="m-value">${fmtWeight(d.weightKg)}</p><p class="m-sub">circa</p></div>
        </div>
        <div class="size-bar">
          <p class="m-label">📏 Lunghezza a confronto (Argentinosauro = 100%)</p>
          <div class="size-track"><div class="size-fill" data-width="${pct}" style="width:0%"></div></div>
          <p class="size-note">${d.name}: ${pct}% della lunghezza del più grande dinosauro conosciuto (${fmtNum(MAX_LENGTH)} m).</p>
        </div>
        <div class="modal-rows">
          <p class="row"><strong>🗓️ Visse:</strong> ${d.lived}</p>
          <p class="row"><strong>🌍 Dove:</strong> ${d.where}</p>
          <p class="row"><strong>🍽️ Dieta:</strong> ${DIET_LABELS[d.diet]}</p>
        </div>
        <p class="curiosity">💡 <strong>Lo sapevi?</strong> ${d.curiosity}</p>
        <div class="modal-actions">
          <button type="button" class="btn-primary" data-modal-fav="${d.id}">
            ${favorites.has(d.id) ? "★ Nei preferiti" : "☆ Aggiungi ai preferiti"}
          </button>
          <button type="button" class="btn-primary" id="modalQuizBtn" style="background:linear-gradient(120deg,#5d9c3a,#3c6d24);box-shadow:0 4px 14px rgba(122,199,79,.4)">🧠 Quiz su di lui</button>
        </div>
      </div>`;

    // Anima la barra lunghezza dopo l'apertura (per far partire la transizione)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const fill = modalContent.querySelector(".size-fill");
      if (fill) fill.style.width = fill.dataset.width + "%";
    }));

    modalContent.querySelector("[data-modal-fav]").addEventListener("click", () => {
      toggleFavorite(d.id);
      openModal(d.id); // ri-renderizza il contenuto con lo stato aggiornato
    });
    modalContent.querySelector("#modalQuizBtn").addEventListener("click", () => {
      modal.close();
      startQuiz(d.id);
      document.getElementById("quizTitle").scrollIntoView({ behavior: "smooth", block: "start" });
    });

    if (typeof modal.showModal === "function") modal.showModal();
    else modal.setAttribute("open", "");
  }

  function toggleFavorite(id) {
    if (favorites.has(id)) favorites.delete(id); else favorites.add(id);
    saveFavorites();
    render();
  }

  // ---------- Eventi ----------
  grid.addEventListener("click", (e) => {
    const favBtn = e.target.closest("[data-fav]");
    if (favBtn) { toggleFavorite(favBtn.dataset.fav); return; }
    const openBtn = e.target.closest("[data-open]");
    if (openBtn) openModal(openBtn.dataset.open);
  });

  searchInput.addEventListener("input", () => { state.search = searchInput.value; render(); });
  sortSelect.addEventListener("change", () => { state.sort = sortSelect.value; render(); });

  document.querySelectorAll("[data-filter-group]").forEach((btn) => {
    btn.addEventListener("click", () => setFilter(btn.dataset.filterGroup, btn.dataset.filterValue));
  });

  function setFilter(group, value) {
    state[group] = value;
    document.querySelectorAll(`[data-filter-group="${group}"]`).forEach((b) =>
      b.classList.toggle("active", b.dataset.filterValue === value));
    // Allinea le card della timeline
    document.querySelectorAll(".era-card").forEach((c) =>
      c.classList.toggle("active", c.dataset.era === state.era));
    render();
  }

  document.querySelectorAll(".era-card").forEach((card) => {
    card.addEventListener("click", () => {
      const era = card.dataset.era;
      setFilter("era", state.era === era ? "all" : era);
      grid.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });

  favToggle.addEventListener("click", () => {
    state.favOnly = !state.favOnly;
    favToggle.classList.toggle("active", state.favOnly);
    favToggle.setAttribute("aria-pressed", String(state.favOnly));
    render();
  });

  document.getElementById("resetBtn").addEventListener("click", () => {
    state.search = ""; searchInput.value = "";
    state.favOnly = false; favToggle.classList.remove("active"); favToggle.setAttribute("aria-pressed", "false");
    setFilter("era", "all"); setFilter("diet", "all");
  });

  document.getElementById("modalClose").addEventListener("click", () => modal.close());
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.close(); });

  // ---------- Quiz ----------
  const quizClue = document.getElementById("quizClue");
  const quizMeta = document.getElementById("quizMeta");
  const quizOptions = document.getElementById("quizOptions");
  const quizFeedback = document.getElementById("quizFeedback");
  const quizNextBtn = document.getElementById("quizNextBtn");
  const quizScoreEl = document.getElementById("quizScore");
  const quizRoundEl = document.getElementById("quizRound");
  const quiz = { current: null, score: 0, round: 0, locked: false };

  function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function startQuiz(forceId) {
    quiz.current = forceId ? byId(forceId) : DINOSAURS[Math.floor(Math.random() * DINOSAURS.length)];
    quiz.locked = false;
    quiz.round += forceId ? 0 : 1;
    if (forceId) quiz.round += 1;
    quizRoundEl.textContent = quiz.round;
    quizScoreEl.textContent = quiz.score;
    const d = quiz.current;
    quizClue.textContent = `“${d.description}”`;
    quizMeta.textContent = `${ERA_LABELS[d.era]} · ${DIET_LABELS[d.diet]} · 📏 ${fmtNum(d.lengthM)} m · ⚖️ ${fmtWeight(d.weightKg)} · visse ${d.lived}`;
    quizFeedback.textContent = "";
    quizFeedback.className = "quiz-feedback";
    quizNextBtn.hidden = true;

    const wrong = shuffle(DINOSAURS.filter((x) => x.id !== d.id)).slice(0, 3);
    const options = shuffle([d, ...wrong]);
    quizOptions.innerHTML = options.map((o) =>
      `<button type="button" class="quiz-option" data-option="${o.id}">${o.emoji} ${o.name}</button>`).join("");
    quizOptions.querySelectorAll(".quiz-option").forEach((btn) => {
      btn.addEventListener("click", () => answerQuiz(btn, d));
    });
  }

  function answerQuiz(btn, correctDino) {
    if (quiz.locked) return;
    quiz.locked = true;
    const chosenId = btn.dataset.option;
    const isCorrect = chosenId === correctDino.id;
    if (isCorrect) quiz.score += 1;
    quizScoreEl.textContent = quiz.score;

    quizOptions.querySelectorAll(".quiz-option").forEach((b) => {
      b.disabled = true;
      if (b.dataset.option === correctDino.id) b.classList.add("correct");
      else if (b === btn) b.classList.add("wrong");
    });

    const chosen = byId(chosenId);
    quizFeedback.className = "quiz-feedback " + (isCorrect ? "ok" : "ko");
    quizFeedback.textContent = isCorrect
      ? `🎉 Esatto! Era proprio ${correctDino.name}. ${correctDino.curiosity}`
      : `🦕 Sbagliato: hai scelto ${chosen.name}, ma era ${correctDino.name}! ${correctDino.curiosity}`;
    quizNextBtn.hidden = false;
    quizNextBtn.focus();
  }

  quizNextBtn.addEventListener("click", () => startQuiz());

  // ---------- Avvio ----------
  renderChipCounts();
  render();
  startQuiz();
})();
