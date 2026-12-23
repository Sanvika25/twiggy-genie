
const BASE_URL = "http://localhost:3000";

async function createToken() {
  const response = await fetch(`${BASE_URL}/api/eval/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      diet: "veg",
      allergens: [],
      city: "Bengaluru",
      budget: 2000
    })
  });

  const data = await response.json();

  if (!response.ok || !data.token) {
    throw new Error(`Token creation failed: ${JSON.stringify(data)}`);
  }

  return data.token;
}

async function callTool(token, name, args = {}) {
  const response = await fetch(`${BASE_URL}/mcp`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Accept": "application/json, text/event-stream",
      "Authorization": `Bearer ${token}`
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name, arguments: args }
    })
  });

  const body = await response.text();
  const dataLine = body.split("\n").find((line) => line.startsWith("data:"));
  const rpc = dataLine
    ? JSON.parse(dataLine.slice(5).trim())
    : JSON.parse(body);

  if (!response.ok || rpc.error || rpc.result?.isError) {
    throw new Error(
      `${name} failed: ${JSON.stringify(rpc.error ?? rpc.result ?? body)}`
    );
  }

  const resultText = rpc.result?.content?.find(
    (item) => item.type === "text"
  )?.text;

  if (!resultText) {
    throw new Error(`${name} returned no result.`);
  }

  return JSON.parse(resultText);
}

async function main() {
  console.log("\n=== ORDER CONFIRMATION EXPIRY TEST ===\n");

  const token = await createToken();
  console.log("PASS: Test user created.");

  await callTool(token, "add_to_cart", {
    dishId: "D0001",
    quantity: 1
  });

  console.log("PASS: Dish added to cart.");

  const preview = await callTool(token, "preview_order");

  if (!preview.confirmationId) {
    throw new Error("Preview did not return a confirmation ID.");
  }

  console.log("PASS: Order preview generated.");
  console.log("Waiting 5 minutes and 5 seconds for expiry...");

  await new Promise((resolve) => setTimeout(resolve, 305000));

  console.log("Attempting to use the expired confirmation...");

  let rejected = false;

  try {
    await callTool(token, "place_order", {
      confirmationId: preview.confirmationId,
      budgetApproved: false
    });
  } catch (error) {
    rejected = true;
    console.log("PASS: Expired confirmation was rejected.");
    console.log("Rejection:", error.message);
  }

  if (!rejected) {
    throw new Error(
      "SECURITY FAILURE: An expired confirmation placed an order."
    );
  }

  console.log("\nSUCCESS: Confirmation expiry test passed!\n");
}

main().catch((error) => {
  console.error("\nTEST FAILED:", error.message);
  process.exitCode = 1;
});
