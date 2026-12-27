
const API = "";

const state = {
  token: localStorage.getItem("twiggy_token") || "",
  user: null,
  history: [],
  restaurants: [],
  selectedRestaurant: null,
  busy: false,
  authMode: "login"
};

const $ = (id) => document.getElementById(id);

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function formatMoney(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("visible");

  setTimeout(() => toast.classList.remove("visible"), 2600);
}

async function api(path, options = {}) {
  const headers = {
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
    ...(options.headers || {})
  };

  const response = await fetch(`${API}${path}`, {
    ...options,
    headers
  });

  const text = await response.text();
  let data = {};

  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error("The server returned an unexpected response.");
  }

  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status}).`);
  }

  return data;
}

function setAuthMode(mode) {
  state.authMode = mode;

  $("loginTab").classList.toggle("active", mode === "login");
  $("registerTab").classList.toggle("active", mode === "register");
  $("nameField").classList.toggle("hidden", mode !== "register");
  $("profileFields").classList.toggle("hidden", mode !== "register");

  $("authSubmit").innerHTML = mode === "login"
    ? 'Sign in to Genie <span>→</span>'
    : 'Create my account <span>→</span>';

  $("authError").textContent = "";
}

async function handleAuth(event) {
  event.preventDefault();
  $("authError").textContent = "";

  const email = $("authEmail").value.trim();
  const password = $("authPassword").value;

  try {
    let result;

    if (state.authMode === "register") {
      const name = $("authName").value.trim();

      if (!name) {
        throw new Error("Please enter your name.");
      }

      const profile = {
        name,
        email,
        password,
        city: $("authCity").value,
        diet: $("authDiet").value,
        budget: Number($("authBudget").value),
        address: $("authAddress").value.trim(),
        allergens: []
      };

      if (!Number.isFinite(profile.budget) || profile.budget <= 0) {
        throw new Error("Please enter a valid budget.");
      }

      await api("/api/auth/register", {
        method: "POST",
        body: JSON.stringify(profile)
      });

      result = await api("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password })
      });

      showToast("Your Twiggy account is ready!");
    } else {
      result = await api("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password })
      });
    }

    state.token = result.token;
    localStorage.setItem("twiggy_token", state.token);

    await enterApp();
  } catch (error) {
    $("authError").textContent = error.message;
  }
}

async function enterApp() {
  try {
    const result = await api("/api/auth/profile");

    state.user = result.user;
    state.history = [];

    $("authScreen").classList.add("hidden");
    $("appScreen").classList.remove("hidden");

    $("userName").textContent = state.user.name || "Foodie";
    $("userInitial").textContent =
      (state.user.name || "G").charAt(0).toUpperCase();

    $("dietLabel").textContent =
      `${state.user.diet || "nonveg"} preference`;

    $("budgetLabel").textContent =
      `Budget ${formatMoney(state.user.budget)}`;

    $("cartBudget").textContent =
      `Your default budget is ${formatMoney(state.user.budget)}.`;

    const cityFilter = $("cityFilter");
    if (state.user.city) {
      cityFilter.value = state.user.city;
    }

    await Promise.all([
      loadRestaurants(),
      loadCart()
    ]);
  } catch (error) {
    logout(false);
    $("authError").textContent =
      `Please sign in again. ${error.message}`;
  }
}

function logout(showMessage = true) {
  state.token = "";
  state.user = null;
  state.history = [];
  state.restaurants = [];
  state.selectedRestaurant = null;

  localStorage.removeItem("twiggy_token");

  $("appScreen").classList.add("hidden");
  $("authScreen").classList.remove("hidden");

  if (showMessage) {
    showToast("You have signed out.");
  }
}

async function loadRestaurants() {
  const params = new URLSearchParams();

  const city = $("cityFilter").value || state.user?.city || "";
  const cuisine = $("cuisineFilter").value;

  if (city) params.set("city", city);
  if (cuisine) params.set("cuisine", cuisine);

  params.set("onlyOpen", "true");

  $("restaurantList").innerHTML =
    '<div class="loading-state">Finding delicious options...</div>';

  try {
    const result = await api(`/api/restaurants?${params.toString()}`);

    state.restaurants = result.restaurants || [];
    renderRestaurants();
  } catch (error) {
    $("restaurantList").innerHTML =
      `<div class="empty-state">${escapeHTML(error.message)}</div>`;
  }
}

function restaurantIcon(cuisine = "") {
  const value = cuisine.toLowerCase();

  if (value.includes("south")) return "🥘";
  if (value.includes("north")) return "🍛";
  if (value.includes("chinese")) return "🥡";
  if (value.includes("italian")) return "🍝";
  if (value.includes("fast")) return "🍔";

  return "🍽️";
}

function renderRestaurants() {
  const query = $("restaurantSearch").value.trim().toLowerCase();

  const filtered = state.restaurants.filter((restaurant) =>
    `${restaurant.name} ${restaurant.cuisine} ${restaurant.city}`
      .toLowerCase()
      .includes(query)
  );

  $("restaurantCount").textContent = `${filtered.length} found`;

  if (!filtered.length) {
    $("restaurantList").innerHTML =
      '<div class="empty-state">No restaurants found. Try another filter.</div>';
    return;
  }

  $("restaurantList").innerHTML = filtered.map((restaurant) => `
    <div class="restaurant-card"
         data-restaurant-id="${escapeHTML(restaurant.id)}"
         role="button"
         tabindex="0">
      <div class="restaurant-icon">${restaurantIcon(restaurant.cuisine)}</div>
      <div class="restaurant-details">
        <span class="restaurant-name">${escapeHTML(restaurant.name)}</span>
        <span class="restaurant-meta">${escapeHTML(restaurant.cuisine || "Restaurant")} · ${escapeHTML(restaurant.city || "")}</span>
      </div>
      <span class="restaurant-rating">★ ${Number(restaurant.rating || 0).toFixed(1)}</span>
    </div>
  `).join("");

  document.querySelectorAll(".restaurant-card").forEach((card) => {
    const openMenu = () => loadMenu(card.dataset.restaurantId);

    card.addEventListener("click", openMenu);
    card.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openMenu();
      }
    });
  });
}

async function loadMenu(restaurantId) {
  try {
    const result = await api(
      `/api/restaurants/${encodeURIComponent(restaurantId)}/menu`
    );

    state.selectedRestaurant = result.restaurant;

    $("restaurantCount").textContent =
      `${result.dishes.length} dishes`;

    const heading = `
      <div class="menu-back">
        <button id="backToRestaurants" class="secondary-button" type="button">← Restaurants</button>
      </div>
      <div class="restaurant-list-heading">
        <h3>${escapeHTML(result.restaurant.name)} · Menu</h3>
      </div>
    `;

    const dishes = (result.dishes || []).map((dish) => `
      <div class="restaurant-card dish-card">
        <div class="restaurant-icon">🍽️</div>
        <div class="restaurant-details">
          <span class="restaurant-name">${escapeHTML(dish.name)}</span>
          <span class="restaurant-meta">${escapeHTML(dish.veg_type || dish.vegType || "Dish")} · ${formatMoney(dish.price)}</span>
        </div>
        <button class="add-dish-button"
          type="button"
          data-dish-id="${escapeHTML(dish.id)}"
          aria-label="Add ${escapeHTML(dish.name)}">+</button>
      </div>
    `).join("");

    $("restaurantList").innerHTML =
      heading + (dishes || '<div class="empty-state">No dishes available.</div>');

    $("backToRestaurants").addEventListener("click", () => {
      state.selectedRestaurant = null;
      renderRestaurants();
    });

    document.querySelectorAll(".add-dish-button").forEach((button) => {
      button.addEventListener("click", () => addDish(button.dataset.dishId));
    });
  } catch (error) {
    showToast(error.message);
  }
}

async function addDish(dishId) {
  try {
    await api("/api/cart/items", {
      method: "POST",
      body: JSON.stringify({
        dishId,
        quantity: 1
      })
    });

    await loadCart();
    showToast("Added to your cart!");
  } catch (error) {
    showToast(error.message);
  }
}

async function loadCart() {
  try {
    const result = await api("/api/cart");
    const cart = result.cart || {};

    const items = cart.items || [];
    const total = Number(cart.total || 0);

    $("cartCount").textContent = String(
      cart.itemCount ?? items.reduce(
        (sum, item) => sum + Number(item.quantity || 0), 0
      )
    );

    $("cartTotal").textContent = formatMoney(total);

    $("cartRestaurant").textContent = items.length
      ? `Your order · ${items[0].restaurantName || "Selected restaurant"}`
      : "Your next favourite meal starts here.";

    if (!items.length) {
      $("cartItems").innerHTML = `
        <div class="empty-cart">
          <div class="empty-cart-icon">♧</div>
          <h3>Your cart is waiting</h3>
          <p>Ask Genie to add something delicious.</p>
        </div>
      `;
      return;
    }

    $("cartItems").innerHTML = items.map((item) => `
      <div class="cart-item">
        <div>
          <div class="cart-item-name">${escapeHTML(item.name || item.dishName || "Dish")}</div>
          <div class="cart-item-meta">Qty ${Number(item.quantity || 1)} × ${formatMoney(item.unitPrice || item.unit_price || 0)}</div>
        </div>
        <div class="cart-item-price">${formatMoney(item.subtotal ?? (Number(item.quantity || 1) * Number(item.unitPrice || item.unit_price || 0)))}</div>
      </div>
    `).join("");

    if (total > Number(state.user?.budget || 2000)) {
      $("cartBudget").textContent =
        `This cart exceeds your default budget of ${formatMoney(state.user?.budget)}. Genie will ask for separate approval.`;
    } else {
      $("cartBudget").textContent =
        `Within your default budget of ${formatMoney(state.user?.budget)}.`;
    }
  } catch (error) {
    $("cartItems").innerHTML =
      `<div class="empty-state">${escapeHTML(error.message)}</div>`;
  }
}

async function loadOrders() {
  const container = $("ordersList");
  container.innerHTML = '<div class="loading-state">Loading your orders...</div>';

  try {
    const result = await api("/api/orders");
    const orders = result.orders || [];

    if (!orders.length) {
      container.innerHTML = `
        <div class="orders-empty">
          <div>✳</div>
          <h2>No orders yet</h2>
          <p>Your placed orders will appear here.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = orders.map(order => {
      const items = (order.items || []).map(item => `
        <div class="order-item">
          <span>${escapeHTML(item.dish_name)} × ${Number(item.quantity)}</span>
          <strong>${formatMoney(Number(item.unit_price) * Number(item.quantity))}</strong>
        </div>
      `).join("");

      const date = order.createdAt
        ? new Date(order.createdAt).toLocaleString("en-IN")
        : "Date unavailable";

      return `
        <article class="order-card">
          <div class="order-card-header">
            <div>
              <p class="eyebrow">ORDER PLACED</p>
              <h2>${escapeHTML(order.restaurant || "Restaurant")}</h2>
              <span class="order-date">${escapeHTML(date)}</span>
            </div>
            <span class="order-status">${escapeHTML(order.status)}</span>
          </div>
          <div class="order-items">${items}</div>
          <div class="order-total">
            <span>Total</span>
            <strong>${formatMoney(order.total)}</strong>
          </div>
          <div class="order-footer">
            <span>Order ID: ${escapeHTML(order.orderId)}</span>
            <button class="secondary-button track-order-button"
              type="button" data-order-id="${escapeHTML(order.orderId)}">
              Track order
            </button>
          </div>
          <div class="order-history">
            Status history: ${escapeHTML((order.statusHistory || []).join(" → "))}
          </div>
        </article>
      `;
    }).join("");

    container.querySelectorAll(".track-order-button").forEach(button => {
      button.addEventListener("click", async () => {
        try {
          const result = await api(
            `/api/orders/${encodeURIComponent(button.dataset.orderId)}`
          );
          const order = result.order;
          showToast(`Order status: ${order.status}`);
        } catch (error) {
          showToast(error.message);
        }
      });
    });
  } catch (error) {
    container.innerHTML =
      `<div class="empty-state">${escapeHTML(error.message)}</div>`;
  }
}

function formatMessage(text) {
  // Escape HTML before applying a small, safe Markdown subset.
  let safe = escapeHTML(text || "");

  safe = safe.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
  safe = safe.replace(/\n/g, "<br>");

  return safe;
}

function appendMessage(role, text) {
  const welcome = $("chatMessages").querySelector(".welcome-card");
  if (welcome) welcome.remove();

  const message = document.createElement("div");
  message.className = `message ${role}`;
  message.innerHTML = formatMessage(text);

  $("chatMessages").appendChild(message);
  $("chatMessages").scrollTop = $("chatMessages").scrollHeight;

  return message;
}

function renderToolCalls(toolCalls = []) {
  const panel = $("toolActivity");

  if (!toolCalls.length) {
    panel.classList.add("hidden");
    panel.innerHTML = "";
    return;
  }

  panel.classList.remove("hidden");

  panel.innerHTML = `
    <strong>✳ Genie used ${toolCalls.length} tool${toolCalls.length === 1 ? "" : "s"}</strong>
    ${toolCalls.map((tool) => `
      <div>✓ ${escapeHTML(tool.name)}</div>
    `).join("")}
  `;
}

function setBusy(busy) {
  state.busy = busy;
  $("sendButton").disabled = busy;
  $("chatInput").disabled = busy;
  $("sendButton").textContent = busy ? "…" : "↑";
}

async function sendChatMessage(message) {
  const trimmed = message.trim();

  if (!trimmed || state.busy) return;

  appendMessage("user", trimmed);

  const previousHistory = state.history.slice(-18);
  state.history.push({
    role: "user",
    text: trimmed
  });

  $("chatInput").value = "";
  setBusy(true);

  const typing = appendMessage("genie", "Genie is thinking…");
  typing.classList.add("typing-message");

  renderToolCalls([]);

  try {
    const result = await api("/api/auth/agent/chat", {
      method: "POST",
      body: JSON.stringify({
        message: trimmed,
        history: previousHistory
      })
    });

    typing.remove();

    const reply = result.reply || "I couldn't prepare a response. Please try again.";

    appendMessage("genie", reply);

    state.history.push({
      role: "model",
      text: reply
    });

    state.history = state.history.slice(-20);

    renderToolCalls(result.toolCalls || []);

    await loadCart();
  } catch (error) {
    typing.remove();

    appendMessage(
      "genie",
      `I couldn't complete that request: ${error.message}. Please try again.`
    );

    // Do not retain a failed turn in the conversation history.
    state.history = previousHistory;
  } finally {
    setBusy(false);
    $("chatInput").focus();
  }
}

function bindEvents() {
  $("loginTab").addEventListener("click", () => setAuthMode("login"));
  $("registerTab").addEventListener("click", () => setAuthMode("register"));
  $("authForm").addEventListener("submit", handleAuth);

  $("logoutButton").addEventListener("click", () => logout());

  $("ordersButton").addEventListener("click", async () => {
    $("dashboard").classList.add("hidden");
    $("ordersScreen").classList.remove("hidden");
    await loadOrders();
  });

  $("refreshOrders").addEventListener("click", loadOrders);

  $("backToDashboard").addEventListener("click", () => {
    $("ordersScreen").classList.add("hidden");
    $("dashboard").classList.remove("hidden");
  });
  $("refreshCart").addEventListener("click", loadCart);

  $("restaurantSearch").addEventListener("input", renderRestaurants);
  $("cityFilter").addEventListener("change", loadRestaurants);
  $("cuisineFilter").addEventListener("change", loadRestaurants);

  $("chatForm").addEventListener("submit", (event) => {
    event.preventDefault();
    sendChatMessage($("chatInput").value);
  });

  document.querySelectorAll(".suggestion").forEach((button) => {
    button.addEventListener("click", () => {
      sendChatMessage(button.dataset.prompt);
    });
  });
}

async function init() {
  bindEvents();

  if (state.token) {
    await enterApp();
  } else {
    setAuthMode("login");
  }
}

init();
