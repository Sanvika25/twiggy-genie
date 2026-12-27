import { findAllergenConflicts } from "../utils/allergens.js";

import { randomUUID } from "node:crypto";

import db from "../config/database.js";

import {
  dishesById,
  restaurantsById
} from "../data/dataset.js";

import { getUserCart } from "./cart.service.js";

// Store every order status transition permanently.
db.exec(`
  CREATE TABLE IF NOT EXISTS confirmation_snapshots (
    confirmation_id TEXT PRIMARY KEY,
    cart_updated_at TEXT NOT NULL,
    cart_fingerprint TEXT NOT NULL,
    FOREIGN KEY (confirmation_id)
      REFERENCES confirmations(id)
      ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS order_status_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (order_id)
      REFERENCES orders(id)
      ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_order_status_history_order
  ON order_status_history(order_id, id);
`);

const CONFIRMATION_VALIDITY_MS = 5 * 60 * 1000;
const BUDGET_LIMIT = 2000;

const ORDER_STATUSES = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED"
];

function getCartSnapshot(user) {
  const cart = getUserCart(user);

  if (cart.items.length === 0) {
    throw new Error("Your cart is empty.");
  }

  const restaurantIds = [
    ...new Set(cart.items.map(item => item.restaurantId))
  ];

  if (restaurantIds.length !== 1) {
    throw new Error("All dishes must belong to one restaurant.");
  }

  const restaurant = restaurantsById.get(restaurantIds[0]);

  if (!restaurant || !restaurant.is_open) {
    throw new Error("The restaurant is currently closed.");
  }

  for (const item of cart.items) {
    const dish = dishesById.get(item.dishId);

    if (!dish) {
      throw new Error(`Dish not found: ${item.dishId}`);
    }

    const diet = user.diet?.toLowerCase();

    if (diet === "veg" && dish.veg_type !== "veg") {
      throw new Error(`Diet restriction violated by ${dish.name}.`);
    }

    if (
      diet === "jain" &&
      (dish.veg_type !== "veg" || !dish.jain_friendly)
    ) {
      throw new Error(`${dish.name} is not Jain-friendly.`);
    }

    if (diet === "eggetarian" && dish.veg_type === "nonveg") {
      throw new Error(`Diet restriction violated by ${dish.name}.`);
    }

    const conflicts = findAllergenConflicts(
      dish.allergens ?? [],
      user.allergens ?? []
    );

    if (conflicts.length > 0) {
      throw new Error(
        `${dish.name} contains your allergen: ${conflicts.join(", ")}.`
      );
    }
  }

  const cartRecord = db.prepare(`
    SELECT updated_at
    FROM carts
    WHERE id = ? AND user_id = ?
  `).get(cart.cartId, user.id);

  if (!cartRecord) {
    throw new Error("Your cart could not be verified.");
  }

  const fingerprint = JSON.stringify(
    cart.items
      .map(item => ({
        dishId: item.dishId,
        quantity: item.quantity,
        unitPrice: item.unitPrice
      }))
      .sort((a, b) => a.dishId.localeCompare(b.dishId))
  );

  return {
    cart,
    restaurant,
    cartUpdatedAt: cartRecord.updated_at,
    fingerprint
  };
}

// Record a status transition in the order's permanent history.
function recordOrderStatus(orderId, status, createdAt) {
  db.prepare(`
    INSERT INTO order_status_history (
      order_id,
      status,
      created_at
    )
    VALUES (?, ?, ?)
  `).run(orderId, status, createdAt);
}

// Reconstruct the known lifecycle for an older order that predates
// status-history recording. Historical timestamps are not recoverable.
function seedLegacyStatusHistory(order) {
  const existing = db.prepare(`
    SELECT COUNT(*) AS count
    FROM order_status_history
    WHERE order_id = ?
  `).get(order.id);

  if (existing.count > 0) {
    return;
  }

  const currentIndex = ORDER_STATUSES.indexOf(order.status);

  if (currentIndex >= 0) {
    for (const status of ORDER_STATUSES.slice(0, currentIndex + 1)) {
      recordOrderStatus(order.id, status, order.created_at);
    }

    return;
  }

  if (order.status === "CANCELLED") {
    recordOrderStatus(order.id, "CANCELLED", order.updated_at);
  }
}

export function previewOrder(user) {
  const snapshot = getCartSnapshot(user);

  db.prepare(`
    DELETE FROM confirmations
    WHERE user_id = ? AND used = 0
  `).run(user.id);

  const confirmationId = randomUUID();

  const expiresAt = new Date(
    Date.now() + CONFIRMATION_VALIDITY_MS
  ).toISOString();

  const saveConfirmation = db.transaction(() => {
    db.prepare(`
      INSERT INTO confirmations (
        id,
        user_id,
        cart_id,
        total,
        expires_at,
        used
      )
      VALUES (?, ?, ?, ?, ?, 0)
    `).run(
      confirmationId,
      user.id,
      snapshot.cart.cartId,
      snapshot.cart.total,
      expiresAt
    );

    db.prepare(`
      INSERT INTO confirmation_snapshots (
        confirmation_id,
        cart_updated_at,
        cart_fingerprint
      )
      VALUES (?, ?, ?)
    `).run(
      confirmationId,
      snapshot.cartUpdatedAt,
      snapshot.fingerprint
    );
  });

  saveConfirmation();

  return {
    confirmationId,
    expiresAt,
    requiresUserApproval: true,
    budgetWarning: snapshot.cart.total > BUDGET_LIMIT,
    requiresBudgetApproval: snapshot.cart.total > BUDGET_LIMIT,
    restaurant: {
      id: snapshot.restaurant.id,
      name: snapshot.restaurant.name
    },
    items: snapshot.cart.items,
    itemCount: snapshot.cart.itemCount,
    total: snapshot.cart.total,
    currency: "INR",
    deliveryAddress: user.address || user.city || "Address not provided",
    message: snapshot.cart.total > BUDGET_LIMIT
      ? "Your order exceeds ₹2,000. Explicit budget approval is required."
      : "Review your order and explicitly confirm before placing it."
  };
}

export function placeOrder(user, confirmationId, budgetApproved = false) {
  if (
    typeof confirmationId !== "string" ||
    !confirmationId.trim()
  ) {
    throw new Error("A valid confirmation ID is required.");
  }

  const confirmation = db.prepare(`
    SELECT *
    FROM confirmations
    WHERE id = ? AND user_id = ?
  `).get(confirmationId, user.id);

  if (!confirmation) {
    throw new Error("Confirmation not found or does not belong to you.");
  }

  if (confirmation.used) {
    throw new Error("This confirmation has already been used.");
  }

  if (new Date(confirmation.expires_at).getTime() <= Date.now()) {
    throw new Error("Your confirmation has expired. Preview your order again.");
  }

  const snapshot = getCartSnapshot(user);

  if (snapshot.cart.cartId !== confirmation.cart_id) {
    throw new Error("Your cart has changed. Preview your order again.");
  }

  if (Math.abs(snapshot.cart.total - confirmation.total) > 0.001) {
    throw new Error("Your cart total has changed. Preview your order again.");
  }

  const savedSnapshot = db.prepare(`
    SELECT *
    FROM confirmation_snapshots
    WHERE confirmation_id = ?
  `).get(confirmationId);

  if (
    !savedSnapshot ||
    savedSnapshot.cart_updated_at !== snapshot.cartUpdatedAt ||
    savedSnapshot.cart_fingerprint !== snapshot.fingerprint
  ) {
    throw new Error("Your cart has changed. Preview your order again.");
  }

  if (
    snapshot.cart.total > BUDGET_LIMIT &&
    budgetApproved !== true
  ) {
    throw new Error(
      "Your order exceeds ₹2,000. Explicit budget approval is required."
    );
  }

  const orderId = randomUUID();
  const now = new Date().toISOString();

  const createOrder = db.transaction(() => {
    const consumed = db.prepare(`
      UPDATE confirmations
      SET used = 1
      WHERE id = ?
        AND user_id = ?
        AND used = 0
        AND expires_at > ?
    `).run(confirmationId, user.id, now);

    if (consumed.changes !== 1) {
      throw new Error("Confirmation is invalid, expired, or already used.");
    }

    db.prepare(`
      INSERT INTO orders (
        id,
        user_id,
        restaurant_id,
        status,
        total,
        delivery_address,
        created_at,
        updated_at
      )
      VALUES (?, ?, ?, 'PLACED', ?, ?, ?, ?)
    `).run(
      orderId,
      user.id,
      snapshot.restaurant.id,
      snapshot.cart.total,
      user.address || user.city || "Address not provided",
      now,
      now
    );

    const insertOrderItem = db.prepare(`
      INSERT INTO order_items (
        id,
        order_id,
        dish_id,
        dish_name,
        quantity,
        unit_price
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    for (const item of snapshot.cart.items) {
      insertOrderItem.run(
        randomUUID(),
        orderId,
        item.dishId,
        item.name,
        item.quantity,
        item.unitPrice
      );
    }

    // Every new order begins with a recorded PLACED status.
    recordOrderStatus(orderId, "PLACED", now);

    db.prepare(`
      UPDATE carts
      SET status = 'CHECKED_OUT', updated_at = ?
      WHERE id = ? AND user_id = ?
    `).run(now, snapshot.cart.cartId, user.id);
  });

  createOrder();

  return trackOrder(user.id, orderId);
}

// Retrieve all orders belonging to the authenticated user.
export function listOrders(userId) {
  const orders = db.prepare(`
    SELECT id
    FROM orders
    WHERE user_id = ?
    ORDER BY created_at DESC
  `).all(userId);

  return orders.map(order => trackOrder(userId, order.id));
}

// Retrieve an order only if it belongs to the authenticated user.
export function trackOrder(userId, orderId) {
  const order = db.prepare(`
    SELECT
      orders.*,
      restaurants.name AS restaurant_name
    FROM orders
    INNER JOIN restaurants
      ON restaurants.id = orders.restaurant_id
    WHERE orders.id = ? AND orders.user_id = ?
  `).get(orderId, userId);

  if (!order) {
    throw new Error("Order not found.");
  }

  const items = db.prepare(`
    SELECT dish_id, dish_name, quantity, unit_price
    FROM order_items
    WHERE order_id = ?
  `).all(orderId);

  return {
    orderId: order.id,
    status: order.status,
    restaurant: order.restaurant_name,
    restaurantId: order.restaurant_id,
    total: order.total,
    currency: "INR",
    deliveryAddress: order.delivery_address,
    items,
    createdAt: order.created_at,
    updatedAt: order.updated_at,
    statusHistory: getStatusHistory(order)
  };
}

// Retrieve the recorded history, preserving every previous stage.
function getStatusHistory(order) {
  const history = db.prepare(`
    SELECT status
    FROM order_status_history
    WHERE order_id = ?
    ORDER BY id ASC
  `).all(order.id);

  if (history.length > 0) {
    return history.map(entry => entry.status);
  }

  // Fallback for older orders created before history recording existed.
  const currentIndex = ORDER_STATUSES.indexOf(order.status);

  if (currentIndex >= 0) {
    return ORDER_STATUSES.slice(0, currentIndex + 1);
  }

  return [order.status];
}

// Cancel an order before it goes out for delivery.
export function cancelOrder(userId, orderId) {
  const now = new Date().toISOString();

  const cancel = db.transaction(() => {
    const order = db.prepare(`
      SELECT *
      FROM orders
      WHERE id = ? AND user_id = ?
    `).get(orderId, userId);

    if (!order) {
      throw new Error("Order not found.");
    }

    if (
      !["PLACED", "ACCEPTED", "PREPARING"].includes(order.status)
    ) {
      throw new Error(
        `This order cannot be cancelled because its status is ${order.status}.`
      );
    }

    // Preserve the order's known history before appending CANCELLED.
    seedLegacyStatusHistory(order);

    const result = db.prepare(`
      UPDATE orders
      SET status = 'CANCELLED', updated_at = ?
      WHERE id = ?
        AND user_id = ?
        AND status IN ('PLACED', 'ACCEPTED', 'PREPARING')
    `).run(now, orderId, userId);

    if (result.changes !== 1) {
      throw new Error("The order status changed. Please try again.");
    }

    recordOrderStatus(orderId, "CANCELLED", now);
  });

  cancel();

  return trackOrder(userId, orderId);
}

// Advance eligible orders by one lifecycle stage.
export function advanceOrderStatuses() {
  const now = new Date();

  const orders = db.prepare(`
    SELECT id, status, created_at, updated_at
    FROM orders
    WHERE status IN (
      'PLACED',
      'ACCEPTED',
      'PREPARING',
      'OUT_FOR_DELIVERY'
    )
  `).all();

  const nextStatus = {
    PLACED: "ACCEPTED",
    ACCEPTED: "PREPARING",
    PREPARING: "OUT_FOR_DELIVERY",
    OUT_FOR_DELIVERY: "DELIVERED"
  };

  const updateOrder = db.transaction(order => {
    // Backfill lifecycle history for orders created before this update.
    seedLegacyStatusHistory(order);

    const next = nextStatus[order.status];

    if (!next) {
      return 0;
    }

    const nowIso = now.toISOString();

    const result = db.prepare(`
      UPDATE orders
      SET status = ?, updated_at = ?
      WHERE id = ? AND status = ?
    `).run(next, nowIso, order.id, order.status);

    if (result.changes !== 1) {
      return 0;
    }

    recordOrderStatus(order.id, next, nowIso);

    return result.changes;
  });

  let advanced = 0;

  for (const order of orders) {
    const elapsedSeconds =
      (now.getTime() - new Date(order.updated_at).getTime()) / 1000;

    if (elapsedSeconds < 15) {
      continue;
    }

    advanced += updateOrder(order);
  }

  return advanced;
}
