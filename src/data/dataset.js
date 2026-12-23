
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Find the absolute location of this file.
const currentFile = fileURLToPath(import.meta.url);
const currentDirectory = path.dirname(currentFile);

// Find the root project directory.
const projectRoot = path.resolve(currentDirectory, "../..");

// Build the paths to our original dataset files.
const restaurantsPath = path.join(
  projectRoot,
  "twiggy_genie_v1",
  "restaurants.json"
);

const dishesPath = path.join(
  projectRoot,
  "twiggy_genie_v1",
  "dishes.json"
);

// Read and parse both JSON files.
const restaurants = JSON.parse(
  await readFile(restaurantsPath, "utf-8")
);

const dishes = JSON.parse(
  await readFile(dishesPath, "utf-8")
);

// Create quick lookup maps using the original IDs.
const restaurantsById = new Map(
  restaurants.map((restaurant) => [restaurant.id, restaurant])
);

const dishesById = new Map(
  dishes.map((dish) => [dish.id, dish])
);

// Group dishes by restaurant for faster menu retrieval.
const dishesByRestaurantId = new Map();

for (const dish of dishes) {
  if (!dishesByRestaurantId.has(dish.restaurant_id)) {
    dishesByRestaurantId.set(dish.restaurant_id, []);
  }

  dishesByRestaurantId.get(dish.restaurant_id).push(dish);
}

// Export the data for the rest of our application.
export {
  restaurants,
  dishes,
  restaurantsById,
  dishesById,
  dishesByRestaurantId
};