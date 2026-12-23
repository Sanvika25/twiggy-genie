
import { randomUUID } from "node:crypto";

import db from "../config/database.js";

import {
  dishesById,
  restaurantsById
} from "../data/dataset.js";

// Retrieve the user's active cart or create one.
function getOrCreateActiveCart(userId) {
  let cart = db.prepare(`
    SELECT * FROM carts
    WHERE user_id = ? AND status = 'ACTIVE'
    ORDER BY created_at DESC
    LIMIT 1
  `).get(userId);

  if (!cart) {
    const now = new Date().toISOString();

    cart = {
      id: randomUUID(),
      user_id: userId,
      status: "ACTIVE",
      created_at: now,
      updated_at: now
    };

    db.prepare(`
      INSERT INTO carts (
        id, user_id, status, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?)
    `).run(
      cart.id,
      cart.user_id,
      cart.status,
      cart.created_at,
      cart.updated_at
    );
  }

  return cart;
}

// Update cart timestamp after every cart modification.
function touchCart(cartId) {
  db.prepare(`
    UPDATE carts
    SET updated_at = ?
    WHERE id = ?
  `).run(new Date().toISOString(), cartId);
}

// Enforce the user's saved dietary and allergen restrictions.
function validateDishForUser(dish, user) {
  if (user.diet === "veg" && dish.veg_type !== "veg") {
    throw new Error("This dish does not meet your vegetarian preference.");
  }

  if (user.diet === "jain" && !dish.jain_friendly) {
    throw new Error("This dish is not marked as Jain-friendly.");
  }

  if (
    user.diet === "eggetarian" &&
    dish.veg_type === "nonveg"
  ) {
    throw new Error("This dish does not meet your eggetarian preference.");
  }

  const userAllergens = user.allergens.map((item) =>
    item.toLowerCase().trim()
  );

  const dishAllergens = dish.allergens.map((item) =>
    item.toLowerCase().trim()
  );

  const conflicts = userAllergens.filter((allergen) =>
    dishAllergens.includes(allergen)
  );

  if (conflicts.length > 0) {
    throw new Error(
      `Cannot add this dish. It contains your allergen: ${conflicts.join(", ")}.`
    );
  }
}

// Return the complete cart with calculated totals.
export function getUserCart(user) {
  const cart = getOrCreateActiveCart(user.id);

  const items = db.prepare(`
    SELECT
      cart_items.dish_id,
      cart_items.quantity,
      dishes.name,
      dishes.price,
      dishes.restaurant_id
    FROM cart_items
    INNER JOIN dishes
      ON dishes.id = cart_items.dish_id
    WHERE cart_items.cart_id = ?
  `).all(cart.id);

  const enrichedItems = items.map((item) => {
    const dish = dishesById.get(item.dish_id);

    return {
      dishId: item.dish_id,
      name: item.name,
      restaurantId: item.restaurant_id,
      quantity: item.quantity,
      unitPrice: item.price,
      subtotal: item.price * item.quantity,
      vegType: dish?.veg_type
    };
  });

  const total = enrichedItems.reduce(
    (sum, item) => sum + item.subtotal,
    0
  );

  return {
    cartId: cart.id,
    userId: user.id,
    status: cart.status,
    items: enrichedItems,
    itemCount: enrichedItems.reduce(
      (sum, item) => sum + item.quantity,
      0
    ),
    total
  };
}

// Add a dish to the authenticated user's cart.
export function addDishToCart(user, dishId, quantity = 1) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
    throw new Error("Quantity must be an integer between 1 and 20.");
  }

  const dish = dishesById.get(dishId);

  if (!dish) {
    throw new Error(`Dish not found: ${dishId}`);
  }

  const restaurant = restaurantsById.get(dish.restaurant_id);

  if (!restaurant) {
    throw new Error("Restaurant not found for this dish.");
  }

  if (!restaurant.is_open) {
    throw new Error("This restaurant is currently closed.");
  }

  validateDishForUser(dish, user);

  const cart = getOrCreateActiveCart(user.id);

  const existingItems = db.prepare(`
    SELECT DISTINCT dishes.restaurant_id
    FROM cart_items
    INNER JOIN dishes
      ON dishes.id = cart_items.dish_id
    WHERE cart_items.cart_id = ?
  `).all(cart.id);

  if (
    existingItems.length > 0 &&
    existingItems.some(
      (item) => item.restaurant_id !== dish.restaurant_id
    )
  ) {
    throw new Error(
      "Your cart already contains dishes from another restaurant. Clear your cart before switching restaurants."
    );
  }

  const existingItem = db.prepare(`
    SELECT id, quantity
    FROM cart_items
    WHERE cart_id = ? AND dish_id = ?
  `).get(cart.id, dishId);

  if (existingItem) {
    const updatedQuantity = existingItem.quantity + quantity;

    if (updatedQuantity > 20) {
      throw new Error("A maximum of 20 units per dish is allowed.");
    }

    db.prepare(`
      UPDATE cart_items
      SET quantity = ?
      WHERE id = ?
    `).run(updatedQuantity, existingItem.id);
  } else {
    db.prepare(`
      INSERT INTO cart_items (
        id, cart_id, dish_id, quantity, created_at
      )
      VALUES (?, ?, ?, ?, ?)
    `).run(
      randomUUID(),
      cart.id,
      dishId,
      quantity,
      new Date().toISOString()
    );
  }

  touchCart(cart.id);

  return getUserCart(user);
}

// Set an existing cart item's quantity.
// A quantity of zero removes the item.
export function updateCartItemQuantity(user, dishId, quantity) {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 20) {
    throw new Error("Quantity must be an integer between 0 and 20.");
  }

  const cart = getOrCreateActiveCart(user.id);

  const item = db.prepare(`
    SELECT id
    FROM cart_items
    WHERE cart_id = ? AND dish_id = ?
  `).get(cart.id, dishId);

  if (!item) {
    throw new Error("Cart item not found.");
  }

  if (quantity === 0) {
    db.prepare(`
      DELETE FROM cart_items
      WHERE id = ?
    `).run(item.id);
  } else {
    db.prepare(`
      UPDATE cart_items
      SET quantity = ?
      WHERE id = ?
    `).run(quantity, item.id);
  }

  touchCart(cart.id);

  return getUserCart(user);
}

// Remove one dish from the authenticated user's cart.
export function removeCartItem(user, dishId) {
  const cart = getOrCreateActiveCart(user.id);

  const result = db.prepare(`
    DELETE FROM cart_items
    WHERE cart_id = ? AND dish_id = ?
  `).run(cart.id, dishId);

  if (result.changes === 0) {
    throw new Error("Cart item not found.");
  }

  touchCart(cart.id);

  return getUserCart(user);
}

// Clear all items from the authenticated user's active cart.
// Existing orders and order history are never deleted.
export function clearUserCart(user) {
  const cart = getOrCreateActiveCart(user.id);

  db.prepare(`
    DELETE FROM cart_items
    WHERE cart_id = ?
  `).run(cart.id);

  touchCart(cart.id);

  return getUserCart(user);
}
