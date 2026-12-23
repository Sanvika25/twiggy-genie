
import {
  registerUser,
  loginUser,
  verifyAccessToken,
  updateUserProfile
} from "../src/services/auth.service.js";

async function testAuthentication() {
  console.log("\n--- TEST 1: USER REGISTRATION ---");

  const registeredUser = await registerUser({
    name: "Test User",
    email: "test@twiggy.com",
    password: "TestPassword123",
    address: "Hyderabad",
    diet: "veg",
    allergens: ["peanut"],
    budget: 500,
    city: "Hyderabad"
  });

  console.log("Registered user:", registeredUser);

  console.log("\n--- TEST 2: USER LOGIN ---");

  const loginResult = await loginUser({
    email: "test@twiggy.com",
    password: "TestPassword123"
  });

  console.log("Login successful:", Boolean(loginResult.token));

  console.log("\n--- TEST 3: TOKEN AUTHENTICATION ---");

  const authenticatedUser = verifyAccessToken(loginResult.token);

  console.log("Authenticated user:", authenticatedUser.email);

  console.log("\n--- TEST 4: PROFILE UPDATE ---");

  const updatedUser = updateUserProfile(
    authenticatedUser.id,
    {
      budget: 700,
      allergens: ["peanut", "tree_nut"]
    }
  );

  console.log("Updated budget:", updatedUser.budget);
  console.log("Updated allergens:", updatedUser.allergens);

  console.log("\n--- TEST 5: INVALID PASSWORD ---");

  try {
    await loginUser({
      email: "test@twiggy.com",
      password: "WrongPassword"
    });
  } catch (error) {
    console.log("Invalid login rejected:", error.message);
  }

  console.log("\nSUCCESS: All authentication tests completed!");
}

testAuthentication().catch((error) => {
  console.error("Authentication test failed:", error);
  process.exitCode = 1;
});