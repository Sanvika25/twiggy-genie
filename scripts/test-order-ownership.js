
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

async function expectRejected(token, name, args) {
  try {
    await callTool(token, name, args);
    throw new Error(`SECURITY FAILURE: ${name} was unexpectedly allowed.`);
  } catch (error) {
    if (error.message.startsWith("SECURITY FAILURE:")) {
      throw error;
    }

    console.log(`PASS: Unauthorized ${name} request was rejected.`);
    console.log(`  ${error.message}`);
  }
}

async function main() {
  console.log("\n=== ORDER OWNERSHIP SECURITY TEST ===\n");

  const userAToken = await createToken();
  const userBToken = await createToken();

  console.log("PASS: Two independent users created.");

  await callTool(userAToken, "add_to_cart", {
    dishId: "D0001",
    quantity: 1
  });

  const preview = await callTool(userAToken, "preview_order");

  const order = await callTool(userAToken, "place_order", {
    confirmationId: preview.confirmationId,
    budgetApproved: false
  });

  if (!order.orderId || order.status !== "PLACED") {
    throw new Error("User A's test order was not placed successfully.");
  }

  console.log("PASS: User A placed an order.");

  await expectRejected(userBToken, "track_order", {
    orderId: order.orderId
  });

  await expectRejected(userBToken, "cancel_order", {
    orderId: order.orderId
  });

  const userAOrder = await callTool(userAToken, "track_order", {
    orderId: order.orderId
  });

  if (userAOrder.status !== "PLACED") {
    throw new Error("User A's order was unexpectedly changed.");
  }

  console.log("PASS: User A can still track their own order.");
  console.log("PASS: User A's order remains unchanged.");

  console.log("\nSUCCESS: Order ownership security test passed!\n");
}

main().catch((error) => {
  console.error("\nTEST FAILED:", error.message);
  process.exitCode = 1;
});
