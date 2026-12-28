const STORAGE_KEY_RECORDS = "ecoledger_records_v2";
const STORAGE_KEY_SETTINGS = "ecoledger_settings_v2";

const ECO_TAGS = [
  { id: "transit", label: "🚇 大眾運輸", points: 10 },
  { id: "cup", label: "🥤 自備環保杯", points: 8 },
  { id: "bag", label: "🛍️ 自備購物袋", points: 6 },
  { id: "secondhand", label: "♻️ 二手交易", points: 15 },
  { id: "veggie", label: "🥗 低碳蔬食", points: 12 },
];

const OASIS_LEVELS = [
  { min: 0, icon: "🌱", name: "Lv.1 希望種子", next: 30 },
  { min: 30, icon: "🌿", name: "Lv.2 新生嫩芽", next: 70 },
  { min: 70, icon: "🌳", name: "Lv.3 森林灌木", next: 120 },
  { min: 120, icon: "🏝️", name: "Lv.4 繁茂綠洲", next: 200 },
];

const BADGES = [
  {
    id: "plastic_pioneer",
    icon: "🥤",
    name: "減塑先鋒",
    desc: "使用環保杯或購物袋滿 2 次",
    check: (recs) =>
      recs.filter((r) => (r.ecoTags || []).some((t) => t === "cup" || t === "bag")).length >= 2,
  },
  {
    id: "transit_hero",
    icon: "🚇",
    name: "低碳通勤達人",
    desc: "搭乘大眾運輸滿 2 次",
    check: (recs) =>
      recs.filter((r) => (r.ecoTags || []).includes("transit")).length >= 2,
  },
  {
    id: "eco_saver",
    icon: "♻️",
    name: "循環生活家",
    desc: "完成至少 1 筆二手交易",
    check: (recs) => recs.some((r) => (r.ecoTags || []).includes("secondhand")),
  },
  {
    id: "habit_builder",
    icon: "📘",
    name: "記帳小能手",
    desc: "累計紀錄達 5 筆收支",
    check: (recs) => recs.length >= 5,
  },
];

const memoryStorage = {};
function safeGetItem(key) {
  try { return window.localStorage.getItem(key); } catch { return memoryStorage[key] || null; }
}
function safeSetItem(key, val) {
  try { window.localStorage.setItem(key, val); } catch { memoryStorage[key] = val; }
}
function loadJSON(key, fallback) {
  try { const raw = safeGetItem(key); return raw ? JSON.parse(raw) : fallback; } catch { return fallback; }
}

let records = loadJSON(STORAGE_KEY_RECORDS, []);
let settings = loadJSON(STORAGE_KEY_SETTINGS, { budget: 8000, unlockedBadges: [] });
let currentType = "expense";
let selectedEcoTags = [];
let categoryChart = null;
let trendChart = null;

const el = (id) => document.getElementById(id);
const todayStr = () => new Date().toISOString().split("T")[0];

function saveState() {
  safeSetItem(STORAGE_KEY_RECORDS, JSON.stringify(records));
  safeSetItem(STORAGE_KEY_SETTINGS, JSON.stringify(settings));
}

function showToast(msg) {
  const container = el("toastContainer");
  if (!container) return;
  const div = document.createElement("div");
  div.className = "toast";
  div.textContent = msg;
  container.appendChild(div);
  setTimeout(() => div.remove(), 3200);
}

function syncTypeUI() {
  document.querySelectorAll(".toggle-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.type === currentType);
  });
  const ecoSection = el("ecoSection");
  if (ecoSection) ecoSection.style.display = currentType === "expense" ? "block" : "none";
}

function renderEcoTagButtons() {
  const container = el("ecoTagsContainer");
  if (!container) return;
  container.innerHTML = "";
  ECO_TAGS.forEach((tag) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `eco-tag-btn ${selectedEcoTags.includes(tag.id) ? "selected" : ""}`;
    btn.textContent = `${tag.label} (+${tag.points})`;
    btn.addEventListener("click", () => {
      selectedEcoTags = selectedEcoTags.includes(tag.id)
        ? selectedEcoTags.filter((t) => t !== tag.id)
        : [...selectedEcoTags, tag.id];
      renderEcoTagButtons();
    });
    container.appendChild(btn);
  });
}

function renderSummary() {
  const expenses = records.filter((r) => r.type === "expense");
  const incomes = records.filter((r) => r.type === "income");
  const totalExpense = expenses.reduce((s, r) => s + Number(r.amount || 0), 0);
  const totalIncome = incomes.reduce((s, r) => s + Number(r.amount || 0), 0);
  const ecoRatio = expenses.length
    ? Math.round((expenses.filter((r) => (r.ecoTags || []).length > 0).length / expenses.length) * 100)
    : 0;
  const totalPoints = records.reduce((s, r) => s + Number(r.ecoPoints || 0), 0);

  el("totalExpense").textContent = `$${totalExpense.toLocaleString()}`;
  el("totalIncome").textContent = `$${totalIncome.toLocaleString()}`;
  el("ecoRatio").textContent = `${ecoRatio}%`;
  el("ecoPointsText").textContent = `${totalPoints} 綠色點數`;
  el("budgetInput").value = settings.budget;

  let stage = OASIS_LEVELS[0];
  for (const lv of OASIS_LEVELS) if (totalPoints >= lv.min) stage = lv;
  el("oasisEmoji").textContent = stage.icon;
  el("oasisIcon").textContent = stage.icon;
  el("oasisLevelTag").textContent = stage.name;
  const pct = Math.min(100, Math.round(((totalPoints - stage.min) / (stage.next - stage.min)) * 100));
  el("oasisProgress").style.width = `${Math.max(0, pct)}%`;
  el("oasisHint").textContent =
    totalPoints >= 120
      ? "太棒了！你的個人綠洲已經繁茂成長！"
      : `距離下一階段還差 ${Math.max(0, stage.next - totalPoints)} 點`;

  const ratio = settings.budget > 0 ? totalExpense / settings.budget : 0;
  const usagePct = Math.round(ratio * 100);
  document.body.classList.remove("theme-safe", "theme-warn", "theme-danger");
  if (ratio >= 1) {
    document.body.classList.add("theme-danger");
    el("tempLabel").textContent = `高溫超支警示（${usagePct}%）`;
  } else if (ratio >= 0.8) {
    document.body.classList.add("theme-warn");
    el("tempLabel").textContent = `預算升溫提醒（${usagePct}%）`;
  } else {
    document.body.classList.add("theme-safe");
    el("tempLabel").textContent = `預算狀態：清新森林（${usagePct}%）`;
  }
}

function checkAndRenderBadges(notifyNew = false) {
  const grid = el("badgesGrid");
  if (!grid) return;
  grid.innerHTML = "";
  let unlockedCount = 0;

  BADGES.forEach((badge) => {
    const ok = badge.check(records);
    if (ok) {
      unlockedCount++;
      if (notifyNew && !settings.unlockedBadges.includes(badge.id)) {
        settings.unlockedBadges.push(badge.id);
        saveState();
        showToast(`🎉 解鎖徽章：${badge.icon} ${badge.name}`);
      }
    }
    const div = document.createElement("div");
    div.className = `badge-item ${ok ? "unlocked" : ""}`;
    div.innerHTML = `<div class="badge-icon">${badge.icon}</div><div><div class="badge-name">${badge.name}</div><div class="badge-desc">${badge.desc}</div></div>`;
    grid.appendChild(div);
  });
  el("badgeCount").textContent = `${unlockedCount} / ${BADGES.length} 已解鎖`;
}

function renderRecords() {
  const filter = el("filterType").value;
  let filtered = [...records].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  if (filter === "expense") filtered = filtered.filter((r) => r.type === "expense");
  if (filter === "income") filtered = filtered.filter((r) => r.type === "income");
  if (filter === "eco") filtered = filtered.filter((r) => (r.ecoTags || []).length > 0);

  const list = el("recordList");
  list.innerHTML = "";
  if (!filtered.length) {
    list.innerHTML = `<div class="empty-state">目前沒有符合條件的紀錄，點左邊新增一筆，或按右上角「載入範例」吧！</div>`;
    return;
  }

  filtered.forEach((r) => {
    const tags = (r.ecoTags || [])
      .map((id) => {
        const found = ECO_TAGS.find((t) => t.id === id);
        return found ? `<span class="mini-tag">${found.label}</span>` : "";
      })
      .join("");
    const item = document.createElement("div");
    item.className = "record-item";
    item.innerHTML = `
      <div class="record-main">
        <div class="record-title">${r.note || r.category}</div>
        <div class="record-meta"><span>${r.date}</span><span>· ${r.category}</span>${tags}</div>
      </div>
      <div class="record-right">
        <span class="record-amount ${r.type}">${r.type === "expense" ? "-" : "+"}$${Number(r.amount).toLocaleString()}</span>
        <button type="button" class="del-btn" title="刪除">✕</button>
      </div>`;
    item.querySelector(".del-btn").addEventListener("click", () => {
      records = records.filter((x) => x.id !== r.id);
      saveState();
      renderAll(false);
      showToast("已刪除紀錄");
    });
    list.appendChild(item);
  });
}

function renderCharts() {
  if (typeof window.Chart !== "function") return;
  const expenses = records.filter((r) => r.type === "expense");
  const catMap = {};
  expenses.forEach((r) => {
    catMap[r.category] = (catMap[r.category] || 0) + Number(r.amount || 0);
  });

  if (categoryChart) categoryChart.destroy();
  categoryChart = new Chart(el("categoryChart"), {
    type: "doughnut",
    data: {
      labels: Object.keys(catMap).length ? Object.keys(catMap) : ["尚無支出"],
      datasets: [{
        data: Object.values(catMap).length ? Object.values(catMap) : [1],
        backgroundColor: ["#2ea366", "#58b88a", "#9ed6b8", "#f0b429", "#e8705f", "#7a9e8f"],
        borderWidth: 2,
        borderColor: "#fff",
      }],
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: "bottom" } } },
  });

  const days = [];
  const dailyTotals = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().split("T")[0];
    days.push(key.slice(5));
    dailyTotals.push(expenses.filter((r) => r.date === key).reduce((s, r) => s + Number(r.amount || 0), 0));
  }

  if (trendChart) trendChart.destroy();
  trendChart = new Chart(el("trendChart"), {
    type: "bar",
    data: {
      labels: days,
      datasets: [{ label: "支出 (NT$)", data: dailyTotals, backgroundColor: "#2ea366", borderRadius: 6 }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
    },
  });
}

function renderAll(notifyNew = false) {
  renderSummary();
  checkAndRenderBadges(notifyNew);
  renderRecords();
  renderCharts();
}

document.addEventListener("click", (e) => {
  const toggleBtn = e.target.closest(".toggle-btn");
  if (!toggleBtn) return;
  currentType = toggleBtn.dataset.type || "expense";
  if (currentType === "income" && el("category").value === "飲食") {
    el("category").value = "薪資/打工";
  }
  syncTypeUI();
});

el("recordForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const amount = Number(el("amount").value);
  if (!Number.isFinite(amount) || amount <= 0) {
    showToast("請輸入大於 0 的金額");
    return;
  }
  const tags = currentType === "expense" ? [...selectedEcoTags] : [];
  const ecoPoints = tags.reduce((sum, id) => sum + (ECO_TAGS.find((x) => x.id === id)?.points || 0), 0);

  records.push({
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type: currentType,
    amount,
    category: el("category").value,
    date: el("date").value || todayStr(),
    note: el("note").value.trim(),
    ecoTags: tags,
    ecoPoints,
  });

  saveState();
  selectedEcoTags = [];
  renderEcoTagButtons();
  el("amount").value = "";
  el("note").value = "";
  renderAll(true);
  showToast(currentType === "income" ? "已儲存收入紀錄" : ecoPoints > 0 ? `已儲存！獲得 +${ecoPoints} 綠色點數` : "已儲存紀錄");
});

el("saveBudgetBtn").addEventListener("click", () => {
  const val = Number(el("budgetInput").value);
  if (val > 0) {
    settings.budget = val;
    saveState();
    renderSummary();
    showToast(`預算已更新為 $${val.toLocaleString()}`);
  }
});

el("filterType").addEventListener("change", renderRecords);

el("clearAllBtn").addEventListener("click", () => {
  if (!confirm("確定要清空所有記帳資料嗎？")) return;
  records = [];
  settings.unlockedBadges = [];
  saveState();
  renderAll(false);
  showToast("已清空所有資料");
});

el("seedBtn").addEventListener("click", () => {
  const d = (offset) => {
    const x = new Date();
    x.setDate(x.getDate() - offset);
    return x.toISOString().split("T")[0];
  };
  records = [
    { id: "s1", type: "income", amount: 12000, category: "薪資/打工", date: d(5), note: "生活費/打工", ecoTags: [], ecoPoints: 0 },
    { id: "s2", type: "expense", amount: 110, category: "飲食", date: d(4), note: "蔬食便當＋自備杯", ecoTags: ["veggie", "cup"], ecoPoints: 20 },
    { id: "s3", type: "expense", amount: 45, category: "交通", date: d(3), note: "台中公車/捷運", ecoTags: ["transit"], ecoPoints: 10 },
    { id: "s4", type: "expense", amount: 650, category: "購物", date: d(2), note: "二手教科書", ecoTags: ["secondhand", "bag"], ecoPoints: 21 },
    { id: "s5", type: "expense", amount: 30, category: "交通", date: d(1), note: "搭捷運上學", ecoTags: ["transit"], ecoPoints: 10 },
    { id: "s6", type: "expense", amount: 95, category: "飲食", date: d(0), note: "手搖飲折價", ecoTags: ["cup"], ecoPoints: 8 },
  ];
  saveState();
  renderAll(true);
  showToast("已載入 Demo 範例資料！");
});

el("exportBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify({ settings, records }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `ecoledger-backup-${todayStr()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast("已匯出 JSON 備份檔");
});

if (el("date") && !el("date").value) el("date").value = todayStr();
syncTypeUI();
renderEcoTagButtons();
renderAll(false);
