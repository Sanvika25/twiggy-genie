# Twiggy Genie — Architecture

## Overview
Twiggy Genie uses a shared commerce backend for its web API and MCP interface. A Gemini-powered agent interprets natural-language requests and invokes typed commerce tools.

## Architecture diagram

```mermaid
flowchart TD
 U[User] --> UI[Web interface]
 U --> MCPC[MCP client]
 UI --> API[Express API]
 MCPC --> MCP[MCP endpoint]
 API --> AUTH[Authentication]
 API --> AGENT[Gemini agent]
 AGENT --> TOOLS[MCP tools]
 MCP --> TOOLS
 TOOLS --> SERVICES[Commerce services]
 SERVICES --> DB[(SQLite)]
 AUTH --> DB
 AGENT --> GEMINI[Gemini API]
