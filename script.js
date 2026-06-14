/* ============================================================
   Palladium Market — front-end logic (vanilla JS)
   Fake "backend" via localStorage. No real money, demo only.
   ============================================================ */
(() => {
  "use strict";

  /* ---------------- rarity meta ---------------- */
  const RARITY = {
    Common:    { color: "#9ca3af", glow: "rgba(156,163,175,0.5)" },
    Rare:      { color: "#34d399", glow: "rgba(52,211,153,0.55)" },
    Epic:      { color: "#10b981", glow: "rgba(16,185,129,0.6)" },
    Legendary: { color: "#fbbf24", glow: "rgba(251,191,36,0.55)" },
    Palladium: { color: "#d1fae5", glow: "rgba(209,250,229,0.7)" },
  };

  /* ---------------- catalogue ----------------
     min/max = Robux reward range. tiers describe the
     weighted reward bands shown in the odds tooltip. */
  const CASES = [
    {
      id: "starter", name: "Starter Crate", rarity: "Common", price: 49,
      img: "public/cases/common.png", min: 5, max: 120,
      tiers: [
        { label: "5–25 R$",   chance: 60, color: "#9ca3af" },
        { label: "26–70 R$",  chance: 32, color: "#34d399" },
        { label: "71–120 R$", chance: 8,  color: "#10b981" },
      ],
    },
    {
      id: "emerald", name: "Emerald Box", rarity: "Rare", price: 149,
      img: "public/cases/rare.png", min: 40, max: 450,
      tiers: [
        { label: "40–120 R$",  chance: 55, color: "#34d399" },
        { label: "121–280 R$", chance: 35, color: "#10b981" },
        { label: "281–450 R$", chance: 10, color: "#fbbf24" },
      ],
    },
    {
      id: "neon", name: "Neon Vault", rarity: "Epic", price: 349,
      img: "public/cases/epic.png", min: 120, max: 1200,
      tiers: [
        { label: "120–350 R$",  chance: 50, color: "#10b981" },
        { label: "351–750 R$",  chance: 38, color: "#34d399" },
        { label: "751–1200 R$", chance: 12, color: "#fbbf24" },
      ],
    },
    {
      id: "royal", name: "Royal Legend", rarity: "Legendary", price: 799,
      img: "public/cases/legendary.png", min: 350, max: 4000,
      tiers: [
        { label: "350–900 R$",   chance: 52, color: "#fbbf24" },
        { label: "901–2200 R$",  chance: 36, color: "#10b981" },
        { label: "2201–4000 R$", chance: 12, color: "#d1fae5" },
      ],
    },
    {
      id: "palladium", name: "Palladium Prime", rarity: "Palladium", price: 1999,
      img: "public/cases/palladium.png", min: 900, max: 12000,
      tiers: [
        { label: "900–2500 R$",    chance: 55, color: "#d1fae5" },
        { label: "2501–6000 R$",   chance: 33, color: "#10b981" },
        { label: "6001–12000 R$",  chance: 12, color: "#fbbf24" },
      ],
    },
    {
      id: "vip", name: "VIP Mythic", rarity: "Legendary", price: 1199,
      img: "public/cases/legendary.png", min: 500, max: 6000,
      tiers: [
        { label: "500–1500 R$",  chance: 50, color: "#fbbf24" },
        { label: "1501–3500 R$", chance: 38, color: "#10b981" },
        { label: "3501–6000 R$", chance: 12, color: "#d1fae5" },
      ],
    },
  ];

  const TOPUP_PACKS = [
    { robux: 400, label: "Стартовый" },
    { robux: 1000, label: "Популярный" },
    { robux: 2500, label: "Выгодный" },
    { robux: 6000, label: "Премиум" },
  ];

  const REVIEWS = [
    { name: "Артём К.", text: "Закинул 500, открыл Neon Vault — выпало 1800 R$. Вывод пришёл за 3 минуты, реально мгновенно!", stars: 5 },
    { name: "Dasha_play", text: "Дизайн просто космос. Анимация открытия залипательная, шансы честные, всё прозрачно.", stars: 5 },
    { name: "Максим", text: "Боялся развода, но вывод реально работает. Ник вбил — Robux на аккаунте. Топ.", stars: 5 },
    { name: "Lena V.", text: "Palladium Prime подарил 7400 R$ 🥹 До сих пор в шоке. Сервис огонь.", stars: 5 },
    { name: "ProGamer2010", text: "Открываю тут почти каждый день. Поддержка в телеге отвечает быстро.", stars: 4 },
    { name: "Кирилл", text: "Удобно, красиво, без скрытых комиссий. Сколько выиграл — столько вывел.", stars: 5 },
  ];

  const FAQ = [
    { q: "Как быстро приходят Робуксы после вывода?", a: "Большинство выплат зачисляется мгновенно. В периоды высокой нагрузки выплата может занять до 24 часов." },
    { q: "Какая минимальная сумма вывода?", a: "Минимум для вывода — 100 R$. Максимум за раз не ограничен, но крупные суммы могут проверяться вручную." },
    { q: "Нужен ли мой пароль от Roblox?", a: "Нет. Мы запрашиваем только публичный никнейм. Пароль или данные входа мы никогда не просим." },
    { q: "Честные ли шансы выпадения?", a: "Да. Шансы каждого кейса открыто показаны при наведении на карточку. Результат определяется честным взвешенным рандомом." },
    { q: "Это реальные деньги?", a: "Это демонстрационный проект. Баланс и операции хранятся локально в вашем браузере и не связаны с реальными платежами." },
  ];

  /* ---------------- state ---------------- */
  const LS_KEY = "palladium_state_v1";
  const defaultState = { balance: 0, opened: 0, best: 0, history: [] };
  let state = load();

  function load() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) return { ...defaultState, ...JSON.parse(raw) };
    } catch (e) { /* ignore */ }
    return { ...defaultState };
  }
  function save() { localStorage.setItem(LS_KEY, JSON.stringify(state)); }

  /* ---------------- helpers ---------------- */
  const $ = (sel) => document.querySelector(sel);
  const fmt = (n) => Math.round(n).toLocaleString("ru-RU");
  const rand = (a, b) => Math.random() * (b - a) + a;

  function weightedReward(c) {
    // pick a tier by chance, then a value inside that tier band
    const span = c.max - c.min;
    const roll = Math.random() * 100;
    let acc = 0, idx = 0;
    for (let i = 0; i < c.tiers.length; i++) { acc += c.tiers[i].chance; if (roll <= acc) { idx = i; break; } }
    const lo = c.min + (span * idx) / c.tiers.length;
    const hi = c.min + (span * (idx + 1)) / c.tiers.length;
    return Math.max(c.min, Math.round(rand(lo, hi)));
  }

  function toast(msg, isErr = false) {
    const wrap = $("#toastWrap");
    const el = document.createElement("div");
    el.className = "toast" + (isErr ? " err" : "");
    el.innerHTML = `<span>${isErr ? "!" : "◆"}</span><span>${msg}</span>`;
    wrap.appendChild(el);
    setTimeout(() => { el.style.opacity = "0"; el.style.transform = "translateX(30px)"; el.style.transition = "all .3s"; }, 2600);
    setTimeout(() => el.remove(), 3000);
  }

  /* ---------------- UI sync ---------------- */
  function syncBalance() {
    $("#navBalance").textContent = fmt(state.balance);
    $("#bigBalance").textContent = fmt(state.balance);
    $("#profCases").textContent = fmt(state.opened);
    $("#profBest").textContent = fmt(state.best);
    renderHistory();
  }

  function addHistory(type, label, amount) {
    state.history.unshift({ type, label, amount, t: Date.now() });
    state.history = state.history.slice(0, 40);
  }

  function renderHistory() {
    const list = $("#historyList");
    const empty = $("#historyEmpty");
    if (!state.history.length) { empty.classList.remove("hidden"); list.innerHTML = ""; return; }
    empty.classList.add("hidden");
    list.innerHTML = state.history.map((h) => {
      const pos = h.amount >= 0;
      const time = new Date(h.t).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
      return `<div class="hist-row">
        <div class="min-w-0">
          <div class="font-600 text-sm truncate">${h.label}</div>
          <div class="text-xs text-emerald-100/40">${h.type} · ${time}</div>
        </div>
        <div class="${pos ? "hist-amt-pos" : "hist-amt-neg"} tabular-nums whitespace-nowrap">${pos ? "+" : ""}${fmt(h.amount)} R$</div>
      </div>`;
    }).join("");
  }

  /* ---------------- render cases ---------------- */
  function renderCases(filter = "all") {
    const grid = $("#caseGrid");
    grid.innerHTML = CASES.filter((c) => filter === "all" || c.rarity === filter).map((c) => {
      const meta = RARITY[c.rarity];
      const odds = c.tiers.map((t) => `
        <div class="odds-row">
          <span style="color:${t.color};font-weight:700">${t.chance}%</span>
          <span class="text-emerald-100/60">${t.label}</span>
          <span class="odds-bar"><span style="width:${t.chance}%;background:${t.color}"></span></span>
        </div>`).join("");
      return `<article class="case-card" data-id="${c.id}">
        <div class="case-glow" style="background:${meta.glow}"></div>
        <div class="flex items-center justify-between mb-2 relative z-[2]">
          <span class="rarity-badge" style="color:${meta.color};background:${meta.glow.replace("0.5","0.12").replace("0.55","0.12").replace("0.6","0.12").replace("0.7","0.12")};border:1px solid ${meta.color}40">${c.rarity}</span>
          <span class="text-xs text-emerald-100/45">до ${fmt(c.max)} R$</span>
        </div>
        <img src="${c.img}" alt="${c.name}" class="case-img" loading="lazy" />
        <h3 class="font-display font-700 text-lg mt-2 relative z-[2]">${c.name}</h3>
        <div class="flex items-center justify-between mt-3 relative z-[2]">
          <div>
            <div class="text-xs text-emerald-100/45">Цена</div>
            <div class="font-700 text-lg">${fmt(c.price)} ₽</div>
          </div>
          <button class="btn-primary open-btn" data-id="${c.id}">Открыть за ${fmt(c.price)} ₽</button>
        </div>
        <div class="odds-panel">
          <div class="text-xs font-700 text-emerald-200 mb-2 uppercase tracking-wide">Шансы выпадения</div>
          ${odds}
        </div>
      </article>`;
    }).join("");

    grid.querySelectorAll(".open-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => { e.stopPropagation(); openCaseModal(btn.dataset.id); });
    });
  }

  /* ---------------- live feed ---------------- */
  function seedFeed() {
    const feed = $("#liveFeed");
    const names = ["Artyom", "Dasha", "ProGamer", "Lena", "Kirill", "NeoX", "Vika", "Sergey", "Mira", "Zer0"];
    for (let i = 0; i < 12; i++) pushDrop(randomDrop(names), false);
    function tick() { pushDrop(randomDrop(names), true); setTimeout(tick, rand(3500, 7000)); }
    setTimeout(tick, 4000);

    function randomDrop(ns) {
      const c = CASES[Math.floor(Math.random() * CASES.length)];
      return { name: ns[Math.floor(Math.random() * ns.length)] + Math.floor(rand(1, 99)), img: c.img, amount: weightedReward(c), rarity: c.rarity };
    }
    function pushDrop(d, animate) {
      const el = document.createElement("div");
      el.className = "drop-pill";
      if (!animate) el.style.animation = "none";
      el.innerHTML = `<img src="${d.img}" alt="" />
        <div><div class="text-xs text-emerald-100/50">${d.name}</div>
        <div class="font-700 text-sm" style="color:${RARITY[d.rarity].color}">+${fmt(d.amount)} R$</div></div>`;
      feed.prepend(el);
      while (feed.children.length > 16) feed.removeChild(feed.lastChild);
    }
  }

  /* ---------------- reviews & faq ---------------- */
  function renderReviews() {
    $("#reviewGrid").innerHTML = REVIEWS.map((r) => `
      <div class="review-card">
        <div class="flex items-center gap-3 mb-3">
          <div class="review-avatar">${r.name[0]}</div>
          <div>
            <div class="font-700 text-sm">${r.name}</div>
            <div class="stars text-sm">${"★".repeat(r.stars)}${"☆".repeat(5 - r.stars)}</div>
          </div>
        </div>
        <p class="text-emerald-100/65 text-sm leading-relaxed">${r.text}</p>
      </div>`).join("");
  }

  function renderFaq() {
    const list = $("#faqList");
    list.innerHTML = FAQ.map((f) => `
      <div class="faq-item">
        <button class="faq-q">${f.q}<span class="faq-ico text-xl">+</span></button>
        <div class="faq-a"><div class="faq-a-inner">${f.a}</div></div>
      </div>`).join("");
    list.querySelectorAll(".faq-q").forEach((q) => {
      q.addEventListener("click", () => {
        const item = q.parentElement;
        const ans = item.querySelector(".faq-a");
        const open = item.classList.toggle("open");
        ans.style.maxHeight = open ? ans.scrollHeight + "px" : "0";
      });
    });
  }

  /* ---------------- animated counters ---------------- */
  function animateCounter(el, target, dur = 1600) {
    const start = performance.now();
    function step(now) {
      const p = Math.min((now - start) / dur, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(target * eased);
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  function startStats() {
    const base = { robux: 4280000 + Math.floor(rand(0, 50000)), cases: 184320, users: 12740 };
    animateCounter($("#statRobux"), base.robux);
    animateCounter($("#statCases"), base.cases);
    animateCounter($("#statUsers"), base.users);
    // tiny live increments
    setInterval(() => {
      base.robux += Math.floor(rand(50, 600));
      base.cases += Math.floor(rand(0, 3));
      $("#statRobux").textContent = fmt(base.robux);
      $("#statCases").textContent = fmt(base.cases);
    }, 2500);
  }

  /* ---------------- case opening ---------------- */
  let activeCase = null;
  let spinning = false;

  function openCaseModal(id) {
    activeCase = CASES.find((c) => c.id === id);
    if (!activeCase) return;
    $("#modalCaseName").textContent = activeCase.name + " · " + fmt(activeCase.price) + " ₽";
    $("#resultBox").classList.add("hidden");
    $("#againBtn").classList.add("hidden");
    $("#spinBtn").classList.remove("hidden");
    $("#spinBtn").disabled = false;
    $("#spinBtn").textContent = "Открыть за " + fmt(activeCase.price) + " ₽";
    buildIdleTrack();
    $("#openModal").classList.remove("hidden");
  }

  function buildIdleTrack() {
    const track = $("#rouletteTrack");
    track.style.transition = "none";
    track.style.transform = "translateX(0)";
    track.innerHTML = "";
    for (let i = 0; i < 14; i++) track.appendChild(cell(weightedReward(activeCase)));
  }

  function cell(amount) {
    const el = document.createElement("div");
    el.className = "roulette-cell";
    el.innerHTML = `<span class="robux-icon"></span><span class="amt" style="color:${RARITY[activeCase.rarity].color}">${fmt(amount)}</span><span class="text-[10px] text-emerald-100/40">R$</span>`;
    el._amount = amount;
    return el;
  }

  function spin() {
    if (spinning || !activeCase) return;
    spinning = true;
    $("#spinBtn").disabled = true;
    $("#spinBtn").textContent = "Открываем…";
    $("#resultBox").classList.add("hidden");

    const reward = weightedReward(activeCase);
    const CELL = 114; // 104 width + 10 gap
    const winIndex = 60;
    const track = $("#rouletteTrack");

    // build a long strip; place winning reward at winIndex
    track.style.transition = "none";
    track.style.transform = "translateX(0)";
    track.innerHTML = "";
    const total = winIndex + 12;
    for (let i = 0; i < total; i++) {
      track.appendChild(cell(i === winIndex ? reward : weightedReward(activeCase)));
    }

    const frameW = track.parentElement.clientWidth;
    const target = winIndex * CELL + CELL / 2 - frameW / 2 + rand(-26, 26);

    requestAnimationFrame(() => {
      track.style.transition = "transform 5s cubic-bezier(.12,.7,.12,1)";
      track.style.transform = `translateX(${-target}px)`;
    });

    setTimeout(() => finishSpin(reward), 5100);
  }

  function finishSpin(reward) {
    spinning = false;
    state.balance += reward;
    state.opened += 1;
    if (reward > state.best) state.best = reward;
    addHistory("Кейс", activeCase.name, reward);
    save();
    syncBalance();

    $("#resultAmount").textContent = fmt(reward);
    $("#resultBox").classList.remove("hidden");
    $("#openModal").querySelector(".modal-card").classList.add("win-flash");
    setTimeout(() => $("#openModal").querySelector(".modal-card").classList.remove("win-flash"), 700);
    confetti();
    toast(`Выпало +${fmt(reward)} R$ из «${activeCase.name}»`);

    $("#spinBtn").classList.add("hidden");
    $("#againBtn").classList.remove("hidden");
  }

  function confetti() {
    const colors = ["#34d399", "#10b981", "#d1fae5", "#059669"];
    for (let i = 0; i < 60; i++) {
      const c = document.createElement("div");
      c.className = "confetti";
      c.style.left = rand(0, 100) + "vw";
      c.style.background = colors[Math.floor(Math.random() * colors.length)];
      c.style.animationDuration = rand(1.6, 3.2) + "s";
      c.style.animationDelay = rand(0, 0.4) + "s";
      c.style.transform = `rotate(${rand(0, 360)}deg)`;
      document.body.appendChild(c);
      setTimeout(() => c.remove(), 3600);
    }
  }

  /* ---------------- topup ---------------- */
  function renderTopup() {
    $("#topupOptions").innerHTML = TOPUP_PACKS.map((p) => `
      <button class="case-card !p-4 topup-opt text-left" data-robux="${p.robux}">
        <div class="text-xs text-emerald-300 font-700 uppercase tracking-wide">${p.label}</div>
        <div class="flex items-center gap-2 mt-2">
          <span class="robux-icon"></span>
          <span class="font-display font-800 text-2xl">${fmt(p.robux)}</span>
        </div>
        <div class="text-xs text-emerald-100/45 mt-1">R$ на баланс</div>
      </button>`).join("");
    $("#topupOptions").querySelectorAll(".topup-opt").forEach((b) => {
      b.addEventListener("click", () => {
        const r = parseInt(b.dataset.robux, 10);
        state.balance += r; addHistory("Пополнение", "Пополнение баланса", r);
        save(); syncBalance(); toast(`Баланс пополнен на +${fmt(r)} R$`);
        $("#topupModal").classList.add("hidden");
      });
    });
  }

  /* ---------------- withdraw ---------------- */
  function handleWithdraw(e) {
    e.preventDefault();
    const nick = $("#wNick").value.trim();
    const amount = parseInt($("#wAmount").value, 10);
    const msg = $("#withdrawMsg");
    msg.classList.remove("hidden");

    if (!nick) { msg.textContent = "Укажите никнейм Roblox."; msg.style.color = "#fca5a5"; return; }
    if (!amount || amount < 100) { msg.textContent = "Минимальная сумма вывода — 100 R$."; msg.style.color = "#fca5a5"; toast("Минимум для вывода — 100 R$", true); return; }
    if (amount > state.balance) { msg.textContent = "Недостаточно средств на балансе."; msg.style.color = "#fca5a5"; toast("Недостаточно R$ на балансе", true); return; }

    state.balance -= amount;
    addHistory("Вывод", `Вывод → ${nick}`, -amount);
    save(); syncBalance();
    msg.textContent = `✓ Заявка на вывод ${fmt(amount)} R$ для «${nick}» принята. Ожидайте зачисления.`;
    msg.style.color = "#34d399";
    toast(`Вывод ${fmt(amount)} R$ отправлен на ${nick}`);
    $("#withdrawForm").reset();
  }

  /* ---------------- bindings ---------------- */
  function bind() {
    // filters
    $("#rarityFilters").addEventListener("click", (e) => {
      const btn = e.target.closest(".filter-chip"); if (!btn) return;
      $("#rarityFilters").querySelectorAll(".filter-chip").forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      renderCases(btn.dataset.filter);
    });

    // modal controls
    $("#spinBtn").addEventListener("click", spin);
    $("#againBtn").addEventListener("click", () => openCaseModal(activeCase.id));
    $("#closeModal").addEventListener("click", () => { if (!spinning) $("#openModal").classList.add("hidden"); });
    $("#openModal").addEventListener("click", (e) => { if (e.target.id === "openModal" && !spinning) $("#openModal").classList.add("hidden"); });

    // topup
    const openTopup = () => { $("#topupModal").classList.remove("hidden"); };
    $("#topupBtn").addEventListener("click", openTopup);
    $("#topupBtn2").addEventListener("click", openTopup);
    $("#balanceChip").addEventListener("click", openTopup);
    $("#closeTopup").addEventListener("click", () => $("#topupModal").classList.add("hidden"));
    $("#topupModal").addEventListener("click", (e) => { if (e.target.id === "topupModal") $("#topupModal").classList.add("hidden"); });

    // withdraw quick amounts
    document.querySelectorAll(".quick-amt").forEach((b) => b.addEventListener("click", () => {
      $("#wAmount").value = b.dataset.amt === "max" ? Math.floor(state.balance) : b.dataset.amt;
    }));
    $("#withdrawForm").addEventListener("submit", handleWithdraw);

    // clear history
    $("#clearHistory").addEventListener("click", () => {
      state.history = []; state.opened = 0; state.best = 0;
      save(); syncBalance(); toast("История очищена");
    });

    // esc to close
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !spinning) { $("#openModal").classList.add("hidden"); $("#topupModal").classList.add("hidden"); }
    });
  }

  /* ---------------- init ---------------- */
  function init() {
    renderCases();
    renderReviews();
    renderFaq();
    renderTopup();
    seedFeed();
    startStats();
    syncBalance();
    bind();
    if (state.opened === 0 && state.balance === 0) {
      // welcome gift so demo feels alive
      setTimeout(() => toast("Добро пожаловать! Откройте первый кейс ◆"), 1200);
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
