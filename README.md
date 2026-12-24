# Twiggy Genie

AI-powered food ordering through natural language and the Model Context Protocol (MCP).

Twiggy Genie combines a Node.js commerce backend, user authentication, a Gemini-powered conversational agent and an MCP server to help users discover restaurants, inspect menus, manage carts and place orders with explicit confirmation.

## Features

- Authentication and user food preferences.
- Restaurant discovery across six cities.
- Menu browsing with dietary and allergen metadata.
- User-scoped carts and order history.
- Order preview and explicit confirmation.
- Additional approval for orders above ₹2,000.
- Order tracking and cancellation.
- Eight MCP commerce tools.
- Multi-turn conversational ordering and dish clarification.
- Order ownership, confirmation expiry and budget guardrails.

## Technology

Node.js, Express, SQLite, better-sqlite3, Google Gemini, MCP SDK, Zod, HTML, CSS and JavaScript.

## Dataset

- 120 restaurants across Bengaluru, Mumbai, Delhi, Hyderabad, Chennai and Pune.
- 3,000 dishes.
- 40 sample user intents.

## Setup

Requirements: Node.js and npm.

```bash
npm install
