
import { Router } from "express";
import { z } from "zod";

import {
  registerUser,
  loginUser,
  getUserProfile,
  updateUserProfile
} from "../services/auth.service.js";

import { requireAuth } from "../middleware/auth.middleware.js";
import { chatWithGenie } from "../agent/gemini-agent.service.js";

const router = Router();

const chatSchema = z.object({
  message: z.string().trim().min(1).max(3000),
  history: z.array(
    z.object({
      role: z.enum(["user", "model"]),
      text: z.string().max(3000)
    })
  ).max(20).default([])
});

function extractUpstreamStatus(error) {
  const directStatus = Number(
    error?.status ??
    error?.statusCode ??
    error?.response?.status ??
    error?.error?.code ??
    0
  );

  if (directStatus) return directStatus;

  const message = error?.message;

  if (typeof message === "string") {
    try {
      const parsed = JSON.parse(message);
      return Number(
        parsed?.error?.code ??
        parsed?.code ??
        parsed?.status ??
        0
      );
    } catch {
      return 0;
    }
  }

  return 0;
}

// Register a new account.
router.post("/register", async (req, res) => {
  try {
    const user = await registerUser(req.body);

    res.status(201).json({
      success: true,
      message: "Account created successfully.",
      user
    });
  } catch (error) {
    const status = error.message.includes("already exists")
      ? 409
      : 400;

    res.status(status).json({
      success: false,
      error: error.message
    });
  }
});

// Log in to an existing account.
router.post("/login", async (req, res) => {
  try {
    const result = await loginUser(req.body);

    res.status(200).json({
      success: true,
      message: "Login successful.",
      token: result.token,
      user: result.user
    });
  } catch {
    res.status(401).json({
      success: false,
      error: "Invalid email or password."
    });
  }
});

// Retrieve the authenticated user's profile.
router.get("/profile", requireAuth, (req, res) => {
  try {
    const user = getUserProfile(req.user.id);

    res.json({
      success: true,
      user
    });
  } catch (error) {
    res.status(404).json({
      success: false,
      error: error.message
    });
  }
});

// Update the authenticated user's profile.
router.patch("/profile", requireAuth, (req, res) => {
  try {
    const user = updateUserProfile(req.user.id, req.body);

    res.json({
      success: true,
      message: "Profile updated successfully.",
      user
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// Chat with the authenticated user's Twiggy Genie agent.
router.post("/agent/chat", requireAuth, async (req, res) => {
  try {
    const input = chatSchema.parse(req.body);

    const result = await chatWithGenie(
      req.user,
      req.headers.authorization.slice(7),
      input.message,
      input.history
    );

    const responseStatus = result.success === false
      ? Number(result.httpStatus) || 502
      : 200;

    res.status(responseStatus).json(result);
  } catch (error) {
    const upstreamStatus = extractUpstreamStatus(error);
    const isTemporaryUpstreamFailure = [
      408, 429, 500, 502, 503, 504
    ].includes(upstreamStatus);

    const status = error instanceof z.ZodError
      ? 400
      : isTemporaryUpstreamFailure
        ? upstreamStatus
        : 422;

    res.status(status).json({
      success: false,
      error: isTemporaryUpstreamFailure
        ? "The AI service is temporarily unavailable. Please try again shortly."
        : error.message,
      details: error instanceof z.ZodError
        ? error.issues
        : undefined
    });
  }
});

export default router;
