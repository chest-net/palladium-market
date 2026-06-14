/* ============================================================
   Palladium Market — front-end logic (vanilla JS)
   Fake "backend" via localStorage. No real money, demo only.
   - Per-user accounts (register / login / logout)
   - Case price is debited from balance on open
   - Only ~10% of opens are profitable; ~90% end in a loss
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

  /* ---------------- economy tuning ----------------
     PROFIT_CHANCE = share of opens that beat the case price.
     The rest return only a fraction of the price (a loss). */
  const PROFIT_CHANCE = 0.10;   // 10% win, 90% lose
  const PARTIAL_CHANCE = 0.35;  // partial refund band (still under price)

  /* ---------------- catalogue ----------------
     price = R$ debited from the balance to open the case. */
  const CASES = [
    { id: "starter",   name: "Starter Crate",   rarity: "Common",    price: 100,  img: "public/cases/common.png" },
    { id: "emerald",   name: "Emerald Box",     rarity: "Rare",      price: 300,  img: "public/cases/rare.png" },
    { id: "neon",      name: "Neon Vault",      rarity: "Epic",      price: 700,  img: "public/cases/epic.png" },
    { id: "vip",       name: "VIP Mythic",      rarity: "Legendary", price: 1500, img: "public/cases/legendary.png" },
    { id: "royal",     name: "Royal Legend",    rarity: "Legendary", price: 2500, img: "public/cases/legendary.png" },
    { id: "palladium", name: "Palladium Prime", rarity: "Palladium", price: 5000, img: "public/cases/palladium.png" },
  ];

  // derived display values
  CASES.forEach((c) => {
    c.max = Math.round(c.price * 2.8);                 // jackpot ceiling
    c.tiers = [
      { label: `${fmt(Math.round(c.price * 1.1))}–${fmt(c.max)} R$`,                   chance: 10, color: "#fbbf24" },
      { label: `${fmt(Math.round(c.price * 0.45))}–${fmt(Math.round(c.price))} R$`,    chance: 35, color: "#34d399" },
      { label: `${fmt(Math.round(c.price * 0.05))}–${fmt(Math.round(c.price * 0.4))} R$`, chance: 55, color: "#9ca3af" },
    ];
  });

  const TOPUP_PACKS = [
    { robux: 400, label: "Стартовый" },
    { robux: 1000, label: "Популярный" },
    { robux: 2500, label: "Выгодный" },
    { robux: 6000, label: "Премиум" },
  ];

  const REVIEWS = [
    { name: "Артём К.", text: "Ловил профит с Neon Vault — выпало 1800 R$. Вывод пришёл за 3 минуты, реально мгновенно!", stars: 5 },
    { name: "Dasha_play", text: "Дизайн просто космос. Анимация открытия залипательная, шансы честно показаны до открытия.", stars: 5 },
    { name: "Максим", text: "Боялся развода, но вывод реально работает. Ник вбил — Robux на аккаунте. Топ.", stars: 5 },
    { name: "Lena V.", text: "Palladium Prime подарил джекпот, до сих пор в шоке. Сервис огонь.", stars: 5 },
    { name: "ProGamer2010", text: "Открываю тут почти каждый день. Поддержка в телеге отвечает быстро.", stars: 4 },
    { name: "Кирилл", text: "Удобно, красиво, без скрытых комиссий. Сколько выиграл — столько вывел.", stars: 5 },
  ];

  const FAQ = [
    { q: "Как быстро приходят Робуксы после вывода?", a: "Большинство выплат зачисляется мгновенно. В периоды высокой нагрузки выплата может занять до 24 часов." },
    { q: "Какая минимальная сумма вывода?", a: "Минимум для вывода — 100 R$. Максимум за раз не ограничен, но крупные суммы могут проверяться вручную." },
    { q: "Нужен ли мой пароль от Roblox?", a: "Нет. Мы запрашиваем только публичный никнейм. Пароль или данные входа мы никогда не просим." },
    { q: "Каковы реальные шансы окупить кейс?", a: "Открытие кейса — это риск: окупаются примерно 10% открытий, остальные возвращают лишь часть стоимости. Все диапазоны и шансы честно показаны при наведении на карточку." },
    { q: "Это реальные деньги?", a: "Это демонстрационный проект. Аккаунты, баланс и операции хранятся локально в вашем браузере и не связаны с реальными платежами." },
  ];

  /* ---------------- helpers ---------------- */
  const $ = (sel) => document.querySelector(sel);
  function fmt(n) { return Math.round(n).toLocaleString("ru-RU"); }
  const rand = (a, b) => Math.random() * (b - a) + a;

  /* ---------------- auth + per-user state ---------------- */
  const USERS_KEY = "palladium_users_v2";
  const SESSION_KEY = "palladium_session_v2";
  const WELCOME_BONUS = 300; // starter R$ on registration

  const blankData = () => ({ balance: 0, opened: 0, best: 0, history: [], nick: "" });

  let currentUser = null;       // username string or null
  let state = blankData();      // active user's data (or guest blank)

  function loadUsers() {
    try { return JSON.parse(localStorage.getItem(USERS_KEY)) || {}; }
    catch (e) { return {}; }
  }
  function saveUsers(u) { localStorage.setItem(USERS_KEY, JSON.stringify(u)); }

  function restoreSession() {
    const u = localStorage.getItem(SESSION_KEY);
    const users = loadUsers();
    if (u && users[u]) {
      currentUser = u;
      state = { ...blankData(), ...users[u].data };
    } else {
      currentUser = null;
      state = blankData();
    }
  }

  function save() {
    if (!currentUser) return;
    const users = loadUsers();
    if (!users[currentUser]) return;
    users[currentUser].data = state;
    saveUsers(users);
  }

  function registerUser(username, password, nick) {
    const users = loadUsers();
    if (users[username]) return { ok: false, msg: "Такой логин уже занят." };
    const data = blankData();
    data.balance = WELCOME_BONUS;
    data.nick = nick || "";
    data.history = [{ type: "Бонус", label: "Приветственный бонус", amount: WELCOME_BONUS, t: Date.now() }];
    users[username] = { password, data };
    saveUsers(users);
    currentUser = username;
    state = data;
    localStorage.setItem(SESSION_KEY, username);
    return { ok: true };
  }

  function loginUser(username, password) {
    const users = loadUsers();
    if (!users[username]) return { ok: false, msg: "Аккаунт не найден." };
    if (users[username].password !== password) return { ok: false, msg: "Неверный пароль." };
    currentUser = username;
    state = { ...blankData(), ...users[username].data };
    localStorage.setItem(SESSION_KEY, username);
    return { ok: true };
  }

  function logoutUser() {
    save();
    currentUser = null;
    state = blankData();
    localStorage.removeItem(SESSION_KEY);
    updateAuthUI();
    syncBalance();
    toast("Вы вышли из аккаунта");
  }

  function requireAuth(action) {
    if (currentUser) return true;
    toast("Войдите в аккаунт, чтобы " + action, true);
    openAuth("login");
    return false;
  }

  /* ---------------- reward math (10% profit) ---------------- */
  function weightedReward(c) {
    const roll = Math.random();
    if (roll < PROFIT_CHANCE) {
      // profit: 110%–280% of price
      return Math.max(1, Math.round(c.price * rand(1.1, 2.8)));
    } else if (roll < PROFIT_CHANCE + PARTIAL_CHANCE) {
      // partial refund: 45%–95% of price (still a loss)
      return Math.max(1, Math.round(c.price * rand(0.45, 0.95)));
    }
    // burn: 5%–40% of price (big loss)
    return Math.max(1, Math.round(c.price * rand(0.05, 0.4)));
  }

  // live feed shows other players — biased upward for vibe, but realistic
  function feedReward(c) {
    return Math.max(1, Math.round(c.price * rand(0.2, 2.6)));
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
  function updateAuthUI() {
    const loggedIn = !!currentUser;
    $("#authBtn").classList.toggle("hidden", loggedIn);
    $("#userMenu").classList.toggle("hidden", !loggedIn);
    $("#userMenu").classList.toggle("flex", loggedIn);
    $("#topupBtn").classList.toggle("hidden", !loggedIn);
    if (loggedIn) {
      $("#userName").textContent = currentUser;
      $("#userAva").textContent = currentUser[0].toUpperCase();
    }
    $("#profUser").textContent = loggedIn ? `@${currentUser}` : "Гость";
    // prefill withdraw nick
    if (loggedIn && state.nick && !$("#wNick").value) $("#wNick").value = state.nick;
  }

  function syncBalance() {
    $("#navBalance").textContent = fmt(state.balance);
    $("#bigBalance").textContent = fmt(state.balance);
    $("#profCases").textContent = fmt(state.opened);
    $("#profBest").textContent = fmt(state.best);
    renderHistory();
  }

  function addHistory(type, label, amount) {
    state.history.unshift({ type, label, amount, t: Date.now() });
    state.history = state.history.slice(0, 50);
  }

  function renderHistory() {
    const list = $("#historyList");
    const empty = $("#historyEmpty");
    if (!state.history.length) {
      empty.classList.remove("hidden");
      empty.textContent = currentUser ? "Пока нет операций — откройте первый кейс ◆" : "Войдите в аккаунт, чтобы видеть историю операций.";
      list.innerHTML = "";
      return;
    }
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
      const badgeBg = meta.glow.replace(/0\.\d+/, "0.12");
      const odds = c.tiers.map((t) => `
        <div class="odds-row">
          <span style="color:${t.color};font-weight:700">${t.chance}%</span>
          <span class="text-emerald-100/60">${t.label}</span>
          <span class="odds-bar"><span style="width:${t.chance}%;background:${t.color}"></span></span>
        </div>`).join("");
      return `<article class="case-card" data-id="${c.id}">
        <div class="case-glow" style="background:${meta.glow}"></div>
        <div class="flex items-center justify-between mb-2 relative z-[2]">
          <span class="rarity-badge" style="color:${meta.color};background:${badgeBg};border:1px solid ${meta.color}40">${c.rarity}</span>
          <span class="text-xs text-emerald-100/45">до ${fmt(c.max)} R$</span>
        </div>
        <img src="${c.img}" alt="${c.name}" class="case-img" loading="lazy" />
        <h3 class="font-display font-700 text-lg mt-2 relative z-[2]">${c.name}</h3>
        <div class="flex items-center justify-between mt-3 relative z-[2]">
          <div>
            <div class="text-xs text-emerald-100/45">Цена открытия</div>
            <div class="font-700 text-lg">${fmt(c.price)} R$</div>
          </div>
          <button class="btn-primary open-btn" data-id="${c.id}">Открыть за ${fmt(c.price)} R$</button>
        </div>
        <div class="odds-panel">
          <div class="text-xs font-700 text-emerald-200 mb-2 uppercase tracking-wide">Шансы выпадения</div>
          ${odds}
          <div class="text-[11px] text-emerald-100/40 mt-2">Окупается ~10% открытий. Играйте ответственно.</div>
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
      return { name: ns[Math.floor(Math.random() * ns.length)] + Math.floor(rand(1, 99)), img: c.img, amount: feedReward(c), rarity: c.rarity };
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
    if (!requireAuth("открывать кейсы")) return;
    activeCase = CASES.find((c) => c.id === id);
    if (!activeCase) return;
    $("#modalCaseName").textContent = activeCase.name + " · " + fmt(activeCase.price) + " R$";
    $("#resultBox").classList.add("hidden");
    $("#againBtn").classList.add("hidden");
    $("#spinBtn").classList.remove("hidden");
    refreshSpinBtn();
    buildIdleTrack();
    $("#openModal").classList.remove("hidden");
  }

  function refreshSpinBtn() {
    const can = state.balance >= activeCase.price;
    $("#spinBtn").disabled = false;
    $("#spinBtn").textContent = can
      ? "Открыть за " + fmt(activeCase.price) + " R$"
      : "Пополнить баланс";
    $("#spinBtn").dataset.mode = can ? "spin" : "topup";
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

  function onSpinClick() {
    if (spinning || !activeCase) return;
    if (!requireAuth("открывать кейсы")) { $("#openModal").classList.add("hidden"); return; }
    if (state.balance < activeCase.price) {
      toast("Недостаточно R$ — пополните баланс", true);
      $("#topupModal").classList.remove("hidden");
      return;
    }
    spin();
  }

  function spin() {
    spinning = true;
    $("#spinBtn").disabled = true;
    $("#spinBtn").textContent = "Открываем…";
    $("#resultBox").classList.add("hidden");

    // debit the case price up front
    state.balance -= activeCase.price;
    addHistory("Покупка", "Кейс: " + activeCase.name, -activeCase.price);
    save();
    syncBalance();

    const reward = weightedReward(activeCase);
    const CELL = 114; // 104 width + 10 gap
    const winIndex = 60;
    const track = $("#rouletteTrack");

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
    addHistory("Дроп", activeCase.name, reward);
    save();
    syncBalance();

    const net = reward - activeCase.price;
    const profit = net >= 0;

    $("#resultAmount").textContent = fmt(reward);
    const netEl = $("#resultNet");
    netEl.textContent = profit
      ? `Профит +${fmt(net)} R$ (цена ${fmt(activeCase.price)} R$)`
      : `В минус ${fmt(net)} R$ (цена ${fmt(activeCase.price)} R$)`;
    netEl.style.color = profit ? "#34d399" : "#fca5a5";

    $("#resultBox").classList.remove("hidden");
    const card = $("#openModal").querySelector(".modal-card");
    card.classList.add(profit ? "win-flash" : "lose-flash");
    setTimeout(() => card.classList.remove("win-flash", "lose-flash"), 700);

    if (profit) { confetti(); toast(`Профит +${fmt(net)} R$ из «${activeCase.name}»`); }
    else { toast(`Не окупился: ${fmt(net)} R$ из «${activeCase.name}»`, true); }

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
        if (!requireAuth("пополнить баланс")) { $("#topupModal").classList.add("hidden"); return; }
        const r = parseInt(b.dataset.robux, 10);
        state.balance += r;
        addHistory("Пополнение", "Пополнение баланса", r);
        save(); syncBalance();
        toast(`Баланс пополнен на +${fmt(r)} R$`);
        $("#topupModal").classList.add("hidden");
        if (activeCase && !$("#openModal").classList.contains("hidden")) refreshSpinBtn();
      });
    });
  }

  /* ---------------- withdraw ---------------- */
  function handleWithdraw(e) {
    e.preventDefault();
    const msg = $("#withdrawMsg");
    msg.classList.remove("hidden");

    if (!requireAuth("вывести Робуксы")) {
      msg.textContent = "Сначала войдите в аккаунт.";
      msg.style.color = "#fca5a5";
      return;
    }

    const nick = $("#wNick").value.trim();
    const amount = parseInt($("#wAmount").value, 10);

    if (!nick) { msg.textContent = "Укажите никнейм Roblox."; msg.style.color = "#fca5a5"; return; }
    if (!amount || amount < 100) { msg.textContent = "Минимальная сумма вывода — 100 R$."; msg.style.color = "#fca5a5"; toast("Минимум для вывода — 100 R$", true); return; }
    if (amount > state.balance) { msg.textContent = "Недостаточно средств на балансе."; msg.style.color = "#fca5a5"; toast("Недостаточно R$ на балансе", true); return; }

    state.balance -= amount;
    state.nick = nick;
    addHistory("Вывод", `Вывод → ${nick}`, -amount);
    save(); syncBalance();
    msg.textContent = `✓ Заявка на вывод ${fmt(amount)} R$ для «${nick}» принята. Ожидайте зачисления.`;
    msg.style.color = "#34d399";
    toast(`Вывод ${fmt(amount)} R$ отправлен на ${nick}`);
    $("#wAmount").value = "";
  }

  /* ---------------- auth modal ---------------- */
  let authMode = "login";

  function openAuth(mode) {
    setAuthMode(mode || "login");
    $("#authMsg").classList.add("hidden");
    $("#authForm").reset();
    $("#authModal").classList.remove("hidden");
    setTimeout(() => $("#aUser").focus(), 50);
  }

  function setAuthMode(mode) {
    authMode = mode;
    const isReg = mode === "register";
    $("#tabLogin").classList.toggle("is-active", !isReg);
    $("#tabRegister").classList.toggle("is-active", isReg);
    $("#nickField").classList.toggle("hidden", !isReg);
    $("#authSubmit").textContent = isReg ? "Создать аккаунт" : "Войти";
    $("#authMsg").classList.add("hidden");
  }

  function handleAuth(e) {
    e.preventDefault();
    const msg = $("#authMsg");
    msg.classList.remove("hidden");
    const user = $("#aUser").value.trim();
    const pass = $("#aPass").value;

    if (user.length < 3) { msg.textContent = "Логин — минимум 3 символа."; msg.style.color = "#fca5a5"; return; }
    if (pass.length < 4) { msg.textContent = "Пароль — минимум 4 символа."; msg.style.color = "#fca5a5"; return; }

    let res;
    if (authMode === "register") res = registerUser(user, pass, $("#aNick").value.trim());
    else res = loginUser(user, pass);

    if (!res.ok) { msg.textContent = res.msg; msg.style.color = "#fca5a5"; return; }

    updateAuthUI();
    syncBalance();
    $("#authModal").classList.add("hidden");
    toast(authMode === "register"
      ? `Аккаунт создан! Бонус +${fmt(WELCOME_BONUS)} R$`
      : `С возвращением, ${user}!`);
    if (activeCase && !$("#openModal").classList.contains("hidden")) refreshSpinBtn();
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

    // case modal controls
    $("#spinBtn").addEventListener("click", () => {
      if ($("#spinBtn").dataset.mode === "topup" && state.balance < (activeCase ? activeCase.price : 0)) {
        $("#topupModal").classList.remove("hidden");
        return;
      }
      onSpinClick();
    });
    $("#againBtn").addEventListener("click", () => openCaseModal(activeCase.id));
    $("#closeModal").addEventListener("click", () => { if (!spinning) $("#openModal").classList.add("hidden"); });
    $("#openModal").addEventListener("click", (e) => { if (e.target.id === "openModal" && !spinning) $("#openModal").classList.add("hidden"); });

    // topup
    const openTopup = () => { if (!requireAuth("пополнить баланс")) return; $("#topupModal").classList.remove("hidden"); };
    $("#topupBtn").addEventListener("click", openTopup);
    $("#topupBtn2").addEventListener("click", openTopup);
    $("#balanceChip").addEventListener("click", () => { currentUser ? openTopup() : openAuth("login"); });
    $("#closeTopup").addEventListener("click", () => $("#topupModal").classList.add("hidden"));
    $("#topupModal").addEventListener("click", (e) => { if (e.target.id === "topupModal") $("#topupModal").classList.add("hidden"); });

    // auth
    $("#authBtn").addEventListener("click", () => openAuth("login"));
    $("#userChip").addEventListener("click", () => { window.location.hash = "#profile"; });
    $("#logoutBtn").addEventListener("click", logoutUser);
    $("#closeAuth").addEventListener("click", () => $("#authModal").classList.add("hidden"));
    $("#authModal").addEventListener("click", (e) => { if (e.target.id === "authModal") $("#authModal").classList.add("hidden"); });
    $("#tabLogin").addEventListener("click", () => setAuthMode("login"));
    $("#tabRegister").addEventListener("click", () => setAuthMode("register"));
    $("#authForm").addEventListener("submit", handleAuth);

    // withdraw
    document.querySelectorAll(".quick-amt").forEach((b) => b.addEventListener("click", () => {
      $("#wAmount").value = b.dataset.amt === "max" ? Math.floor(state.balance) : b.dataset.amt;
    }));
    $("#withdrawForm").addEventListener("submit", handleWithdraw);

    // clear history
    $("#clearHistory").addEventListener("click", () => {
      if (!requireAuth("очистить историю")) return;
      state.history = []; state.opened = 0; state.best = 0;
      save(); syncBalance(); toast("История очищена");
    });

    // esc to close
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !spinning) {
        $("#openModal").classList.add("hidden");
        $("#topupModal").classList.add("hidden");
        $("#authModal").classList.add("hidden");
      }
    });
  }

  /* ---------------- init ---------------- */
  function init() {
    restoreSession();
    renderCases();
    renderReviews();
    renderFaq();
    renderTopup();
    seedFeed();
    startStats();
    updateAuthUI();
    syncBalance();
    bind();
    if (!currentUser) {
      setTimeout(() => toast("Создайте аккаунт и получите бонус +300 R$ ◆"), 1200);
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
