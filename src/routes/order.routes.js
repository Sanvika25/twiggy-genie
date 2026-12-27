
import { Router } from "express";
import { z } from "zod";

import { requireAuth } from "../middleware/auth.middleware.js";

import {
  previewOrder,
  placeOrder,
  trackOrder,
  cancelOrder,
  listOrders
} from "../services/order.service.js";

const router = Router();

const placeOrderSchema = z.object({
  confirmationId: z.string().uuid(),
  budgetApproved: z.boolean().default(false)
});

// Generate an order preview.
router.post("/preview", requireAuth, (req, res) => {
  try {
    const preview = previewOrder(req.user);

    res.status(200).json({
      success: true,
      preview
    });
  } catch (error) {
    res.status(422).json({
      success: false,
      error: error.message
    });
  }
});

// Place an order using its confirmation ID.
router.post("/place", requireAuth, (req, res) => {
  try {
    const input = placeOrderSchema.parse(req.body);

    const order = placeOrder(
      req.user,
      input.confirmationId,
      input.budgetApproved
    );

    res.status(201).json({
      success: true,
      order
    });
  } catch (error) {
    const status = error instanceof z.ZodError ? 400 : 422;

    res.status(status).json({
      success: false,
      error: error.message,
      details: error instanceof z.ZodError
        ? error.issues
        : undefined
    });
  }
});

// Retrieve all orders belonging to the authenticated user.
router.get("/", requireAuth, (req, res) => {
  try {
    const orders = listOrders(req.user.id);
    res.json({ success: true, orders });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Track one of the authenticated user's orders.
router.get("/:orderId", requireAuth, (req, res) => {
  try {
    const order = trackOrder(req.user.id, req.params.orderId);

    res.json({
      success: true,
      order
    });
  } catch (error) {
    res.status(404).json({
      success: false,
      error: error.message
    });
  }
});

// Cancel an eligible order.
router.post("/:orderId/cancel", requireAuth, (req, res) => {
  try {
    const order = cancelOrder(req.user.id, req.params.orderId);

    res.json({
      success: true,
      message: "Order cancelled successfully.",
      order
    });
  } catch (error) {
    res.status(422).json({
      success: false,
      error: error.message
    });
  }
});

export default router;
