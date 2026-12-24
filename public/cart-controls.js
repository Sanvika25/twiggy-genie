
(() => {
  if (window.__twiggyCartControlsInitialized) return;
  window.__twiggyCartControlsInitialized = true;

  const style = document.createElement("style");
  style.id = "twiggy-cart-controls-style";

  style.textContent = `
    .cart-quantity-controls {
      display: flex;
      align-items: center;
      gap: 9px;
      margin-top: 9px;
    }

    .cart-quantity-controls button {
      width: 27px;
      height: 27px;
      border: 1px solid #dce4d5;
      border-radius: 8px;
      background: #f8faf5;
      color: #315b43;
      font-weight: 800;
      cursor: pointer;
    }

    .cart-quantity-controls button:disabled {
      opacity: .5;
      cursor: wait;
    }

    .cart-quantity-value {
      min-width: 14px;
      text-align: center;
      font-size: 11px;
      font-weight: 700;
    }

    .cart-remove-button {
      border: 0 !important;
      background: transparent !important;
      color: #bd4a3d !important;
      font-size: 10px;
      font-weight: 600 !important;
      width: auto !important;
      padding: 0 4px;
    }

    .clear-cart-button {
      margin-top: 9px;
      border: 1px solid #efd9d5;
      background: #fff8f6;
      color: #ad493d;
      border-radius: 10px;
      padding: 10px;
      width: 100%;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
    }

    .clear-cart-button:disabled {
      opacity: .5;
      cursor: wait;
    }
  `;

  if (!document.getElementById(style.id)) {
    document.head.appendChild(style);
  }

  const cartItems = document.getElementById("cartItems");
  const refreshButton = document.getElementById("refreshCart");

  if (!cartItems || !refreshButton) return;

  let syncing = false;
  let syncTimer;

  function getToken() {
    return localStorage.getItem("twiggy_token") || "";
  }

  async function request(path, options = {}) {
    const response = await fetch(path, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${getToken()}`,
        ...(options.headers || {})
      }
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error?.message || data.error || "Cart request failed."
      );
    }

    return data;
  }

  function notify(message) {
    const toast = document.getElementById("toast");

    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("visible");

    setTimeout(() => {
      toast.classList.remove("visible");
    }, 2600);
  }

  function refreshCart() {
    refreshButton.click();
  }

  async function syncControls() {
    if (syncing || !getToken()) return;

    const rows = [...cartItems.querySelectorAll(".cart-item")];

    if (!rows.length || rows.every((row) => row.dataset.controlsReady)) {
      return;
    }

    syncing = true;

    try {
      const result = await request("/api/cart");
      const items = result.cart?.items || [];

      rows.forEach((row, index) => {
        if (row.dataset.controlsReady) return;

        const item = items[index];

        if (!item?.dishId) return;

        const details = row.firstElementChild;
        if (!details) return;

        row.dataset.dishId = item.dishId;
        row.dataset.controlsReady = "true";

        const controls = document.createElement("div");
        controls.className = "cart-quantity-controls";

        const minus = document.createElement("button");
        minus.type = "button";
        minus.textContent = "−";
        minus.dataset.action = "decrease";
        minus.setAttribute("aria-label", "Decrease quantity");

        const quantity = document.createElement("span");
        quantity.className = "cart-quantity-value";
        quantity.textContent = item.quantity;

        const plus = document.createElement("button");
        plus.type = "button";
        plus.textContent = "+";
        plus.dataset.action = "increase";
        plus.setAttribute("aria-label", "Increase quantity");

        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "Remove";
        remove.className = "cart-remove-button";
        remove.dataset.action = "remove";

        controls.append(minus, quantity, plus, remove);
        details.appendChild(controls);
      });
    } catch (error) {
      console.error("Cart controls:", error);
    } finally {
      syncing = false;
    }
  }

  function scheduleSync() {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(syncControls, 150);
  }

  cartItems.addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;

    const row = button.closest(".cart-item");
    const dishId = row?.dataset.dishId;

    if (!dishId || button.disabled) return;

    const action = button.dataset.action;
    const quantity = Number(
      row.querySelector(".cart-quantity-value")?.textContent || 1
    );

    const path = `/api/cart/items/${encodeURIComponent(dishId)}`;
    let options = {};
    let successMessage = "";

    if (action === "increase" || action === "decrease") {
      const nextQuantity = quantity + (action === "increase" ? 1 : -1);

      if (nextQuantity > 20) {
        notify("Maximum 20 units per dish.");
        return;
      }

      if (nextQuantity === 0) {
        options = { method: "DELETE" };
        successMessage = "Dish removed from cart.";
      } else {
        options = {
          method: "PATCH",
          body: JSON.stringify({ quantity: nextQuantity })
        };
        successMessage = "Quantity updated.";
      }
    } else if (action === "remove") {
      options = { method: "DELETE" };
      successMessage = "Dish removed from cart.";
    } else {
      return;
    }

    button.disabled = true;

    try {
      await request(path, options);
      notify(successMessage);
      refreshCart();
    } catch (error) {
      notify(error.message);
      button.disabled = false;
    }
  });

  // Keep exactly one Clear Cart button.
  const existingClearButtons = [
    ...document.querySelectorAll(".clear-cart-button")
  ];

  existingClearButtons.slice(1).forEach((button) => button.remove());

  let clearButton = existingClearButtons[0];

  if (!clearButton) {
    clearButton = document.createElement("button");
    clearButton.type = "button";
    clearButton.className = "clear-cart-button";
    clearButton.textContent = "Clear entire cart";
    refreshButton.insertAdjacentElement("afterend", clearButton);
  }

  if (!clearButton.dataset.listenerReady) {
    clearButton.dataset.listenerReady = "true";

    clearButton.addEventListener("click", async () => {
      if (!getToken()) return;

      if (!confirm("Remove every item from your cart?")) return;

      clearButton.disabled = true;

      try {
        await request("/api/cart", { method: "DELETE" });
        notify("Your cart has been cleared.");
        refreshCart();
      } catch (error) {
        notify(error.message);
      } finally {
        clearButton.disabled = false;
      }
    });
  }

  const observer = new MutationObserver(scheduleSync);

  observer.observe(cartItems, {
    childList: true,
    subtree: true
  });

  scheduleSync();
})();
