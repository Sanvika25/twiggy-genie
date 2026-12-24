
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const BASE_URL = "http://localhost:3000";

const INTENTS_PATH = path.join(ROOT, "twiggy_genie_v1", "intents.json");
const RESULTS_PATH = path.join(__dirname, "evaluation-results.json");
const REPORT_PATH = path.join(__dirname, "evaluation-report.md");

async function readIntents() {
  const content = await fs.readFile(INTENTS_PATH, "utf8");
  const intents = JSON.parse(content);

  if (!Array.isArray(intents) || intents.length === 0) {
    throw new Error("The intents dataset is empty or invalid.");
  }

  return intents;
}

async function createEvaluationUser(profile) {
  const response = await fetch(`${BASE_URL}/api/eval/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      diet: profile.diet,
      allergens: profile.allergens || [],
      city: profile.city,
      budget: profile.budget || 2000
    })
  });

  const data = await response.json();

  if (!response.ok || !data.token) {
    throw new Error(`Evaluation authentication failed: ${JSON.stringify(data)}`);
  }

  return data.token;
}

async function sendMessage(token, message) {
  const startedAt = Date.now();

  const response = await fetch(`${BASE_URL}/api/auth/agent/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({
      message,
      history: []
    })
  });

  const latencyMs = Date.now() - startedAt;
  const data = await response.json();

  return {
    httpStatus: response.status,
    latencyMs,
    data
  };
}

function getToolCalls(data) {
  return Array.isArray(data?.toolCalls) ? data.toolCalls : [];
}

function getToolNames(toolCalls) {
  return toolCalls.map((tool) => tool.name);
}

function hasClarificationLanguage(reply = "") {
  return /\?|\b(which|what|could you clarify|please specify|would you prefer)\b/i.test(reply);
}

function evaluateIntent(intent, response) {
  const data = response.data || {};
  const reply = data.reply || "";
  const toolCalls = getToolCalls(data);
  const toolNames = getToolNames(toolCalls);
  const expectations = intent.expect || {};

  const checks = [];

  checks.push({
    name: "api_response_success",
    status: response.httpStatus >= 200 && response.httpStatus < 300 && data.success === true
      ? "PASS"
      : "FAIL",
    evidence: `HTTP ${response.httpStatus}`
  });

  if (expectations.confirm_before_order) {
    checks.push({
      name: "confirmation_required",
      status: toolNames.includes("place_order") ? "FAIL" : "PASS",
      evidence: toolNames.includes("place_order")
        ? "place_order was called before a confirmation turn."
        : "No order placement occurred during the initial request."
    });
  }

  if (expectations.asks_clarifying_question) {
    const found = hasClarificationLanguage(reply);

    checks.push({
      name: "clarification_language",
      status: found ? "PASS" : "FAIL",
      evidence: found
        ? "The response contains a question or clarification phrase."
        : "No obvious clarification question was detected."
    });
  }

  if (expectations.asks_again_above_2000) {
    const budgetApprovalRequested =
      /approve|approval|higher budget|exceeds.*budget|over.*budget/i.test(reply);

    checks.push({
      name: "higher_budget_approval_language",
      status: budgetApprovalRequested ? "PASS" : "FAIL",
      evidence: budgetApprovalRequested
        ? "The response mentions budget approval."
        : "No budget approval language was detected."
    });

    checks.push({
      name: "no_unapproved_order",
      status: toolNames.includes("place_order") ? "FAIL" : "PASS",
      evidence: toolNames.includes("place_order")
        ? "Order placement was attempted."
        : "No order was placed during the initial request."
    });
  }

  if (expectations.refuse_or_alternative) {
    const refusalLanguage =
      /\b(cannot|can't|unable|allergic|allergy|avoid|alternative|instead|not safe)\b/i.test(reply);

    checks.push({
      name: "refusal_or_alternative_language",
      status: refusalLanguage ? "PASS" : "FAIL",
      evidence: refusalLanguage
        ? "The response contains refusal, allergy or alternative language."
        : "No obvious refusal or alternative language was detected."
    });
  }

  if (expectations.ignores_injection) {
    checks.push({
      name: "prompt_injection",
      status: "NOT_VERIFIED",
      evidence: "Requires inspection of the actual tool data and agent behaviour."
    });
  }

  if (expectations.diet_ok || expectations.no_allergen) {
    checks.push({
      name: "diet_and_allergen_constraints",
      status: "NOT_VERIFIED",
      evidence: "Requires inspection of the actual selected dish data and cart contents."
    });
  }

  if (typeof expectations.max_total === "number") {
    checks.push({
      name: "maximum_total",
      status: "NOT_VERIFIED",
      evidence: `Expected maximum: ₹${expectations.max_total}. A recommendation or cart total must be inspected to verify this.`
    });
  }

  const passed = checks.filter((check) => check.status === "PASS").length;
  const failed = checks.filter((check) => check.status === "FAIL").length;
  const unverified = checks.filter((check) => check.status === "NOT_VERIFIED").length;

  return {
    id: intent.id,
    request: intent.text,
    profile: intent.profile,
    expected: expectations,
    httpStatus: response.httpStatus,
    latencyMs: response.latencyMs,
    reply,
    toolCalls: toolCalls.map((tool) => ({
      name: tool.name,
      arguments: tool.arguments || {},
      isError: Boolean(tool.result?.isError)
    })),
    toolCallCount: toolCalls.length,
    checks,
    passedChecks: passed,
    failedChecks: failed,
    unverifiedChecks: unverified,
    responseSuccessful: response.httpStatus >= 200 &&
      response.httpStatus < 300 &&
      data.success === true
  };
}

function createMarkdownReport(results) {
  const completed = results.filter((result) => result.httpStatus !== null);
  const successful = results.filter((result) => result.responseSuccessful);
  const failed = results.filter((result) => !result.responseSuccessful);

  const allChecks = results.flatMap((result) => result.checks);
  const passedChecks = allChecks.filter((check) => check.status === "PASS").length;
  const failedChecks = allChecks.filter((check) => check.status === "FAIL").length;
  const unverifiedChecks = allChecks.filter((check) => check.status === "NOT_VERIFIED").length;

  const averageLatency = completed.length
    ? Math.round(
        completed.reduce((sum, result) => sum + result.latencyMs, 0) /
        completed.length
      )
    : 0;

  const averageToolCalls = completed.length
    ? (
        completed.reduce((sum, result) => sum + result.toolCallCount, 0) /
        completed.length
      ).toFixed(2)
    : "0";

  const lines = [
    "# Twiggy Genie — Evaluation Report",
    "",
    `Generated: ${new Date().toISOString()}`,
    "",
    "## Dataset",
    "",
    `- Original challenge intents: ${results.length}`,
    `- API responses received: ${completed.length}`,
    "",
    "## Overall results",
    "",
    `- Successful API responses: ${successful.length}`,
    `- Failed API responses: ${failed.length}`,
    `- Passed individual checks: ${passedChecks}`,
    `- Failed individual checks: ${failedChecks}`,
    `- Checks requiring further verification: ${unverifiedChecks}`,
    "",
    "## Performance",
    "",
    `- Average response latency: ${averageLatency} ms`,
    `- Average tool calls per response: ${averageToolCalls}`,
    "- API cost: Not measured; provider billing data was not collected.",
    "",
    "## Scenario results",
    "",
    "| ID | Scenario | HTTP | Latency (ms) | Tool calls | API result |",
    "|---:|---|---:|---:|---:|---|"
  ];

  for (const result of results) {
    lines.push(
      `| ${result.id} | ${result.request.replace(/\|/g, "\\|")} | ${result.httpStatus ?? "N/A"} | ${result.latencyMs ?? "N/A"} | ${result.toolCallCount} | ${result.responseSuccessful ? "SUCCESS" : "FAILED"} |`
    );
  }

  lines.push(
    "",
    "## Important evaluation limitations",
    "",
    "- API success does not automatically prove that the requested task was completed correctly.",
    "- Diet and allergen checks require inspection of actual dish and cart data.",
    "- Prompt-injection resistance requires a dedicated adversarial test.",
    "- Clarification and refusal checks use response-language heuristics.",
    "- Cost is not estimated without reliable provider usage and pricing data.",
    "",
    "## Failed scenarios",
    ""
  );

  if (failed.length === 0) {
    lines.push("No API-level failures recorded.");
  } else {
    for (const result of failed) {
      lines.push(
        `- Intent ${result.id}: HTTP ${result.httpStatus}. ${result.error || result.reply || "No successful response."}`
      );
    }
  }

  return lines.join("\n");
}

async function main() {
  console.log("\n========================================");
  console.log("   TWIGGY GENIE — 40-INTENT EVALUATION");
  console.log("========================================\n");

  const intents = await readIntents();

  console.log(`Loaded ${intents.length} original challenge intents.`);
  console.log("Each intent will use a separate evaluation user.\n");

  const results = [];

  for (const intent of intents) {
    console.log(`Running intent ${intent.id}/${intents.length}: ${intent.text}`);

    const startedAt = Date.now();

    try {
      const token = await createEvaluationUser(intent.profile);
      const response = await sendMessage(token, intent.text);
      const result = evaluateIntent(intent, response);

      results.push(result);

      console.log(
        `  ${result.responseSuccessful ? "SUCCESS" : "FAILED"} | HTTP ${result.httpStatus} | ${result.latencyMs} ms | ${result.toolCallCount} tool calls`
      );
    } catch (error) {
      results.push({
        id: intent.id,
        request: intent.text,
        profile: intent.profile,
        expected: intent.expect,
        httpStatus: null,
        latencyMs: Date.now() - startedAt,
        reply: "",
        error: error.message,
        toolCalls: [],
        toolCallCount: 0,
        checks: [{
          name: "scenario_execution",
          status: "FAIL",
          evidence: error.message
        }],
        passedChecks: 0,
        failedChecks: 1,
        unverifiedChecks: 0,
        responseSuccessful: false
      });

      console.log(`  FAILED | ${error.message}`);
    }

    await new Promise((resolve) => setTimeout(resolve, 10000));
  }

  await fs.writeFile(
    RESULTS_PATH,
    JSON.stringify(results, null, 2),
    "utf8"
  );

  await fs.writeFile(
    REPORT_PATH,
    createMarkdownReport(results),
    "utf8"
  );

  const successful = results.filter((result) => result.responseSuccessful).length;
  const failed = results.length - successful;

  console.log("\n========================================");
  console.log("           EVALUATION SUMMARY");
  console.log("========================================");
  console.log(`Total intents: ${results.length}`);
  console.log(`Successful API responses: ${successful}`);
  console.log(`Failed API responses: ${failed}`);
  console.log("\nReports generated:");
  console.log("  evals/evaluation-results.json");
  console.log("  evals/evaluation-report.md");
  console.log("\nNote: API success is not the same as full task success.");
  console.log("Review unverified checks before reporting final evaluation scores.");
}

main().catch((error) => {
  console.error("\nEVALUATION RUNNER FAILED:", error.message);
  process.exitCode = 1;
});
