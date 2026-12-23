
import db from "../src/config/database.js";

import {
  restaurants,
  dishes
} from "../src/data/dataset.js";

// Prepare statements for inserting restaurant records.
const insertRestaurant = db.prepare(`
  INSERT OR REPLACE INTO restaurants (
    id,
    name,
    city,
    is_open
  )
  VALUES (?, ?, ?, ?)
`);

// Prepare statements for inserting dish records.
const insertDish = db.prepare(`
  INSERT OR REPLACE INTO dishes (
    id,
    restaurant_id,
    name,
    price
  )
  VALUES (?, ?, ?, ?)
`);

// Insert all restaurants and dishes in one transaction.
const seedDatabase = db.transaction(() => {
  for (const restaurant of restaurants) {
    insertRestaurant.run(
      restaurant.id,
      restaurant.name,
      restaurant.city,
      restaurant.is_open ? 1 : 0
    );
  }

  for (const dish of dishes) {
    insertDish.run(
      dish.id,
      dish.restaurant_id,
      dish.name,
      dish.price
    );
  }
});

// Execute the transaction.
seedDatabase();

// Verify the imported record counts.
const restaurantCount = db.prepare(
  "SELECT COUNT(*) AS count FROM restaurants"
).get().count;

const dishCount = db.prepare(
  "SELECT COUNT(*) AS count FROM dishes"
).get().count;

console.log("Restaurants imported:", restaurantCount);
console.log("Dishes imported:", dishCount);

if (restaurantCount !== 120 || dishCount !== 3000) {
  throw new Error("Dataset import verification failed.");
}

console.log("SUCCESS: Dataset imported into SQLite.");

db.close();