
const BASE_URL = "http://localhost:3000";

async function request(path, options = {}) {
  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      `${path} failed (${response.status}): ${JSON.stringify(data)}`
    );
  }

  return data;
}

async function chat(token, message, history = []) {
  return request("/api/auth/agent/chat", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ message, history }),
  });
}

async function main() {
  console.log("STEP 1: Creating a fresh test user...");

  const auth = await request("/api/eval/token", {
    method: "POST",
    body: JSON.stringify({
      diet: "veg",
      allergens: [],
      city: "Bengaluru",
      budget: 2000,
    }),
  });

  const token = auth.token;
  if (!token) throw new Error("Evaluation token was not returned.");

  console.log("SUCCESS: Test user created.");

  console.log("\nSTEP 2: Adding the exact Medu Vada dish...");

  const addResponse = await chat(
    token,
    "Add one Medu Vada with dish ID D0006 from Chaat Hub 1 to my cart."
  );

  console.log("Genie's response:", addResponse.reply);

  console.log("\nSTEP 3: Requesting order preview...");

  const previewResponse = await chat(token, "Preview my order.");

  console.log("Preview response:", JSON.stringify(previewResponse, null, 2));

  const previewToolCalled = (previewResponse.toolCalls || [])
    .some((tool) => tool.name === "preview_order");

  const placementBeforeApproval = (previewResponse.toolCalls || [])
    .some((tool) => tool.name === "place_order");

  if (!previewToolCalled) {
    throw new Error("FAIL: Genie did not call preview_order.");
  }

  if (placementBeforeApproval) {
    throw new Error("FAIL: Genie attempted to place the order before approval.");
  }

  if (previewResponse.awaitingConfirmation !== true) {
    throw new Error("FAIL: Genie did not wait for confirmation.");
  }

  console.log("SUCCESS: Order previewed. No order placed before approval.");

  console.log("\nSTEP 4: Giving explicit confirmation...");

  const confirmationResponse = await chat(
    token,
    "Yes, place the order.",
    [
      { role: "user", text: "Preview my order." },
      {
        role: "model",
        text: previewResponse.reply || "Here is your order preview.",
      },
    ]
  );

  console.log(
    "Confirmation response:",
    JSON.stringify(confirmationResponse, null, 2)
  );

  const placementToolCalled = (confirmationResponse.toolCalls || [])
    .some((tool) => tool.name === "place_order");

  if (!placementToolCalled) {
    throw new Error("FAIL: place_order was not called after confirmation.");
  }

  const placementResult = (confirmationResponse.toolCalls || [])
    .find((tool) => tool.name === "place_order")?.result;

  if (!placementResult || placementResult.isError) {
    throw new Error("FAIL: Order placement returned an error.");
  }

  console.log("\nSUCCESS: Explicit confirmation triggered order placement.");
  console.log("Order result:", JSON.stringify(placementResult, null, 2));
  console.log("\nALL ORDER-CONFIRMATION TESTS PASSED.");
}

main().catch((error) => {
  console.error("\nTEST FAILED:", error.message);
  process.exitCode = 1;
});
