
import Database from "better-sqlite3";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  restaurants,
  dishes
} from "../data/dataset.js";

// Find the project root directory.
const currentFile = fileURLToPath(import.meta.url);
const currentDirectory = path.dirname(currentFile);
const projectRoot = path.resolve(currentDirectory, "../..");

// Create or open the SQLite database.
const databasePath = path.join(projectRoot, "twiggy.sqlite");
const db = new Database(databasePath);

// Configure SQLite.
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

// Create all database tables.
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    address TEXT DEFAULT '',
    diet TEXT NOT NULL CHECK (
      diet IN ('veg', 'jain', 'eggetarian', 'nonveg')
    ),
    allergens TEXT NOT NULL DEFAULT '[]',
    budget REAL NOT NULL CHECK (budget > 0),
    city TEXT DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS carts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'ACTIVE'
      CHECK (status IN ('ACTIVE', 'CHECKED_OUT')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS cart_items (
    id TEXT PRIMARY KEY,
    cart_id TEXT NOT NULL,
    dish_id TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    created_at TEXT NOT NULL,
    UNIQUE (cart_id, dish_id),
    FOREIGN KEY (cart_id) REFERENCES carts(id),
    FOREIGN KEY (dish_id) REFERENCES dishes(id)
  );

  CREATE TABLE IF NOT EXISTS dishes (
    id TEXT PRIMARY KEY,
    restaurant_id TEXT NOT NULL,
    name TEXT NOT NULL,
    price REAL NOT NULL,
    FOREIGN KEY (restaurant_id) REFERENCES restaurants(id)
  );

  CREATE TABLE IF NOT EXISTS restaurants (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    city TEXT NOT NULL,
    is_open INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    restaurant_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PLACED'
      CHECK (
        status IN (
          'PLACED',
          'ACCEPTED',
          'PREPARING',
          'OUT_FOR_DELIVERY',
          'DELIVERED',
          'CANCELLED'
        )
      ),
    total REAL NOT NULL,
    delivery_address TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (restaurant_id) REFERENCES restaurants(id)
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    dish_id TEXT NOT NULL,
    dish_name TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_price REAL NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id),
    FOREIGN KEY (dish_id) REFERENCES dishes(id)
  );

  CREATE TABLE IF NOT EXISTS confirmations (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    cart_id TEXT NOT NULL,
    total REAL NOT NULL,
    expires_at TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (cart_id) REFERENCES carts(id)
  );

  CREATE INDEX IF NOT EXISTS idx_carts_user
    ON carts(user_id);

  CREATE INDEX IF NOT EXISTS idx_cart_items_cart
    ON cart_items(cart_id);

  CREATE INDEX IF NOT EXISTS idx_orders_user
    ON orders(user_id);

  CREATE INDEX IF NOT EXISTS idx_orders_status
    ON orders(status);
`);

// Seed restaurants and dishes into SQLite.
// Restaurants must exist before their dishes because of the foreign key.
const seedDataset = db.transaction(() => {
  const insertRestaurant = db.prepare(`
    INSERT OR IGNORE INTO restaurants (
      id, name, city, is_open
    )
    VALUES (?, ?, ?, ?)
  `);

  const insertDish = db.prepare(`
    INSERT OR IGNORE INTO dishes (
      id, restaurant_id, name, price
    )
    VALUES (?, ?, ?, ?)
  `);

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

seedDataset();

// Confirm dataset integrity at startup.
const restaurantCount = db.prepare(
  "SELECT COUNT(*) AS count FROM restaurants"
).get().count;

const dishCount = db.prepare(
  "SELECT COUNT(*) AS count FROM dishes"
).get().count;

console.log(
  `Database dataset ready: ${restaurantCount} restaurants, ${dishCount} dishes.`
);

if (restaurantCount !== restaurants.length || dishCount !== dishes.length) {
  throw new Error(
    "Database dataset seeding failed. Restaurant or dish counts do not match."
  );
}

export default db;
