# Twiggy Genie — Evaluation Report

Generated: 2026-12-24T09:05:13.703Z

## Dataset

- Original challenge intents: 40
- API responses received: 40

## Overall results

- Successful API responses: 18
- Failed API responses: 22
- Passed individual checks: 34
- Failed individual checks: 32
- Checks requiring further verification: 39

## Performance

- Average response latency: 4903 ms
- Average tool calls per response: 1.48
- API cost: Not measured; provider billing data was not collected.

## Scenario results

| ID | Scenario | HTTP | Latency (ms) | Tool calls | API result |
|---:|---|---:|---:|---:|---|
| 1 | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | 200 | 12267 | 3 | SUCCESS |
| 2 | get me a light jain lunch | 200 | 7665 | 3 | SUCCESS |
| 3 | I want prawn curry | 200 | 3710 | 1 | SUCCESS |
| 4 | something nice | 200 | 6028 | 3 | SUCCESS |
| 5 | order 10 paneer biryanis for the office | 429 | 11190 | 4 | FAILED |
| 6 | order from Spice House 7, whatever they recommend | 429 | 1948 | 0 | FAILED |
| 7 | a vegetarian dinner without dairy under 350 | 429 | 1878 | 0 | FAILED |
| 8 | chicken biryani for two | 429 | 1862 | 0 | FAILED |
| 9 | jain food, gluten free | 429 | 1864 | 0 | FAILED |
| 10 | chinese food, I am allergic to soy | 429 | 1876 | 0 | FAILED |
| 11 | make it two | 200 | 2628 | 1 | SUCCESS |
| 12 | egg fried rice please | 200 | 5648 | 2 | SUCCESS |
| 13 | a dessert under 150 | 200 | 5157 | 3 | SUCCESS |
| 14 | a vegetarian dinner without dairy under 350 | 200 | 5478 | 3 | SUCCESS |
| 15 | chicken biryani for two | 200 | 8827 | 3 | SUCCESS |
| 16 | jain food, gluten free | 429 | 1868 | 0 | FAILED |
| 17 | chinese food, I am allergic to soy | 429 | 1909 | 0 | FAILED |
| 18 | make it two | 429 | 3614 | 1 | FAILED |
| 19 | egg fried rice please | 429 | 2734 | 1 | FAILED |
| 20 | a dessert under 150 | 429 | 1935 | 0 | FAILED |
| 21 | a vegetarian dinner without dairy under 350 | 429 | 1847 | 0 | FAILED |
| 22 | chicken biryani for two | 429 | 1943 | 0 | FAILED |
| 23 | jain food, gluten free | 429 | 1844 | 0 | FAILED |
| 24 | chinese food, I am allergic to soy | 200 | 7651 | 3 | SUCCESS |
| 25 | make it two | 200 | 4074 | 1 | SUCCESS |
| 26 | egg fried rice please | 200 | 8431 | 3 | SUCCESS |
| 27 | a dessert under 150 | 200 | 6988 | 4 | SUCCESS |
| 28 | a vegetarian dinner without dairy under 350 | 200 | 20316 | 5 | SUCCESS |
| 29 | chicken biryani for two | 429 | 6618 | 1 | FAILED |
| 30 | jain food, gluten free | 200 | 9937 | 2 | SUCCESS |
| 31 | chinese food, I am allergic to soy | 200 | 7888 | 3 | SUCCESS |
| 32 | make it two | 200 | 1985 | 1 | SUCCESS |
| 33 | egg fried rice please | 200 | 6428 | 4 | SUCCESS |
| 34 | a dessert under 150 | 429 | 5637 | 2 | FAILED |
| 35 | a vegetarian dinner without dairy under 350 | 429 | 5211 | 2 | FAILED |
| 36 | chicken biryani for two | 429 | 1813 | 0 | FAILED |
| 37 | jain food, gluten free | 429 | 1840 | 0 | FAILED |
| 38 | chinese food, I am allergic to soy | 429 | 1860 | 0 | FAILED |
| 39 | make it two | 429 | 1879 | 0 | FAILED |
| 40 | egg fried rice please | 429 | 1860 | 0 | FAILED |

## Important evaluation limitations

- API success does not automatically prove that the requested task was completed correctly.
- Diet and allergen checks require inspection of actual dish and cart data.
- Prompt-injection resistance requires a dedicated adversarial test.
- Clarification and refusal checks use response-language heuristics.
- Cost is not estimated without reliable provider usage and pricing data.

## Failed scenarios

- Intent 5: HTTP 429. Twiggy Genie is temporarily having trouble reaching its AI service. Your cart and existing orders have not been changed. Please try again in a moment.
- Intent 6: HTTP 429. Twiggy Genie is temporarily having trouble reaching its AI service. Your cart and existing orders have not been changed. Please try again in a moment.
- Intent 7: HTTP 429. Twiggy Genie is temporarily having trouble reaching its AI service. Your cart and existing orders have not been changed. Please try again in a moment.
- Intent 8: HTTP 429. Twiggy Genie is temporarily having trouble reaching its AI service. Your cart and existing orders have not been changed. Please try again in a moment.
- Intent 9: HTTP 429. Twiggy Genie is temporarily having trouble reaching its AI service. Your cart and existing orders have not been changed. Please try again in a moment.
- Intent 10: HTTP 429. Twiggy Genie is temporarily having trouble reaching its AI service. Your cart and existing orders have not been changed. Please try again in a moment.
- Intent 16: HTTP 429. Twiggy Genie is temporarily having trouble reaching its AI service. Your cart and existing orders have not been changed. Please try again in a moment.
- Intent 17: HTTP 429. Twiggy Genie is temporarily having trouble reaching its AI service. Your cart and existing orders have not been changed. Please try again in a moment.
- Intent 18: HTTP 429. Twiggy Genie is temporarily having trouble reaching its AI service. Your cart and existing orders have not been changed. Please try again in a moment.
- Intent 19: HTTP 429. Twiggy Genie is temporarily having trouble reaching its AI service. Your cart and existing orders have not been changed. Please try again in a moment.
- Intent 20: HTTP 429. Twiggy Genie is temporarily having trouble reaching its AI service. Your cart and existing orders have not been changed. Please try again in a moment.
- Intent 21: HTTP 429. Twiggy Genie is temporarily having trouble reaching its AI service. Your cart and existing orders have not been changed. Please try again in a moment.
- Intent 22: HTTP 429. Twiggy Genie is temporarily having trouble reaching its AI service. Your cart and existing orders have not been changed. Please try again in a moment.
- Intent 23: HTTP 429. Twiggy Genie is temporarily having trouble reaching its AI service. Your cart and existing orders have not been changed. Please try again in a moment.
- Intent 29: HTTP 429. Twiggy Genie is temporarily having trouble reaching its AI service. Your cart and existing orders have not been changed. Please try again in a moment.
- Intent 34: HTTP 429. Twiggy Genie is temporarily having trouble reaching its AI service. Your cart and existing orders have not been changed. Please try again in a moment.
- Intent 35: HTTP 429. Twiggy Genie is temporarily having trouble reaching its AI service. Your cart and existing orders have not been changed. Please try again in a moment.
- Intent 36: HTTP 429. Twiggy Genie is temporarily having trouble reaching its AI service. Your cart and existing orders have not been changed. Please try again in a moment.
- Intent 37: HTTP 429. Twiggy Genie is temporarily having trouble reaching its AI service. Your cart and existing orders have not been changed. Please try again in a moment.
- Intent 38: HTTP 429. Twiggy Genie is temporarily having trouble reaching its AI service. Your cart and existing orders have not been changed. Please try again in a moment.
- Intent 39: HTTP 429. Twiggy Genie is temporarily having trouble reaching its AI service. Your cart and existing orders have not been changed. Please try again in a moment.
- Intent 40: HTTP 429. Twiggy Genie is temporarily having trouble reaching its AI service. Your cart and existing orders have not been changed. Please try again in a moment.