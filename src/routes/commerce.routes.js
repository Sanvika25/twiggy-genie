
import { Router } from "express";
import { z } from "zod";

import { requireAuth } from "../middleware/auth.middleware.js";

import {
  searchRestaurants,
  getRestaurantMenu
} from "../services/commerce.service.js";

const router = Router();

// Validate restaurant search filters.
const searchSchema = z.object({
  city: z.string().optional(),
  cuisine: z.string().optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  maxPriceBand: z.coerce.number().int().min(1).max(4).optional(),
  onlyOpen: z.enum(["true", "false"]).default("true")
});

// Search restaurants using optional filters.
router.get("/restaurants", requireAuth, (req, res) => {
  try {
    const filters = searchSchema.parse(req.query);

    const restaurants = searchRestaurants({
      city: filters.city,
      cuisine: filters.cuisine,
      minRating: filters.minRating,
      maxPriceBand: filters.maxPriceBand,
      onlyOpen: filters.onlyOpen === "true"
    });

    res.json({
      success: true,
      count: restaurants.length,
      restaurants
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: "Invalid restaurant search filters.",
      details: error.message
    });
  }
});

// Retrieve a restaurant and its complete menu.
router.get("/restaurants/:id/menu", requireAuth, (req, res) => {
  try {
    const result = getRestaurantMenu(req.params.id);

    res.json({
      success: true,
      restaurant: result.restaurant,
      count: result.dishes.length,
      dishes: result.dishes
    });
  } catch (error) {
    res.status(404).json({
      success: false,
      error: error.message
    });
  }
});

export default router;
