
import "dotenv/config";

import express from "express";
import cors from "cors";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { z } from "zod";

import {
  StreamableHTTPServerTransport
} from "@modelcontextprotocol/sdk/server/streamableHttp.js";

import authRoutes from "./routes/auth.routes.js";
import commerceRoutes from "./routes/commerce.routes.js";
import cartRoutes from "./routes/cart.routes.js";
import orderRoutes from "./routes/order.routes.js";

import {
  registerUser,
  loginUser,
  verifyAccessToken
} from "./services/auth.service.js";

import {
  advanceOrderStatuses
} from "./services/order.service.js";

import {
  createTwiggyMcpServer
} from "./mcp/twiggy-mcp.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");

const app = express();

app.use(cors());
app.use(express.json());

// Serve the Genie web application.
app.use(express.static(path.join(projectRoot, "public")));

app.get("/health", (req, res) => {
  res.json({
    success: true,
    message: "Twiggy Genie API is running.",
    mcpEndpoint: "/mcp"
  });
});

app.use("/api/auth", authRoutes);
app.use("/api", commerceRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/orders", orderRoutes);

const evalTokenSchema = z.object({
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]),
  allergens: z.array(z.string()).default([]),
  city: z.string().min(1),
  budget: z.number().positive()
});

app.post("/api/eval/token", async (req, res) => {
  try {
    const profile = evalTokenSchema.parse(req.body);

    const uniqueEmail = `eval-${randomUUID()}@twiggy.local`;
    const temporaryPassword = randomUUID();

    await registerUser({
      name: "Evaluation User",
      email: uniqueEmail,
      password: temporaryPassword,
      diet: profile.diet,
      allergens: profile.allergens,
      city: profile.city,
      budget: profile.budget
    });

    const loginResult = await loginUser({
      email: uniqueEmail,
      password: temporaryPassword
    });

    res.status(201).json({
      token: loginResult.token
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        success: false,
        error: "Invalid evaluation profile.",
        details: error.issues
      });
    }

    console.error("Evaluation token error:", error);

    res.status(500).json({
      success: false,
      error: "Could not create evaluation token."
    });
  }
});

// Authenticated, stateless MCP Streamable HTTP endpoint.
app.all("/mcp", async (req, res) => {
  const authorization = req.headers.authorization;

  if (
    !authorization ||
    !authorization.startsWith("Bearer ")
  ) {
    return res.status(401).json({
      success: false,
      error: "MCP authentication required. Provide a Bearer token."
    });
  }

  const token = authorization.slice(7).trim();

  if (!token) {
    return res.status(401).json({
      success: false,
      error: "Authentication token is missing."
    });
  }

  let user;

  try {
    user = verifyAccessToken(token);
  } catch {
    return res.status(401).json({
      success: false,
      error: "Invalid or expired authentication token."
    });
  }

  let mcpServer;
  let transport;

  try {
    mcpServer = createTwiggyMcpServer(user);

    transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined
    });

    transport.onerror = (error) => {
      console.error("MCP transport error:", error);
    };

    await mcpServer.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error("MCP request error:", error);

    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        error: "MCP request failed."
      });
    }
  } finally {
    if (transport) {
      try {
        await transport.close();
      } catch (error) {
        console.error("MCP transport close error:", error);
      }
    }

    if (mcpServer) {
      try {
        await mcpServer.close();
      } catch (error) {
        console.error("MCP server close error:", error);
      }
    }
  }
});

// Keep the API's JSON 404 response, while allowing the frontend
// to be served from the public directory.
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: "Endpoint not found."
  });
});

app.use((error, req, res, next) => {
  console.error("Server error:", error);

  res.status(500).json({
    success: false,
    error: "Internal server error."
  });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Twiggy Genie API running on port ${PORT}`);
  console.log("Genie web application available at /");
  console.log("MCP endpoint available at /mcp");

  setInterval(() => {
    try {
      const advanced = advanceOrderStatuses();

      if (advanced > 0) {
        console.log(
          `Order simulator advanced ${advanced} order(s).`
        );
      }
    } catch (error) {
      console.error("Order simulator error:", error);
    }
  }, 5000);
});
