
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

  if (!response.ok) {
    throw new Error(`${name} failed (${response.status}): ${body}`);
  }

  const dataLine = body.split("\n").find(line => line.startsWith("data:"));
  const rpc = dataLine
    ? JSON.parse(dataLine.slice(5).trim())
    : JSON.parse(body);

  if (rpc.error || rpc.result?.isError) {
    throw new Error(
      `${name}: ${JSON.stringify(rpc.error ?? rpc.result)}`
    );
  }

  const resultText = rpc.result?.content?.find(
    item => item.type === "text"
  )?.text;

  if (!resultText) {
    throw new Error(`${name} returned no result.`);
  }

  return JSON.parse(resultText);
}

async function main() {
  console.log("\n=== ORDER CANCELLATION HISTORY TEST ===\n");

  const token = await createToken();
  console.log("PASS: Test user created.");

  const cart = await callTool(token, "add_to_cart", {
    dishId: "D0001",
    quantity: 1
  });

  console.log("PASS: Dish added to cart.");

  const preview = await callTool(token, "preview_order");

  if (!preview.confirmationId) {
    throw new Error("Order preview did not return a confirmation ID.");
  }

  console.log("PASS: Order preview generated.");

  const order = await callTool(token, "place_order", {
    confirmationId: preview.confirmationId,
    budgetApproved: false
  });

  if (order.status !== "PLACED") {
    throw new Error(`Expected PLACED, received ${order.status}.`);
  }

  if (JSON.stringify(order.statusHistory) !== JSON.stringify(["PLACED"])) {
    throw new Error(
      `Incorrect initial history: ${JSON.stringify(order.statusHistory)}`
    );
  }

  console.log("PASS: Order placed.");
  console.log("Initial history:", order.statusHistory.join(" -> "));

  const cancelled = await callTool(token, "cancel_order", {
    orderId: order.orderId
  });

  const expectedHistory = ["PLACED", "CANCELLED"];

  if (
    JSON.stringify(cancelled.statusHistory) !==
    JSON.stringify(expectedHistory)
  ) {
    throw new Error(
      `Expected ${expectedHistory.join(" -> ")}, received ${
        cancelled.statusHistory.join(" -> ")
      }`
    );
  }

  if (cancelled.status !== "CANCELLED") {
    throw new Error(`Expected CANCELLED, received ${cancelled.status}.`);
  }

  console.log("PASS: Order cancelled.");
  console.log("Final history:", cancelled.statusHistory.join(" -> "));

  const tracked = await callTool(token, "track_order", {
    orderId: order.orderId
  });

  if (
    JSON.stringify(tracked.statusHistory) !==
    JSON.stringify(expectedHistory)
  ) {
    throw new Error("Tracked order did not preserve cancellation history.");
  }

  console.log("PASS: Tracking returns persistent status history.");
  console.log("\nSUCCESS: Cancellation history test passed!\n");
}

main().catch(error => {
  console.error("\nTEST FAILED:", error.message);
  process.exitCode = 1;
});
