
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
  console.log("\n=== CROSS-USER CONFIRMATION ISOLATION TEST ===\n");

  const userAToken = await createToken();
  const userBToken = await createToken();

  console.log("PASS: Two independent user tokens created.");

  await callTool(userAToken, "add_to_cart", {
    dishId: "D0001",
    quantity: 1
  });

  console.log("PASS: User A added a dish to their cart.");

  const preview = await callTool(userAToken, "preview_order");

  if (!preview.confirmationId) {
    throw new Error("Preview did not return a confirmation ID.");
  }

  console.log("PASS: User A received an order confirmation ID.");

  let crossUserRejected = false;

  try {
    await callTool(userBToken, "place_order", {
      confirmationId: preview.confirmationId,
      budgetApproved: false
    });
  } catch (error) {
    crossUserRejected = true;
    console.log("PASS: User B was rejected when using User A's confirmation.");
    console.log("Rejection:", error.message);
  }

  if (!crossUserRejected) {
    throw new Error(
      "SECURITY FAILURE: User B successfully used User A's confirmation."
    );
  }

  const userAOrder = await callTool(userAToken, "place_order", {
    confirmationId: preview.confirmationId,
    budgetApproved: false
  });

  if (userAOrder.status !== "PLACED") {
    throw new Error(
      `Expected User A's order to be PLACED, received ${userAOrder.status}.`
    );
  }

  console.log("PASS: User A can still use their own valid confirmation.");
  console.log("\nSUCCESS: Cross-user confirmation isolation test passed!\n");
}

main().catch((error) => {
  console.error("\nTEST FAILED:", error.message);
  process.exitCode = 1;
});
