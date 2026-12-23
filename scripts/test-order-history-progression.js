
const BASE_URL = "http://localhost:3000";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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

  const dataLine = body.split("\n").find((line) => line.startsWith("data:"));
  const rpc = dataLine
    ? JSON.parse(dataLine.slice(5).trim())
    : JSON.parse(body);

  if (rpc.error || rpc.result?.isError) {
    throw new Error(`${name}: ${JSON.stringify(rpc.error ?? rpc.result)}`);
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
  console.log("\n=== ORDER STATUS HISTORY PROGRESSION TEST ===\n");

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

  const order = await callTool(token, "place_order", {
    confirmationId: preview.confirmationId,
    budgetApproved: false
  });

  if (order.status !== "PLACED") {
    throw new Error(`Expected PLACED, received ${order.status}.`);
  }
  console.log("PASS: Order placed.");

  const expectedStatuses = [
    "PLACED",
    "ACCEPTED",
    "PREPARING",
    "OUT_FOR_DELIVERY",
    "DELIVERED"
  ];

  console.log("\nWaiting for automatic order progression...\n");

  let latestOrder = order;

  for (let attempt = 1; attempt <= 20; attempt++) {
    await sleep(5000);

    latestOrder = await callTool(token, "track_order", {
      orderId: order.orderId
    });

    console.log(
      `Check ${attempt}: ${latestOrder.status} | History: ${
        latestOrder.statusHistory.join(" -> ")
      }`
    );

    if (latestOrder.status === "DELIVERED") {
      break;
    }
  }

  if (latestOrder.status !== "DELIVERED") {
    throw new Error(
      `Order did not reach DELIVERED. Current status: ${latestOrder.status}`
    );
  }

  if (
    JSON.stringify(latestOrder.statusHistory) !==
    JSON.stringify(expectedStatuses)
  ) {
    throw new Error(
      `Incorrect status history. Expected ${
        expectedStatuses.join(" -> ")
      }, received ${latestOrder.statusHistory.join(" -> ")}`
    );
  }

  const finalTrackedOrder = await callTool(token, "track_order", {
    orderId: order.orderId
  });

  if (
    JSON.stringify(finalTrackedOrder.statusHistory) !==
    JSON.stringify(expectedStatuses)
  ) {
    throw new Error("Final tracking did not preserve the complete history.");
  }

  console.log("\nPASS: All five lifecycle statuses recorded in order.");
  console.log("PASS: Tracking preserves the complete status history.");
  console.log("Final history:", finalTrackedOrder.statusHistory.join(" -> "));
  console.log("\nSUCCESS: Order status history progression test passed!\n");
}

main().catch((error) => {
  console.error("\nTEST FAILED:", error.message);
  process.exitCode = 1;
});
