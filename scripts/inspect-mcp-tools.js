
const BASE_URL = "http://localhost:3000";

async function main() {
  const tokenResponse = await fetch(`${BASE_URL}/api/eval/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      diet: "veg",
      allergens: [],
      city: "Bengaluru",
      budget: 2000
    })
  });

  const tokenData = await tokenResponse.json();

  if (!tokenResponse.ok || !tokenData.token) {
    throw new Error(`Token creation failed: ${JSON.stringify(tokenData)}`);
  }

  console.log("PASS: Valid test token created.");

  const response = await fetch(`${BASE_URL}/mcp`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Accept": "application/json, text/event-stream",
      "Authorization": `Bearer ${tokenData.token}`
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/list",
      params: {}
    })
  });

  const body = await response.text();

  console.log("HTTP status:", response.status);

  if (!response.ok) {
    throw new Error(body);
  }

  const dataLine = body.split("\n").find(line => line.startsWith("data:"));
  const result = dataLine
    ? JSON.parse(dataLine.slice(5).trim())
    : JSON.parse(body);

  if (result.error) {
    throw new Error(JSON.stringify(result.error));
  }

  const tools = result.result?.tools ?? [];

  console.log("\n=== MCP TOOL DEFINITIONS ===\n");
  console.log(JSON.stringify(tools, null, 2));
  console.log(`\nTotal tools: ${tools.length}`);

  if (tools.length !== 8) {
    throw new Error(`Expected 8 tools, received ${tools.length}.`);
  }

  console.log("\nSUCCESS: All eight MCP tool schemas retrieved.");
}

main().catch(error => {
  console.error("\nFAILED:", error.message);
  process.exitCode = 1;
});
