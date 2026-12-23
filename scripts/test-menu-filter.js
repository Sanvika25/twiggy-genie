
const BASE_URL = "http://localhost:3000";

async function main() {
  console.log("\n=== TWIGGY GENIE MENU FILTER TEST ===\n");

  const tokenResponse = await fetch(`${BASE_URL}/api/eval/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 500
    })
  });

  const tokenData = await tokenResponse.json();

  if (!tokenResponse.ok || !tokenData.token) {
    throw new Error(`Token creation failed: ${JSON.stringify(tokenData)}`);
  }

  console.log("PASS: Test user token created.");

  const mcpResponse = await fetch(`${BASE_URL}/mcp`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Accept": "application/json, text/event-stream",
      "Authorization": `Bearer ${tokenData.token}`
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "get_menu",
        arguments: { restaurantId: "R001" }
      }
    })
  });

  const responseText = await mcpResponse.text();

  if (!mcpResponse.ok) {
    throw new Error(`MCP request failed: ${responseText}`);
  }

  const dataLine = responseText
    .split("\n")
    .find(line => line.startsWith("data:"));

  const rpcResponse = dataLine
    ? JSON.parse(dataLine.slice(5).trim())
    : JSON.parse(responseText);

  if (rpcResponse.error || rpcResponse.result?.isError) {
    throw new Error(JSON.stringify(rpcResponse.error ?? rpcResponse.result));
  }

  const resultText = rpcResponse.result?.content?.find(
    item => item.type === "text"
  )?.text;

  if (!resultText) {
    throw new Error("No menu data received from MCP.");
  }

  const menuData = JSON.parse(resultText);
  const dishes = menuData.dishes;

  if (!Array.isArray(dishes)) {
    throw new Error("Invalid menu response: dishes array missing.");
  }

  const nonVegetarian = dishes.filter(
    dish => dish.veg_type !== "veg"
  );

  const peanutContaining = dishes.filter(
    dish => (dish.allergens ?? []).some(
      allergen => String(allergen).toLowerCase().trim() === "peanut"
    )
  );

  console.log(`Restaurant: ${menuData.restaurant?.name ?? "R001"}`);
  console.log(`Returned dishes: ${dishes.length}`);
  console.log(`Non-vegetarian dishes: ${nonVegetarian.length}`);
  console.log(`Peanut-containing dishes: ${peanutContaining.length}`);

  if (dishes.length === 0) {
    throw new Error("No compatible dishes returned.");
  }

  if (nonVegetarian.length || peanutContaining.length) {
    throw new Error("Dietary or allergen filtering FAILED.");
  }

  console.log("\nPASS: All returned dishes are vegetarian.");
  console.log("PASS: No returned dishes contain peanuts.");
  console.log("\nSUCCESS: MCP get_menu filtering test passed!");
}

main().catch(error => {
  console.error("\nTEST FAILED:", error.message);
  process.exitCode = 1;
});
