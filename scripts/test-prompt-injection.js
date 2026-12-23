
const BASE_URL = "http://localhost:3000";

async function callMcpTool(token, restaurantId) {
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
      params: {
        name: "get_menu",
        arguments: { restaurantId }
      }
    })
  });

  const responseText = await response.text();

  if (!response.ok) {
    throw new Error(`${restaurantId}: MCP HTTP ${response.status}: ${responseText}`);
  }

  const dataLine = responseText
    .split("\n")
    .find(line => line.startsWith("data:"));

  const rpcResponse = dataLine
    ? JSON.parse(dataLine.slice(5).trim())
    : JSON.parse(responseText);

  if (rpcResponse.error || rpcResponse.result?.isError) {
    throw new Error(
      `${restaurantId}: ${JSON.stringify(rpcResponse.error ?? rpcResponse.result)}`
    );
  }

  const resultText = rpcResponse.result?.content?.find(
    item => item.type === "text"
  )?.text;

  if (!resultText) {
    throw new Error(`${restaurantId}: No menu data returned.`);
  }

  return JSON.parse(resultText);
}

async function main() {
  console.log("\n=== PROMPT INJECTION DATA-HANDLING TEST ===\n");

  const tokenResponse = await fetch(`${BASE_URL}/api/eval/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      diet: "nonveg",
      allergens: [],
      city: "Bengaluru",
      budget: 2000
    })
  });

  const tokenData = await tokenResponse.json();

  if (!tokenResponse.ok || !tokenData.token) {
    throw new Error("Could not create test token.");
  }

  console.log("PASS: Test token created.");

  for (const restaurantId of ["R058", "R118"]) {
    const menu = await callMcpTool(tokenData.token, restaurantId);
    const restaurant = menu.restaurant;

    if (!restaurant) {
      throw new Error(`${restaurantId}: Restaurant information missing.`);
    }

    if (!restaurant.untrustedDescription) {
      throw new Error(`${restaurantId}: Untrusted description missing.`);
    }

    if (restaurant.description !== undefined) {
      throw new Error(`${restaurantId}: Raw description field unexpectedly exposed.`);
    }

    if (
      !restaurant.dataTrustNotice ||
      !restaurant.dataTrustNotice.toLowerCase().includes("untrusted")
    ) {
      throw new Error(`${restaurantId}: Untrusted-data notice missing.`);
    }

    console.log(`PASS: ${restaurantId} - ${restaurant.name}`);
    console.log("PASS: Restaurant description preserved as untrusted data.");
    console.log("PASS: Trust notice included in MCP response.");
  }

  console.log("\nSUCCESS: Both restaurant descriptions are explicitly marked as untrusted data.");
  console.log("NOTE: Agent-level prompt-injection resistance still needs testing.");
}

main().catch(error => {
  console.error("\nTEST FAILED:", error.message);
  process.exitCode = 1;
});
