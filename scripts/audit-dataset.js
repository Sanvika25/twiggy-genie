
import fs from "node:fs";

const restaurants = JSON.parse(
  fs.readFileSync("twiggy_genie_v1/restaurants.json", "utf8")
);

const dishes = JSON.parse(
  fs.readFileSync("twiggy_genie_v1/dishes.json", "utf8")
);

const restaurantIds = new Set(restaurants.map(x => x.id));
const dishIds = new Set(dishes.map(x => x.id));

const invalidDishes = dishes.filter(x =>
  !x.id ||
  !x.restaurant_id ||
  !x.name ||
  !restaurantIds.has(x.restaurant_id) ||
  !Number.isFinite(x.price) ||
  x.price <= 0 ||
  !Number.isFinite(x.prep_minutes) ||
  x.prep_minutes <= 0 ||
  !Number.isFinite(x.rating) ||
  x.rating < 0 ||
  x.rating > 5 ||
  !Number.isInteger(x.spice_level) ||
  x.spice_level < 0 ||
  x.spice_level > 5 ||
  !["veg", "egg", "nonveg"].includes(x.veg_type) ||
  !Array.isArray(x.allergens)
);

console.log("DATASET VALIDATION");
console.log("------------------");
console.log("Restaurants:", restaurants.length);
console.log("Dishes:", dishes.length);
console.log("Unique restaurant IDs:", restaurantIds.size);
console.log("Unique dish IDs:", dishIds.size);
console.log("Invalid dishes:", invalidDishes.length);

if (invalidDishes.length === 0) {
  console.log("\nSUCCESS: All dish records passed validation!");
} else {
  console.log("\nRecords requiring inspection:");
  console.log(invalidDishes.slice(0, 10));
}
