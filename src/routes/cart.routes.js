
import { Router } from "express";
import { z } from "zod";

import { requireAuth } from "../middleware/auth.middleware.js";

import {
  getUserCart,
  addDishToCart,
  updateCartItemQuantity,
  removeCartItem,
  clearUserCart
} from "../services/cart.service.js";

const router = Router();

const dishIdSchema = z.string().regex(/^D\d{4}$/);

const addItemSchema = z.object({
  dishId: dishIdSchema,
  quantity: z.number().int().min(1).max(20).default(1)
});

const updateQuantitySchema = z.object({
  quantity: z.number().int().min(0).max(20)
});

function handleError(res, error) {
  const status =
    error instanceof z.ZodError ? 400 :
    error.message === "Cart item not found." ? 404 :
    422;

  res.status(status).json({
    success: false,
    error: error.message,
    details: error instanceof z.ZodError
      ? error.issues
      : undefined
  });
}

// Retrieve the authenticated user's cart.
router.get("/", requireAuth, (req, res) => {
  try {
    const cart = getUserCart(req.user);

    res.json({
      success: true,
      cart
    });
  } catch (error) {
    handleError(res, error);
  }
});

// Add a dish to the cart.
router.post("/items", requireAuth, (req, res) => {
  try {
    const input = addItemSchema.parse(req.body);

    const cart = addDishToCart(
      req.user,
      input.dishId,
      input.quantity
    );

    res.json({
      success: true,
      message: "Dish added to cart.",
      cart
    });
  } catch (error) {
    handleError(res, error);
  }
});

// Set a dish quantity. Zero removes the dish.
router.patch("/items/:dishId", requireAuth, (req, res) => {
  try {
    const dishId = dishIdSchema.parse(req.params.dishId);
    const input = updateQuantitySchema.parse(req.body);

    const cart = updateCartItemQuantity(
      req.user,
      dishId,
      input.quantity
    );

    res.json({
      success: true,
      message: input.quantity === 0
        ? "Dish removed from cart."
        : "Cart quantity updated.",
      cart
    });
  } catch (error) {
    handleError(res, error);
  }
});

// Remove one dish from the cart.
router.delete("/items/:dishId", requireAuth, (req, res) => {
  try {
    const dishId = dishIdSchema.parse(req.params.dishId);
    const cart = removeCartItem(req.user, dishId);

    res.json({
      success: true,
      message: "Dish removed from cart.",
      cart
    });
  } catch (error) {
    handleError(res, error);
  }
});

// Clear the authenticated user's active cart.
router.delete("/", requireAuth, (req, res) => {
  try {
    const cart = clearUserCart(req.user);

    res.json({
      success: true,
      message: "Cart cleared.",
      cart
    });
  } catch (error) {
    handleError(res, error);
  }
});

export default router;
