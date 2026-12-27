const ALIASES = {
  peanut: "peanut",
  peanuts: "peanut",
  tree_nut: "tree_nut",
  tree_nuts: "tree_nut",
  "tree nut": "tree_nut",
  "tree nuts": "tree_nut",
  milk: "milk",
  dairy: "dairy",
  egg: "egg",
  eggs: "egg",
  soy: "soy",
  soya: "soy",
  wheat: "wheat",
  gluten: "gluten",
  shellfish: "shellfish",
  fish: "fish",
  sesame: "sesame"
};

export function normalizeAllergen(value) {
  const key = String(value ?? "")
    .toLowerCase()
    .trim()
    .replace(/[-\s]+/g, "_");

  return ALIASES[key] ?? key;
}

export function findAllergenConflicts(dishAllergens = [], userAllergens = []) {
  const dish = new Set(dishAllergens.map(normalizeAllergen));
  return userAllergens
    .map(normalizeAllergen)
    .filter(allergen => dish.has(allergen));
}
