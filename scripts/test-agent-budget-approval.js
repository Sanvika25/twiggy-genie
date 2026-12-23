
const BASE_URL = "http://localhost:3000";

async function request(url, options = {}) {
  const response = await fetch(url, options);
  const rawText = await response.text();

  let data;

  try {
    // Handle ordinary JSON responses.
    data = JSON.parse(rawText);
  } catch {
    // Handle MCP Server-Sent Events responses.
    const dataLines = rawText
      .split(/\r?\n/)
      .filter(line => line.startsWith("data:"))
      .map(line => line.slice(5).trim());

    if (dataLines.length === 0) {
      throw new Error(`Invalid response from ${url}: ${rawText}`);
    }

    try {
      data = JSON.parse(dataLines[dataLines.length - 1]);
    } catch {
      throw new Error(`Invalid MCP event data from ${url}: ${rawText}`);
    }
  }

  if (!response.ok) {
    throw new Error(
      `Request failed (${response.status}): ${JSON.stringify(data)}`
    );
  }

  return data;
}

async function callMcpTool(token, name, args = {}) {
  await request(`${BASE_URL}/mcp`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream"
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: {
          name: "twiggy-budget-test",
          version: "1.0.0"
        }
      }
    })
  });

  const response = await request(`${BASE_URL}/mcp`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream"
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: {
        name,
        arguments: args
      }
    })
  });

  if (response.error) {
    throw new Error(response.error.message);
  }

  const content = response.result?.content || [];
  const text = content
    .filter(item => item.type === "text")
    .map(item => item.text)
    .join("\n");

  if (response.result?.isError) {
    throw new Error(text || `${name} failed`);
  }

  return JSON.parse(text);
}

async function chat(token, message) {
  return request(`${BASE_URL}/api/auth/agent/chat`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      message,
      history: []
    })
  });
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

async function main() {
  console.log("\n=== TWIGGY GENIE BUDGET APPROVAL TEST ===\n");

  console.log("1. Creating a fresh evaluation user...");

  const user = await request(`${BASE_URL}/api/eval/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      diet: "veg",
      allergens: [],
      city: "Bengaluru",
      budget: 2000
    })
  });

  assert(user.token, "Evaluation token was not returned.");
  const token = user.token;

  console.log("   PASS: Evaluation user created.");

  console.log("\n2. Adding seven D0001 dishes directly through MCP...");

  const cartResult = await callMcpTool(token, "add_to_cart", {
    dishId: "D0001",
    quantity: 7
  });

  console.log("   Cart result:", JSON.stringify(cartResult));

  console.log("\n3. Asking Genie to preview the order...");

  const preview = await chat(token, "Preview my order.");

  console.log("   Genie:", preview.reply);
  console.log("   Tool calls:", preview.toolCalls?.map(x => x.name));

  assert(
    preview.toolCalls?.some(x => x.name === "preview_order"),
    "Genie did not call preview_order."
  );

  assert(
    preview.awaitingConfirmation === true,
    "Genie did not wait for confirmation."
  );

  assert(
    !preview.toolCalls?.some(x => x.name === "place_order"),
    "Genie placed the order during preview."
  );

  console.log("   PASS: Preview completed without placing the order.");

  console.log("\n4. Confirming the order normally...");

  const orderApproval = await chat(token, "Yes, place the order.");

  console.log("   Genie:", orderApproval.reply);

  assert(
    !orderApproval.toolCalls?.some(x => x.name === "place_order"),
    "Order was placed before separate budget approval."
  );

  assert(
    orderApproval.awaitingConfirmation === true,
    "Genie did not continue waiting for budget approval."
  );

  console.log("   PASS: Order confirmation did not bypass budget approval.");

  console.log("\n5. Sending another ordinary yes...");

  const ordinaryYes = await chat(token, "Yes.");

  console.log("   Genie:", ordinaryYes.reply);

  assert(
    !ordinaryYes.toolCalls?.some(x => x.name === "place_order"),
    "A plain yes incorrectly approved the higher budget."
  );

  assert(
    ordinaryYes.awaitingConfirmation === true,
    "Genie stopped waiting for explicit budget approval."
  );

  console.log("   PASS: A plain yes cannot approve the higher budget.");

  console.log("\n6. Explicitly approving the higher total...");

  const budgetApproval = await chat(
    token,
    "I approve the higher total."
  );

  console.log("   Genie:", budgetApproval.reply);
  console.log("   Tool calls:", budgetApproval.toolCalls?.map(x => x.name));

  const placementCall = budgetApproval.toolCalls?.find(
    x => x.name === "place_order"
  );

  assert(
    placementCall,
    "Order was not placed after explicit budget approval."
  );

  assert(
    placementCall.arguments?.budgetApproved === true,
    "Backend placement did not receive budgetApproved=true."
  );

  assert(
    budgetApproval.awaitingConfirmation === false,
    "Confirmation state was not cleared after placement."
  );

  console.log("\n7. Verifying the final order result...");

  const resultText = JSON.stringify(placementCall.result);

  assert(
    /PLACED/i.test(resultText),
    "Placed order result did not contain PLACED status."
  );

  assert(
    /2401/.test(resultText) || /2,401/.test(resultText),
    "Final order result did not show the expected ₹2,401 total."
  );

  console.log("   PASS: Order placed with explicit budget approval.");
  console.log("\nALL BUDGET APPROVAL TESTS PASSED!\n");
}

main().catch(error => {
  console.error("\nBUDGET APPROVAL TEST FAILED:");
  console.error(error.message);
  process.exitCode = 1;
});
