# Twiggy Genie — Test Log

## Dataset
- 120 restaurants and 3,000 dishes: PASS.
- Unique restaurant and dish IDs: PASS.
- Restaurant search and menu retrieval: PASS.
- Unknown restaurant handling: PASS.

## Backend and commerce
- Authentication and profile operations: tested.
- User-scoped carts and order history: tested.
- Dietary and allergen restrictions: tested.
- Order preview and explicit confirmation: tested.
- Budget approval above ₹2,000: tested.
- Order ownership and confirmation expiry: tested.
- Order lifecycle and cancellation: tested.

## MCP
All eight tools were individually tested:
search_restaurants, get_menu, add_to_cart, view_cart,
preview_order, place_order, track_order, cancel_order.

MCP handshake and tool listing were tested.

## Agent
- Multi-turn ordering: tested.
- Dish clarification: tested.
- Budget approval: tested.
- Dietary uncertainty handling: tested.
- Prompt-injection scenario: tested.

## 40-intent evaluation
- 40 intents executed.
- 31 HTTP 200 responses.
- 9 HTTP 422 responses.
- Average latency: 14,219 ms.
- Average tool calls: 2.33.
- API cost: not measured.

HTTP status does not establish successful task completion. Failed response bodies were not retained, so their causes remain unclassified. Some task-level dietary, allergen and budget checks remain unverified.
