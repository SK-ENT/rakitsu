# Captured contact queue

Captured on Rakitsu `v0.4.0-alpha.1`.

## Reconciled Decisions

| Order ID | Decision    | Reason |
|----------|-------------|--------|
| ORD-801  | CONTACT     | Undelivered (status: "in_transit") and ETA (2026-11-18) is later than promised date (2026-11-16). |
| ORD-802  | NO CONTACT  | Undelivered (status: "in_transit") but ETA (2026-11-16) is not later than promised date (2026-11-17). |
| ORD-803  | NO CONTACT  | Delivered (status: "delivered"), so no need for contact.
