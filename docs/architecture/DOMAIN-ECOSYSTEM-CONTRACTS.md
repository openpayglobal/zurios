# ERP, POS and ecosystem domain boundaries

The `@zuri/domain-contracts` package is the shared Zod contract boundary for the business ecosystem. The `@zuri/domain-services` package provides transactional MongoDB service implementations. Both packages compile to `dist/` and expose JavaScript and declaration entry points; API runtime code must never import TypeScript source files directly.

## Shared command and event invariants

- Every command is tenant-scoped and carries an idempotency key, correlation ID and UTC issue timestamp.
- Every event carries tenant ID, event ID, event type, schema version, occurrence time, correlation ID and idempotency identity.
- Money is represented as integer minor units with an uppercase three-letter currency code; no binary floating-point money.
- Quantity is represented as integer thousandths to avoid binary floating-point quantity drift.
- Domain services use shared idempotency, audit and transactional outbox capabilities.
- Cross-domain communication uses versioned commands/events; a domain does not write another domain's collections.
- Every business collection has tenant-scoped unique indexes created before API readiness.
- API route authorization derives organization and location scope from the authenticated membership and applies default-deny RBAC/ABAC checks. A client-supplied tenant, organization or location is never an authorization source.

## Implemented service increments

The current service branch contains the first transactional service increment across these bounded contexts:

- **6D Inventory:** warehouses, append-only stock movements, balance projections, reservations, transfer, consume and release.
- **6B ERP:** chart of accounts, fiscal periods, purchase orders and receipts, invoices, payment allocations and balanced journal posting.
- **6C POS:** terminal registration, cashier shifts, tender-reconciled sales, inventory reservation consumption, partial refunds and sequenced offline command acceptance.
- **CRM:** accounts, contacts, leads, opportunities, activities and opportunity stage changes.
- **HR and Payroll:** employee records, leave requests/decisions and payroll run approvals.
- **Payments:** provider-neutral payment intents, provider event deduplication and refund requests; no live provider credentials or capture network is configured.
- **Commerce:** product and order service boundaries.
- **Assets:** asset records and maintenance work orders/completion.
- **Projects:** project tasks and time entries with approval decisions.
- **Workflow automation:** definitions, runs and assigned task approvals/rejections.
- **Supply chain:** shipments and provider-neutral carrier tracking event ingestion.

Domain mutations use MongoDB transactions, idempotency, audit events and transactional outbox records. Inventory, ERP and POS cross-domain operations are covered by replica-set integration tests. Other service modules have focused replica-set integration suites.

The API registers tenant-scoped domain routes under `/v1`. The OpenAPI 3.1 document includes the authenticated identity, platform administration and business-domain route surfaces. The route-drift check verifies 110 documented paths and 72 idempotent business/platform mutations at the current integration checkpoint.

## Runtime and data integrity

- `@zuri/domain-contracts` and `@zuri/domain-services` publish compiled JavaScript and declaration files; the API build explicitly builds dependencies before compiling.
- `ensureDomainServiceIndexes` provisions tenant-scoped unique identifiers for Inventory, ERP, POS, CRM, HR, Payroll, Payments, Commerce, Assets, Projects, Workflow and Supply Chain before API readiness.
- The application remains MongoDB-only. Transactional workflows require a replica set.
- Outbox delivery and audit records remain in the shared core-platform boundary.

## Production acceptance still outstanding

This implementation is a service/API foundation, not a production-complete business suite. Do not enable the modules for real customer operations until all relevant gates pass:

1. Complete 6A.6 independent security review, tenant-isolation matrix, backup/restore drill, recovery tests, alerting and operator runbooks.
2. Verify database migration/index rollout against production data and prove rollback/recovery; unique-index creation must fail closed if existing duplicate data is found.
3. Complete route-level authorization and negative tests for every organization/location resource and every business command.
4. Add complete Inventory lot/serial/expiry, costing, replenishment and stocktake workflows.
5. Add ERP AP/AR, tax, credit notes, bank reconciliation, period close, reversal and financial reporting.
6. Add POS receipts, device authentication, offline replay ordering/conflict resolution and end-to-end payment capture/refund provider integration.
7. Complete CRM/HR/payroll workflows, local employment/tax/legal validation and approval separation.
8. Add payment provider selection, signed callback verification, reconciliation and provider sandbox acceptance.
9. Add workflow scheduling, retries, dead-letter handling, operator controls and observability.
10. Complete carrier-specific adapters only after a provider is selected; verify signatures and destination/account mapping using approved secrets.
11. Complete independent API, frontend and cross-domain end-to-end acceptance in a deployed Preview environment before Production promotion.

## Delivery order

1. Finish 6A.6 security and operations acceptance while domain modules remain feature-gated.
2. Stabilize Inventory ledger and reservation invariants.
3. Complete ERP purchasing, receipts, AP/AR and double-entry posting.
4. Complete POS checkout, tenders, refunds, receipts and offline replay.
5. Add provider integrations, reconciliation, reporting and remaining ecosystem workflows.
6. Promote modules independently only after their own acceptance gates pass.

Schemas and service source do not imply that a module is production-ready or that external provider integrations are live.
