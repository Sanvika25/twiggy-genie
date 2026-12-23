
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import db from "../config/database.js";

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  throw new Error("JWT_SECRET is missing from environment variables.");
}

const allowedDiets = ["veg", "jain", "eggetarian", "nonveg"];

function createPublicProfile(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    address: user.address,
    diet: user.diet,
    allergens: JSON.parse(user.allergens),
    budget: user.budget,
    city: user.city,
    createdAt: user.created_at
  };
}

function findUserById(userId) {
  return db.prepare(
    "SELECT * FROM users WHERE id = ?"
  ).get(userId);
}

// Register and permanently save a new user.
export async function registerUser({
  name,
  email,
  password,
  address = "",
  diet = "nonveg",
  allergens = [],
  budget = 2000,
  city = ""
}) {
  if (
    typeof name !== "string" ||
    !name.trim() ||
    typeof email !== "string" ||
    !email.trim() ||
    typeof password !== "string" ||
    password.length < 8
  ) {
    throw new Error("Valid name, email and password of at least 8 characters are required.");
  }

  const normalizedEmail = email.trim().toLowerCase();

  if (!allowedDiets.includes(diet)) {
    throw new Error("Invalid diet preference.");
  }

  if (!Array.isArray(allergens)) {
    throw new Error("Allergens must be an array.");
  }

  if (!Number.isFinite(budget) || budget <= 0) {
    throw new Error("Budget must be a positive number.");
  }

  const existingUser = db.prepare(
    "SELECT id FROM users WHERE email = ?"
  ).get(normalizedEmail);

  if (existingUser) {
    throw new Error("An account with this email already exists.");
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const userId = randomUUID();
  const createdAt = new Date().toISOString();

  db.prepare(`
    INSERT INTO users (
      id,
      name,
      email,
      password_hash,
      address,
      diet,
      allergens,
      budget,
      city,
      created_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    userId,
    name.trim(),
    normalizedEmail,
    passwordHash,
    address,
    diet,
    JSON.stringify(allergens),
    budget,
    city,
    createdAt
  );

  return createPublicProfile(findUserById(userId));
}

// Authenticate a user using the saved password hash.
export async function loginUser({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();

  const user = db.prepare(
    "SELECT * FROM users WHERE email = ?"
  ).get(normalizedEmail);

  if (!user) {
    throw new Error("Invalid email or password.");
  }

  const passwordMatches = await bcrypt.compare(
    password,
    user.password_hash
  );

  if (!passwordMatches) {
    throw new Error("Invalid email or password.");
  }

  return {
    token: createAccessToken(user),
    user: createPublicProfile(user)
  };
}

// Generate a signed token for the authenticated user.
export function createAccessToken(user) {
  return jwt.sign(
    { sub: user.id },
    JWT_SECRET,
    { expiresIn: "7d" }
  );
}

// Verify a token and retrieve its database user.
export function verifyAccessToken(token) {
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = findUserById(payload.sub);

    if (!user) {
      throw new Error("User account not found.");
    }

    return createPublicProfile(user);
  } catch {
    throw new Error("Invalid or expired authentication token.");
  }
}

// Retrieve a user's saved profile.
export function getUserProfile(userId) {
  const user = findUserById(userId);

  if (!user) {
    throw new Error("User not found.");
  }

  return createPublicProfile(user);
}

// Update a user's saved profile.
export function updateUserProfile(userId, updates) {
  const user = findUserById(userId);

  if (!user) {
    throw new Error("User not found.");
  }

  const allowedFields = [
    "name",
    "address",
    "diet",
    "allergens",
    "budget",
    "city"
  ];

  const columns = {
    name: "name",
    address: "address",
    diet: "diet",
    allergens: "allergens",
    budget: "budget",
    city: "city"
  };

  const changes = [];

  for (const [key, value] of Object.entries(updates)) {
    if (!allowedFields.includes(key)) {
      throw new Error(`Profile field cannot be updated: ${key}`);
    }

    if (key === "diet" && !allowedDiets.includes(value)) {
      throw new Error("Invalid diet preference.");
    }

    if (key === "allergens" && !Array.isArray(value)) {
      throw new Error("Allergens must be an array.");
    }

    if (
      key === "budget" &&
      (!Number.isFinite(value) || value <= 0)
    ) {
      throw new Error("Budget must be a positive number.");
    }

    if (
      ["name", "address", "city"].includes(key) &&
      typeof value !== "string"
    ) {
      throw new Error(`${key} must be text.`);
    }

    const storedValue =
      key === "allergens" ? JSON.stringify(value) : value;

    changes.push({
      column: columns[key],
      value: storedValue
    });
  }

  if (changes.length > 0) {
    const assignments = changes
      .map((change) => `${change.column} = ?`)
      .join(", ");

    db.prepare(
      `UPDATE users SET ${assignments} WHERE id = ?`
    ).run(
      ...changes.map((change) => change.value),
      userId
    );
  }

  return createPublicProfile(findUserById(userId));
}
