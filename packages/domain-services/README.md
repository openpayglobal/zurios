# Zuri domain services

This package implements the first transactional service/API increment for the Zuri OS business ecosystem. It is not a production-complete ERP, POS or business suite.

## Implemented service boundaries

- **Inventory (6D):** tenant-scoped warehouses, append-only stock ledger, balance projections, receipts, issues, adjustments, transfers and reservations.
- **ERP (6B):** accounts, fiscal periods, purchase orders/receipts, invoices, payment allocations and balanced journal posting.
- **POS (6C):** terminals, cashier shifts, tender-reconciled sales, reservation consumption, partial refunds and sequenced offline command acceptance.
- **CRM:** accounts, contacts, leads, opportunities, activities and stage changes.
- **HR and Payroll:** employee, leave-request and payroll-run workflows.
- **Payments and Commerce:** provider-neutral intents, event deduplication, refund requests, products and orders.
- **Assets and Projects:** asset maintenance, tasks and time entries with approval decisions.
- **Workflow automation:** workflow definitions, runs and assigned task decisions.
- **Supply Chain:** shipment records and provider-neutral carrier tracking event ingestion.

Commands use tenant-scoped idempotency and execute domain writes, audit events and outbox events in MongoDB transactions. Shared contracts are validated by Zod. The API route layer applies authenticated membership context and default-deny RBAC/ABAC organization/location scope. Business route definitions are mirrored in OpenAPI 3.1 and checked for route drift.

## Runtime requirements

- Node.js 22 and the repository-pinned pnpm version.
- MongoDB replica set for transactional writes and integration tests.
- The package compiles to `dist/`; runtime imports must not resolve directly to TypeScript source.
- `ensureDomainServiceIndexes` creates tenant-scoped unique indexes before API readiness.
- Set `MONGODB_TEST_URI` to run the disposable replica-set integration suite.

## Not yet production accepted

- Full lot/serial/expiry, stocktake, costing and replenishment.
- ERP AP/AR, tax, credit notes, bank reconciliation, period close and financial reporting.
- POS receipts, payment capture/refund provider integration, device authentication and ordered offline replay UX.
- Complete CRM, HR and payroll lifecycle, local employment/tax/legal validation and approval separation.
- Live payment/carrier provider credentials, signature adapters, sandbox acceptance and reconciliation.
- Workflow scheduling, retries, dead-letter controls, monitoring and operator runbooks.
- Independent 6A.6 security, tenant isolation, backup/restore and production acceptance.

Keep modules disabled for real customer operations until their specific authorization, data-integrity, provider and operational gates pass.
