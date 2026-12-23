import {
  searchRestaurants,
  getRestaurantMenu
} from "../src/services/commerce.service.js";

// Test restaurant search.
const matches = searchRestaurants({
  city: "Bengaluru",
  cuisine: "South Indian",
  minRating: 4,
  maxPriceBand: 3
});

console.log("Matching restaurants:", matches.length);
console.log("First match:", matches[0]);

// Test menu retrieval using the original dataset ID.
const result = getRestaurantMenu("R001");

console.log("Restaurant:", result.restaurant.name);
console.log("Menu dish count:", result.dishes.length);
console.log("First dish:", result.dishes[0]);

// Test how an invalid restaurant ID is handled.
try {
  getRestaurantMenu("R999");
} catch (error) {
  console.log("Unknown restaurant handled:", error.message);
}