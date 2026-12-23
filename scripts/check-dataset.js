
import {
  restaurants,
  dishes,
  restaurantsById,
  dishesById
} from "../src/data/dataset.js";

// Check the total number of records.
console.log("Restaurant count:", restaurants.length);
console.log("Dish count:", dishes.length);

// Check that the original IDs can be found.
console.log("Restaurant R001:", restaurantsById.get("R001"));
console.log("Dish D0001:", dishesById.get("D0001"));

// Check that every restaurant has a unique ID.
const uniqueRestaurantIds = new Set(
  restaurants.map((restaurant) => restaurant.id)
);

// Check that every dish has a unique ID.
const uniqueDishIds = new Set(
  dishes.map((dish) => dish.id)
);

console.log(
  "Unique restaurant IDs:",
  uniqueRestaurantIds.size
);

console.log(
  "Unique dish IDs:",
  uniqueDishIds.size
);

// Stop if the dataset does not match the expected counts.
if (
  restaurants.length !== 120 ||
  dishes.length !== 3000 ||
  uniqueRestaurantIds.size !== 120 ||
  uniqueDishIds.size !== 3000
) {
  throw new Error("Dataset verification failed!");
}

console.log("SUCCESS: Dataset verification passed!");