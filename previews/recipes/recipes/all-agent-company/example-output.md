# Captured order decision

Captured on Rakitsu `v0.4.0-alpha.1`.

```json
{
  "id": "WHOLESALE-120",
  "decision": "HOLD",
  "shortage": 40,
  "discount_percent": 10,
  "quotes": [
    {
      "name": "Fast Supply",
      "on_time": true,
      "shipping_cents": 6000,
      "quote_cents": 27600
    },
    {
      "name": "Budget Supply",
      "on_time": false,
      "shipping_cents": 2000,
      "quote_cents": 23600
    }
  ],
  "blockers": [
    "No supply option meets both the requested date and budget.",
    "Requested discount exceeds policy.",
    "Approval is missing for a quote at or above the threshold."
  ],
  "selected_quote": null
}
```

## Customer reply draft

We’re currently on hold for your order. Could you clarify if flexibility in timing or budget is possible? Additionally, please verify if the discount terms and quote approvals align with our policies. We’ll proceed once these details are confirmed.
