import {
  api,
  clearSession,
  getStoredTokens,
  getStoredUser,
  refreshAccessToken,
  setStoredTokens,
  setStoredUser,
} from "./api.js";
import { getApiBaseUrl, setApiBaseUrl } from "./config.js";

const PIZZA_META = {
  SMALL: { label: "Small", inches: '10"', price: 11 },
  MEDIUM: { label: "Medium", inches: '12"', price: 15 },
  LARGE: { label: "Large", inches: '14"', price: 19 },
  EXTRA_LARGE: { label: "Extra Large", inches: '16"', price: 24 },
};

const state = {
  view: "studio",
  size: "MEDIUM",
  quantity: 2,
  user: getStoredUser(),
  myOrders: [],
  staffOrders: [],
  myFilter: "ALL",
  staffFilter: "ALL",
  authMode: "login",
  editingOrderId: null,
  editQty: 1,
  pendingActionAfterAuth: null,
};

const el = (id) => document.getElementById(id);

function formatMoney(amount) {
  return `$${Number(amount).toFixed(2)}`;
}

function normalizeField(val) {
  if (val && typeof val === "object" && "code" in val) return val.code;
  return String(val ?? "");
}

function showToast(message, type = "info") {
  const container = el("toastContainer");
  const toast = document.createElement("div");
  toast.className = `toast is-${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateY(8px)";
    toast.style.transition = "all 0.25s ease";
    setTimeout(() => toast.remove(), 260);
  }, 3400);
}

// ==================== EMBER CONFETTI BURST ====================
function launchEmberBurst() {
  const canvas = el("emberCanvas");
  const ctx = canvas.getContext("2d");
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const colors = ["#ff6424", "#ffb347", "#fde68a", "#22c55e", "#ffffff"];
  const particles = Array.from({ length: 65 }, () => ({
    x: canvas.width / 2 + (Math.random() - 0.5) * 140,
    y: canvas.height * 0.58,
    vx: (Math.random() - 0.5) * 12,
    vy: -Math.random() * 13 - 4,
    size: Math.random() * 6 + 3,
    color: colors[Math.floor(Math.random() * colors.length)],
    alpha: 1,
  }));

  let frame = 0;
  function tick() {
    frame += 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles.forEach((p) => {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.34;
      p.alpha -= 0.015;
      if (p.alpha > 0) {
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    if (frame < 80) {
      requestAnimationFrame(tick);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }
  requestAnimationFrame(tick);
}

// ==================== NAV INDICATOR & VIEW SWITCHER ====================
function updateNavIndicator() {
  const activeTab = document.querySelector(`.nav-tab[data-view="${state.view}"]`);
  const indicator = el("navIndicator");
  if (!activeTab || !indicator || activeTab.classList.contains("is-hidden")) return;
  indicator.style.width = `${activeTab.offsetWidth}px`;
  indicator.style.transform = `translateX(${activeTab.offsetLeft - 5}px)`;
}

function switchView(viewName) {
  if (viewName === "staff" && !state.user?.is_staff) {
    showToast("Staff privileges required for Kitchen Staff view.", "error");
    return;
  }

  state.view = viewName;
  document.querySelectorAll(".nav-tab").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.view === viewName);
  });
  document.querySelectorAll(".view-section").forEach((sec) => {
    sec.classList.remove("is-active");
  });

  if (viewName === "studio") el("viewStudio").classList.add("is-active");
  if (viewName === "orders") {
    el("viewOrders").classList.add("is-active");
    loadMyOrders();
  }
  if (viewName === "staff") {
    el("viewStaff").classList.add("is-active");
    loadStaffOrders();
  }

  requestAnimationFrame(updateNavIndicator);
}

// ==================== STUDIO STATE & ANIMATION ====================
function updateStudioUI(animateToppings = false) {
  const meta = PIZZA_META[state.size];
  const total = meta.price * state.quantity;

  el("pizzaSizeBadge").textContent = `${state.size} • ${meta.inches} ARTISAN`;
  el("pizzaQtyBadge").textContent = `${state.quantity} × ${state.quantity === 1 ? "BOX" : "BOXES"}`;
  el("pizzaPriceTicker").textContent = formatMoney(total);

  const svgWrap = el("pizzaSvgWrap");
  svgWrap.className = `pizza-svg-wrap size-${state.size}`;
  if (animateToppings) {
    svgWrap.classList.remove("is-bouncing");
    void svgWrap.offsetWidth;
    svgWrap.classList.add("is-bouncing");
  }

  document.querySelectorAll("#sizeCardsGrid .size-card").forEach((card) => {
    card.classList.toggle("is-selected", card.dataset.size === state.size);
  });

  el("qtyValue").textContent = String(state.quantity);
  document.querySelectorAll("#qtyQuickPicks .chip-btn").forEach((btn) => {
    btn.classList.toggle("is-active", Number(btn.dataset.qty) === state.quantity);
  });

  el("summarySizeLabel").textContent = `${state.size} (${meta.inches})`;
  el("summaryUnitPrice").textContent = formatMoney(meta.price);
  el("summaryQtyLabel").textContent = String(state.quantity);
  el("summaryTotalPrice").textContent = formatMoney(total);
}

// ==================== AUTH & SESSION UI ====================
function renderAuthState() {
  const isLoggedIn = Boolean(getStoredTokens()?.access_token && state.user);
  el("authGuestActions").classList.toggle("is-hidden", isLoggedIn);
  el("authUserActions").classList.toggle("is-hidden", !isLoggedIn);

  const staffTab = el("tabBtnStaff");
  staffTab.classList.toggle("is-hidden", !state.user?.is_staff);

  if (isLoggedIn) {
    const username = state.user.username || "User";
    el("userAvatar").textContent = username.slice(0, 1).toUpperCase();
    el("userDisplayName").textContent = username;
    const roleBadge = el("userRoleBadge");
    roleBadge.textContent = state.user.is_staff ? "Staff" : "Customer";
    roleBadge.classList.toggle("is-staff", Boolean(state.user.is_staff));
  } else if (state.view === "staff") {
    switchView("studio");
  }

  requestAnimationFrame(updateNavIndicator);
}

async function syncUserProfile() {
  const tokens = getStoredTokens();
  if (!tokens?.access_token) {
    state.user = null;
    renderAuthState();
    return;
  }
  try {
    const profile = await api.me();
    state.user = profile;
    setStoredUser(profile);
  } catch {
    clearSession();
    state.user = null;
  }
  renderAuthState();
}

function openAuthModal(mode = "login") {
  state.authMode = mode;
  el("authModal").classList.remove("is-hidden");
  el("authErrorBox").classList.add("is-hidden");

  const isSignup = mode === "signup";
  el("authTabLogin").classList.toggle("is-active", !isSignup);
  el("authTabSignup").classList.toggle("is-active", isSignup);
  el("authEmailGroup").classList.toggle("is-hidden", !isSignup);
  el("authStaffGroup").classList.toggle("is-hidden", !isSignup);
  el("authEmail").required = isSignup;
  el("authModalTitle").textContent = isSignup ? "Join Forno Vivo" : "Welcome Back to Forno Vivo";
  el("authSubmitBtn").textContent = isSignup ? "Create Account & Sign In" : "Sign In";
}

function closeAuthModal() {
  el("authModal").classList.add("is-hidden");
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  const errorBox = el("authErrorBox");
  errorBox.classList.add("is-hidden");

  const username = el("authUsername").value.trim();
  const password = el("authPassword").value;
  const email = el("authEmail").value.trim();
  const isStaff = el("authIsStaff").checked;

  const submitBtn = el("authSubmitBtn");
  submitBtn.disabled = true;

  try {
    if (state.authMode === "signup") {
      await api.signup({
        username,
        email,
        password,
        is_active: true,
        is_staff: isStaff,
      });
      showToast("Account created! Signing you in...", "success");
    }

    const loginRes = await api.login({ username, password });
    setStoredTokens({
      access_token: loginRes.access_token,
      refresh_token: loginRes.refresh_token,
    });

    const profile = loginRes.user || (await api.me());
    state.user = profile;
    setStoredUser(profile);
    renderAuthState();
    closeAuthModal();
    el("authForm").reset();
    showToast(`Welcome, ${profile.username}!`, "success");

    if (state.pendingActionAfterAuth) {
      const action = state.pendingActionAfterAuth;
      state.pendingActionAfterAuth = null;
      await action();
    } else if (state.view === "orders") {
      await loadMyOrders();
    } else if (state.view === "staff" && profile.is_staff) {
      await loadStaffOrders();
    }
  } catch (err) {
    errorBox.textContent = err.message;
    errorBox.classList.remove("is-hidden");
  } finally {
    submitBtn.disabled = false;
  }
}

// ==================== PLACE & RENDER ORDERS ====================
async function handlePlaceOrder() {
  if (!getStoredTokens()?.access_token) {
    state.pendingActionAfterAuth = handlePlaceOrder;
    showToast("Sign in to fire up your pizza order!", "info");
    openAuthModal("login");
    return;
  }

  const btn = el("placeOrderBtn");
  btn.disabled = true;

  try {
    const created = await api.placeOrder({
      quantity: state.quantity,
      pizza_size: state.size,
    });
    launchEmberBurst();
    const sizeCode = normalizeField(created.pizza_size);
    const statusCode = normalizeField(created.status);
    el("orderSuccessDetails").textContent = `Order #${created.id} • ${created.quantity}× ${sizeCode} is now ${statusCode}.`;
    el("orderSuccessBanner").classList.remove("is-hidden");
    showToast(`Order #${created.id} placed!`, "success");
  } catch (err) {
    showToast(err.message, "error");
  } finally {
    btn.disabled = false;
  }
}

function buildPipelineHtml(statusCode) {
  if (statusCode === "cancelled") {
    return `<div class="pipeline"><div class="pipe-step">Cancelled</div><div class="pipe-step"></div><div class="pipe-step"></div></div>`;
  }
  const stageMap = { pending: 0, in_progress: 1, completed: 2 };
  const idx = stageMap[statusCode] ?? 0;
  const labels = ["Pending", "In Oven", "Delivered"];

  return `
    <div class="pipeline">
      ${labels
        .map((label, i) => {
          let cls = "";
          if (i < idx || (idx === 2 && i === 2)) cls = "is-done";
          else if (i === idx) cls = "is-current";
          return `<div class="pipe-step ${cls}">${label}</div>`;
        })
        .join("")}
    </div>
  `;
}

function renderOrdersList(containerId, orders, isStaffView = false) {
  const container = el(containerId);
  if (!getStoredTokens()?.access_token) {
    container.innerHTML = `
      <div class="glass-card empty-state">
        <h3>Sign in to view orders</h3>
        <p>Your pizza orders are protected by JWT Bearer authentication.</p>
        <button type="button" class="btn btn-primary" data-open-auth="login">Sign In Now</button>
      </div>
    `;
    container.querySelector("[data-open-auth]")?.addEventListener("click", () => openAuthModal("login"));
    return;
  }

  if (!orders.length) {
    container.innerHTML = `
      <div class="glass-card empty-state">
        <h3>No matching orders yet</h3>
        <p>${isStaffView ? "The kitchen queue is currently clear." : "Head to Order Studio to bake your first Neapolitan pie."}</p>
        ${!isStaffView ? `<button type="button" class="btn btn-primary" id="emptyGoStudioBtn">Go to Order Studio</button>` : ""}
      </div>
    `;
    el("emptyGoStudioBtn")?.addEventListener("click", () => switchView("studio"));
    return;
  }

  container.innerHTML = orders
    .map((order, idx) => {
      const sizeCode = normalizeField(order.pizza_size);
      const statusCode = normalizeField(order.status);
      const meta = PIZZA_META[sizeCode] || PIZZA_META.MEDIUM;
      const total = meta.price * Number(order.quantity || 1);
      const ownerLabel = isStaffView && order.username ? ` • Customer: ${order.username}` : "";

      const staffControls = isStaffView
        ? `
          <div class="staff-status-bar">
            ${["pending", "in_progress", "completed", "cancelled"]
              .map(
                (st) => `
                  <button
                    type="button"
                    class="staff-status-btn ${statusCode === st ? "is-current" : ""}"
                    data-staff-status="${st}"
                    data-order-id="${order.id}"
                  >${st.replace("_", " ")}</button>
                `
              )
              .join("")}
          </div>
        `
        : "";

      return `
        <article class="glass-card order-card" style="--stagger: ${Math.min(idx * 55, 360)}ms">
          <div class="order-top">
            <span class="order-id">ORDER #${order.id}${ownerLabel}</span>
            <span class="status-badge status-${statusCode}">${statusCode.replace("_", " ")}</span>
          </div>
          <div class="order-body">
            <div class="order-specs">
              <strong>${order.quantity}× ${meta.label} (${sizeCode})</strong>
              <span>${meta.inches} Hand-stretched • ${formatMoney(meta.price)} each</span>
            </div>
            <div class="order-price">${formatMoney(total)}</div>
          </div>
          ${buildPipelineHtml(statusCode)}
          ${staffControls}
          <div class="order-actions">
            <button type="button" class="btn btn-ghost btn-sm" data-edit-id="${order.id}">Edit Size / Qty</button>
            <button type="button" class="btn btn-danger btn-sm" data-delete-id="${order.id}">Delete</button>
          </div>
        </article>
      `;
    })
    .join("");

  container.querySelectorAll("[data-edit-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = Number(btn.dataset.editId);
      const target = orders.find((o) => o.id === id);
      if (target) openEditModal(target);
    });
  });

  container.querySelectorAll("[data-delete-id]").forEach((btn) => {
    btn.addEventListener("click", () => handleDeleteOrder(Number(btn.dataset.deleteId), isStaffView));
  });

  container.querySelectorAll("[data-staff-status]").forEach((btn) => {
    btn.addEventListener("click", () =>
      handleStaffStatusChange(Number(btn.dataset.orderId), btn.dataset.staffStatus)
    );
  });
}

function showSkeletons(containerId) {
  el(containerId).innerHTML = `
    <div class="skeleton-card"></div>
    <div class="skeleton-card"></div>
    <div class="skeleton-card"></div>
  `;
}

async function loadMyOrders() {
  if (!getStoredTokens()?.access_token) {
    state.myOrders = [];
    renderMyOrdersStats([]);
    renderOrdersList("myOrdersContainer", [], false);
    return;
  }

  showSkeletons("myOrdersContainer");
  try {
    const orders = await api.getUserOrders();
    state.myOrders = Array.isArray(orders) ? orders : [];
    renderMyOrdersStats(state.myOrders);
    applyMyOrdersFilter();
  } catch (err) {
    showToast(err.message, "error");
    renderOrdersList("myOrdersContainer", [], false);
  }
}

function renderMyOrdersStats(orders) {
  const active = orders.filter((o) => ["pending", "in_progress"].includes(normalizeField(o.status))).length;
  const done = orders.filter((o) => normalizeField(o.status) === "completed").length;
  el("statMyTotal").textContent = String(orders.length);
  el("statMyActive").textContent = String(active);
  el("statMyDone").textContent = String(done);
}

function applyMyOrdersFilter() {
  const filtered =
    state.myFilter === "ALL"
      ? state.myOrders
      : state.myOrders.filter((o) => normalizeField(o.status) === state.myFilter);
  renderOrdersList("myOrdersContainer", filtered, false);
}

async function handleSearchMyOrder() {
  const id = Number(el("myOrderSearchInput").value);
  if (!id) {
    applyMyOrdersFilter();
    return;
  }
  showSkeletons("myOrdersContainer");
  try {
    const order = await api.getUserOrderById(id);
    renderOrdersList("myOrdersContainer", order ? [order] : [], false);
  } catch (err) {
    showToast(err.message, "error");
    renderOrdersList("myOrdersContainer", [], false);
  }
}

// ==================== KITCHEN STAFF ACTIONS ====================
async function loadStaffOrders() {
  if (!state.user?.is_staff) {
    el("staffGateNotice").classList.remove("is-hidden");
    el("staffDashboard").classList.add("is-hidden");
    return;
  }
  el("staffGateNotice").classList.add("is-hidden");
  el("staffDashboard").classList.remove("is-hidden");

  showSkeletons("staffOrdersContainer");
  try {
    const orders = await api.getAllOrders();
    state.staffOrders = Array.isArray(orders) ? orders : [];
    renderStaffStats(state.staffOrders);
    applyStaffFilter();
  } catch (err) {
    showToast(err.message, "error");
    renderOrdersList("staffOrdersContainer", [], true);
  }
}

function renderStaffStats(orders) {
  const pending = orders.filter((o) => normalizeField(o.status) === "pending").length;
  const progress = orders.filter((o) => normalizeField(o.status) === "in_progress").length;
  const completed = orders.filter((o) => normalizeField(o.status) === "completed").length;
  const pizzas = orders.reduce((sum, o) => sum + Number(o.quantity || 0), 0);

  el("staffStatPending").textContent = String(pending);
  el("staffStatProgress").textContent = String(progress);
  el("staffStatCompleted").textContent = String(completed);
  el("staffStatTotalPizzas").textContent = String(pizzas);
}

function applyStaffFilter() {
  const filtered =
    state.staffFilter === "ALL"
      ? state.staffOrders
      : state.staffOrders.filter((o) => normalizeField(o.status) === state.staffFilter);
  renderOrdersList("staffOrdersContainer", filtered, true);
}

async function handleSearchStaffOrder() {
  const id = Number(el("staffOrderSearchInput").value);
  if (!id) {
    applyStaffFilter();
    return;
  }
  showSkeletons("staffOrdersContainer");
  try {
    const order = await api.getOrderByIdStaff(id);
    renderOrdersList("staffOrdersContainer", order ? [order] : [], true);
  } catch (err) {
    showToast(err.message, "error");
    renderOrdersList("staffOrdersContainer", [], true);
  }
}

async function handleStaffStatusChange(orderId, newStatus) {
  try {
    await api.updateOrderStatus(orderId, newStatus);
    showToast(`Order #${orderId} updated to ${newStatus.replace("_", " ")}`, "success");
    await loadStaffOrders();
  } catch (err) {
    showToast(err.message, "error");
  }
}

// ==================== EDIT & DELETE MODALS ====================
function openEditModal(order) {
  state.editingOrderId = order.id;
  state.editQty = Number(order.quantity || 1);
  el("editOrderIdLabel").textContent = `#${order.id}`;
  el("editSizeSelect").value = normalizeField(order.pizza_size) || "MEDIUM";
  el("editQtyValue").textContent = String(state.editQty);
  el("editErrorBox").classList.add("is-hidden");
  updateEditPreview();
  el("editModal").classList.remove("is-hidden");
}

function updateEditPreview() {
  const size = el("editSizeSelect").value;
  const meta = PIZZA_META[size] || PIZZA_META.MEDIUM;
  el("editTotalPreview").textContent = formatMoney(meta.price * state.editQty);
}

async function handleEditSubmit(e) {
  e.preventDefault();
  const errorBox = el("editErrorBox");
  errorBox.classList.add("is-hidden");

  try {
    await api.updateOrder(state.editingOrderId, {
      quantity: state.editQty,
      pizza_size: el("editSizeSelect").value,
    });
    el("editModal").classList.add("is-hidden");
    showToast(`Order #${state.editingOrderId} updated!`, "success");
    if (state.view === "staff") await loadStaffOrders();
    else await loadMyOrders();
  } catch (err) {
    errorBox.textContent = err.message;
    errorBox.classList.remove("is-hidden");
  }
}

async function handleDeleteOrder(orderId, isStaffView) {
  try {
    await api.deleteOrder(orderId);
    showToast(`Order #${orderId} deleted.`, "info");
    if (isStaffView) await loadStaffOrders();
    else await loadMyOrders();
  } catch (err) {
    showToast(err.message, "error");
  }
}

// ==================== API HEALTH CHECK ====================
async function checkApiHealth() {
  const dot = el("apiStatusDot");
  const label = el("apiStatusLabel");
  dot.className = "status-dot";
  label.textContent = "Checking API...";

  try {
    await api.health();
    dot.classList.add("is-online");
    label.textContent = "API Online";
  } catch {
    dot.classList.add("is-offline");
    label.textContent = "API Offline";
  }
}

// ==================== EVENT WIRING ====================
function bindEvents() {
  window.addEventListener("resize", updateNavIndicator);
  window.addEventListener("auth:expired", () => {
    state.user = null;
    renderAuthState();
    showToast("Session expired. Please sign in again.", "error");
  });

  el("brandHomeLink").addEventListener("click", (e) => {
    e.preventDefault();
    switchView("studio");
  });

  document.querySelectorAll(".nav-tab").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });

  // Studio interactions
  document.querySelectorAll("#sizeCardsGrid .size-card").forEach((card) => {
    card.addEventListener("click", () => {
      state.size = card.dataset.size;
      updateStudioUI(true);
    });
  });

  el("qtyMinusBtn").addEventListener("click", () => {
    if (state.quantity > 1) {
      state.quantity -= 1;
      updateStudioUI(false);
    }
  });

  el("qtyPlusBtn").addEventListener("click", () => {
    if (state.quantity < 20) {
      state.quantity += 1;
      updateStudioUI(false);
    }
  });

  document.querySelectorAll("#qtyQuickPicks .chip-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.quantity = Number(btn.dataset.qty);
      updateStudioUI(false);
    });
  });

  el("placeOrderBtn").addEventListener("click", handlePlaceOrder);
  el("viewMyOrdersFromBanner").addEventListener("click", () => switchView("orders"));

  // Auth modal & session buttons
  el("openLoginBtn").addEventListener("click", () => openAuthModal("login"));
  el("openSignupBtn").addEventListener("click", () => openAuthModal("signup"));
  el("closeAuthModalBtn").addEventListener("click", closeAuthModal);
  el("authTabLogin").addEventListener("click", () => openAuthModal("login"));
  el("authTabSignup").addEventListener("click", () => openAuthModal("signup"));
  el("authForm").addEventListener("submit", handleAuthSubmit);

  el("logoutBtn").addEventListener("click", () => {
    clearSession();
    state.user = null;
    state.myOrders = [];
    state.staffOrders = [];
    renderAuthState();
    if (state.view === "orders") renderOrdersList("myOrdersContainer", [], false);
    showToast("Signed out cleanly.", "info");
  });

  el("refreshTokenBtn").addEventListener("click", async () => {
    try {
      await refreshAccessToken();
      showToast("Access token refreshed via /auth/refresh!", "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  // My orders toolbar
  el("refreshMyOrdersBtn").addEventListener("click", loadMyOrders);
  el("myOrderSearchBtn").addEventListener("click", handleSearchMyOrder);
  el("myOrderResetBtn").addEventListener("click", () => {
    el("myOrderSearchInput").value = "";
    applyMyOrdersFilter();
  });
  document.querySelectorAll("#myStatusFilters .filter-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      state.myFilter = pill.dataset.status;
      document.querySelectorAll("#myStatusFilters .filter-pill").forEach((p) => {
        p.classList.toggle("is-active", p === pill);
      });
      applyMyOrdersFilter();
    });
  });

  // Staff toolbar
  el("refreshStaffOrdersBtn").addEventListener("click", loadStaffOrders);
  el("staffOrderSearchBtn").addEventListener("click", handleSearchStaffOrder);
  el("staffOrderResetBtn").addEventListener("click", () => {
    el("staffOrderSearchInput").value = "";
    applyStaffFilter();
  });
  document.querySelectorAll("#staffStatusFilters .filter-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      state.staffFilter = pill.dataset.status;
      document.querySelectorAll("#staffStatusFilters .filter-pill").forEach((p) => {
        p.classList.toggle("is-active", p === pill);
      });
      applyStaffFilter();
    });
  });

  // Edit modal
  el("closeEditModalBtn").addEventListener("click", () => el("editModal").classList.add("is-hidden"));
  el("editSizeSelect").addEventListener("change", updateEditPreview);
  el("editQtyMinus").addEventListener("click", () => {
    if (state.editQty > 1) {
      state.editQty -= 1;
      el("editQtyValue").textContent = String(state.editQty);
      updateEditPreview();
    }
  });
  el("editQtyPlus").addEventListener("click", () => {
    if (state.editQty < 20) {
      state.editQty += 1;
      el("editQtyValue").textContent = String(state.editQty);
      updateEditPreview();
    }
  });
  el("editOrderForm").addEventListener("submit", handleEditSubmit);

  // API config modal
  el("apiStatusBtn").addEventListener("click", () => {
    el("apiUrlInput").value = getApiBaseUrl();
    el("apiModal").classList.remove("is-hidden");
  });
  el("closeApiModalBtn").addEventListener("click", () => el("apiModal").classList.add("is-hidden"));
  el("apiResetDefaultBtn").addEventListener("click", () => {
    el("apiUrlInput").value = "http://127.0.0.1:8000";
  });
  el("apiConfigForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    setApiBaseUrl(el("apiUrlInput").value);
    el("apiModal").classList.add("is-hidden");
    await checkApiHealth();
    showToast(`API URL set to ${getApiBaseUrl()}`, "info");
  });

  // Close modals on backdrop click
  ["authModal", "editModal", "apiModal"].forEach((modalId) => {
    el(modalId).addEventListener("click", (e) => {
      if (e.target.id === modalId) el(modalId).classList.add("is-hidden");
    });
  });
}

async function init() {
  bindEvents();
  updateStudioUI(false);
  updateNavIndicator();
  await Promise.all([checkApiHealth(), syncUserProfile()]);
}

init();
