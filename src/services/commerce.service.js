
import {
  restaurants,
  dishesByRestaurantId,
  restaurantsById
} from "../data/dataset.js";

/**
 * Check whether a dish satisfies a user's dietary preference.
 */
function matchesDiet(dish, diet) {
  if (!diet) return true;

  switch (diet.toLowerCase()) {
    case "veg":
      return dish.veg_type === "veg";

    case "jain":
      return dish.veg_type === "veg" && dish.jain_friendly === true;

    case "eggetarian":
      return dish.veg_type !== "nonveg";

    case "nonveg":
      return true;

    default:
      return false;
  }
}

/**
 * Check whether a dish contains any allergens specified by the user.
 */
function matchesAllergens(dish, allergens = []) {
  if (!allergens.length) return true;

  const dishAllergens = (dish.allergens ?? []).map(
    allergen => String(allergen).toLowerCase().trim()
  );

  return !allergens.some(allergen =>
    dishAllergens.includes(String(allergen).toLowerCase().trim())
  );
}

/**
 * Search restaurants using restaurant-level and dish-level filters.
 *
 * Restaurants are returned only when they have at least one dish
 * satisfying the requested dietary, allergen, and price constraints.
 */
export function searchRestaurants({
  city,
  cuisine,
  minRating,
  maxPriceBand,
  onlyOpen = true,
  diet,
  allergens = [],
  maxDishPrice
} = {}) {
  return restaurants.filter(restaurant => {
    if (
      city &&
      restaurant.city.toLowerCase() !== city.toLowerCase()
    ) {
      return false;
    }

    if (
      cuisine &&
      restaurant.cuisine.toLowerCase() !== cuisine.toLowerCase()
    ) {
      return false;
    }

    if (
      minRating !== undefined &&
      restaurant.rating < minRating
    ) {
      return false;
    }

    if (
      maxPriceBand !== undefined &&
      restaurant.price_band > maxPriceBand
    ) {
      return false;
    }

    if (onlyOpen && !restaurant.is_open) {
      return false;
    }

    // Apply dish-level filters only when requested.
    if (diet || allergens.length || maxDishPrice !== undefined) {
      const menu = dishesByRestaurantId.get(restaurant.id) ?? [];

      const hasMatchingDish = menu.some(dish => {
        if (!matchesDiet(dish, diet)) return false;

        if (!matchesAllergens(dish, allergens)) return false;

        if (
          maxDishPrice !== undefined &&
          dish.price > maxDishPrice
        ) {
          return false;
        }

        return true;
      });

      if (!hasMatchingDish) {
        return false;
      }
    }

    return true;
  });
}

/**
 * Retrieve a restaurant and its complete menu.
 */
export function getRestaurantMenu(restaurantId) {
  const restaurant = restaurantsById.get(restaurantId);

  if (!restaurant) {
    throw new Error(`Restaurant not found: ${restaurantId}`);
  }

  return {
    restaurant,
    dishes: dishesByRestaurantId.get(restaurantId) ?? []
  };
}
