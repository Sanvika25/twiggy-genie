
const baseUrl = "http://localhost:3000";

async function readMcpResponse(response) {
  const body = await response.text();
  const dataLine = body.split("\n").find(line => line.startsWith("data: "));
  if (!dataLine) throw new Error("No MCP response data: " + body);
  return JSON.parse(dataLine.slice(6));
}

async function main() {
  const tokenResponse = await fetch(`${baseUrl}/api/eval/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      diet: "jain",
      allergens: [],
      city: "Bengaluru",
      budget: 500
    })
  });

  const tokenData = await tokenResponse.json();
  if (!tokenResponse.ok || !tokenData.token) {
    throw new Error("Token creation failed: " + JSON.stringify(tokenData));
  }

  const headers = {
    "Content-Type": "application/json",
    "Accept": "application/json, text/event-stream",
    "Authorization": `Bearer ${tokenData.token}`,
    "MCP-Protocol-Version": "2025-03-26"
  };

  const initResponse = await fetch(`${baseUrl}/mcp`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "twiggy-jain-test", version: "1.0.0" }
      }
    })
  });

  if (!initResponse.ok) throw new Error(await initResponse.text());
  await readMcpResponse(initResponse);

  const menuResponse = await fetch(`${baseUrl}/mcp`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: {
        name: "get_menu",
        arguments: { restaurantId: "R001" }
      }
    })
  });

  if (!menuResponse.ok) throw new Error(await menuResponse.text());

  const result = await readMcpResponse(menuResponse);
  const menu = JSON.parse(result.result.content[0].text);

  const invalidDishes = menu.dishes.filter(
    dish => dish.veg_type !== "veg" || dish.jain_friendly !== true
  );

  console.log("Restaurant:", menu.restaurant.name);
  console.log("Original menu:", menu.totalMenuDishes);
  console.log("Jain-compatible dishes:", menu.compatibleDishCount);
  console.log("Invalid dishes found:", invalidDishes.length);
  console.log("Jain filtering:", invalidDishes.length === 0 ? "PASSED" : "FAILED");

  if (invalidDishes.length > 0) {
    console.log("Invalid dishes:", invalidDishes);
    process.exitCode = 1;
  }
}

main().catch(error => {
  console.error("TEST FAILED:", error.message);
  process.exitCode = 1;
});
