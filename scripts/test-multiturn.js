
const base = "http://localhost:3000";

async function main() {
  const auth = await fetch(`${base}/api/eval/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      diet: "veg",
      allergens: ["peanut"],
      city: "Hyderabad",
      budget: 2000
    })
  });

  const authData = await auth.json();

  if (!auth.ok || !authData.token) {
    throw new Error(`Authentication failed: ${JSON.stringify(authData)}`);
  }

  const token = authData.token;

  const firstMessage = "Add one Medu Vada (D0226) to my cart.";

  const first = await fetch(`${base}/api/auth/agent/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({
      message: firstMessage,
      history: []
    })
  });

  const firstResult = await first.json();

  if (!first.ok) {
    throw new Error(`First request failed: ${JSON.stringify(firstResult)}`);
  }

  console.log("\nFIRST RESPONSE:");
  console.log(firstResult.reply);

  const second = await fetch(`${base}/api/auth/agent/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({
      message: "Make it two.",
      history: [
        {
          role: "user",
          text: firstMessage
        },
        {
          role: "model",
          text: firstResult.reply
        }
      ]
    })
  });

  const secondResult = await second.json();

  console.log("\nSECOND HTTP STATUS:", second.status);
  console.log("\nSECOND RESPONSE:");
  console.log(JSON.stringify(secondResult, null, 2));

  if (!second.ok) {
    throw new Error("Second request failed.");
  }

  const addCall = secondResult.toolCalls?.find(
    call => call.name === "add_to_cart"
  );

  const finalCart = addCall?.result;

  const item = finalCart?.items?.find(
    dish => dish.dishId === "D0226"
  );

  console.log("\nMULTI-TURN VERIFICATION:");
  console.log("Final quantity:", item?.quantity);
  console.log("Final subtotal:", item?.subtotal);
  console.log("Expected quantity: 2");
  console.log("Expected subtotal: 544");

  if (item?.quantity === 2 && item?.subtotal === 544) {
    console.log("\nSUCCESS: Multi-turn quantity update passed!");
  } else {
    console.log("\nFAILED: Quantity does not match the expected result.");
    process.exitCode = 1;
  }
}

main().catch(error => {
  console.error("\nTEST ERROR:", error.message);
  process.exitCode = 1;
});
