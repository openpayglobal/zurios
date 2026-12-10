# ZURI Digital Ecosystem — Complete Visual Architecture

**Document ID:** ZURI-ARCH-ECOSYSTEM-001  
**Version:** 1.0  
**Baseline date:** 2026-12-10  
**Repository:** https://github.com/openpayglobal/zurios  
**Status:** Consolidated architecture and delivery baseline  
**Authority:** This document consolidates the approved ecosystem scope and the architecture diagrams. It is not a claim that every box is implemented, deployed, externally connected, or production accepted.

> **Status legend:** `[VERIFIED]` = supported by repository/CI or operational evidence recorded in the progress and audit registers; `[IN PROGRESS]` = implementation exists but acceptance is incomplete; `[PLANNED]` = approved target scope not yet implemented; `[BLOCKED]` = requires an external prerequisite, security decision, deployment, credential, or acceptance evidence. A status applies to the stated capability, not automatically to every subfeature.

## 1. Ecosystem at a glance

```mermaid
flowchart TB
  ACTORS["People and organizations<br/>Owners · Platform operators · Tenant admins · Employees · Customers · Partners"]
  subgraph ECOSYSTEM["ZURI DIGITAL ECOSYSTEM"]
    direction TB
    subgraph PRODUCTS["Product experiences"]
      ZURI["Zuri OS<br/>Business Operating System"]
      MEBU["Zuri MeBuMIP<br/>Meta Business Management & Integration Platform"]
      FUTURE["Future governed ZURI products<br/>Added through product approval"]
    end
    subgraph CONTROL["Shared control and operations"]
      MAC["MAC — Master Admin Console<br/>Identity · Tenants · Governance · Config · Secrets · Permissions · Approvals"]
      MAD["MAD — Master Admin Dashboard<br/>Operations · Health · Tenant activity · Usage · Failures · Revenue"]
    end
    subgraph PLATFORM["Shared platform capabilities"]
      ID["Global identity · MFA · Sessions · Memberships"]
      AUTHZ["RBAC · ABAC · Tenant isolation"]
      AUDIT["Audit · Evidence · Retention"]
      EVENTS["Idempotency · Transactional outbox · Durable events"]
      CONFIG["Runtime configuration · Secret lifecycle"]
      API["Versioned APIs · Contracts · Webhooks"]
      OBS["Health · Metrics · Logs · Alerts"]
    end
    subgraph BUSINESS["Zuri OS business domains"]
      INV["Inventory & stock ledger"]
      ERP["ERP · Purchasing · Invoicing · Finance"]
      POS["POS · Checkout · Tenders · Refunds"]
      CRM["CRM · Customer lifecycle"]
      PEOPLE["HR · Payroll · Workforce"]
      SCM["Procurement · Supply chain"]
      ANALYTICS["Analytics · Reporting"]
      WORKFLOW["Workflow automation"]
    end
    subgraph META["MeBuMIP objectives"]
      PAGES["A · Facebook Pages & Instagram"]
      ADS["B · Facebook & Instagram Ads"]
      WA["C · WhatsApp Business Platform"]
      MULTI["D · Multi-business Meta management"]
      INTEG["E · Zuri OS & third-party integrations"]
    end
  end
  subgraph EXTERNAL["External systems and infrastructure"]
    METAAPI["Meta Graph / Marketing APIs"]
    WHATSAPP["WhatsApp Business Platform"]
    PAYMENTS["Payment / banking providers"]
    COMMS["Email · SMS · Messaging providers"]
    HOST["Vercel hosting · GitHub CI"]
    DB["MongoDB Atlas replica set"]
    KMS["KMS / HSM and workload identity"]
    OTHER["Approved third-party APIs"]
  end
  ACTORS --> PRODUCTS
  ZURI --> PLATFORM
  MEBU --> PLATFORM
  MAC --> PLATFORM
  MAD --> PLATFORM
  PLATFORM --> BUSINESS
  PLATFORM --> META
  PAGES --> METAAPI
  ADS --> METAAPI
  WA --> WHATSAPP
  INTEG --> OTHER
  BUSINESS --> PAYMENTS
  BUSINESS --> COMMS
  PLATFORM --> DB
  CONFIG --> KMS
  PRODUCTS --> HOST
  MAD --> OBS
```

## 2. Technical runtime architecture

The target is a modular platform with explicit package and product boundaries. The logical diagram does not mandate that every domain be a separately deployed microservice. The existing implementation may compose multiple domains inside the API application until independent deployment is justified.

```mermaid
flowchart TB
  subgraph CLIENTS["Client / experience layer — untrusted"]
    WEB["Zuri OS Web"]
    MWEB["MeBuMIP Web"]
    ADMIN["MAC administration UI"]
    DASH["MAD operations UI"]
  end
  subgraph EDGE["API edge and request controls"]
    ROUTE["Fastify routes · OpenAPI 3.1"]
    RATE["Rate limits · Request IDs · Timeouts"]
    VALID["Schema validation · CORS · CSRF controls"]
  end
  subgraph SECURITY["Identity and policy enforcement"]
    AUTH["Authentication · MFA · Step-up"]
    SESSION["Session lifecycle · Tenant context"]
    MEMBERS["Active membership resolution"]
    POLICY["Default-deny RBAC + ABAC"]
  end
  subgraph APP["Application and domain layer"]
    USECASE["Use cases · Transaction boundaries"]
    CORE["Core platform"]
    DOMAINS["Inventory · ERP · POS · CRM · HR · Payroll · Payments · Commerce · Assets · Projects · Workflow · Supply Chain"]
    MB["MeBuMIP domain services and provider adapters"]
  end
  subgraph RELIABILITY["Reliability and evidence"]
    IDEM["Transactional idempotency"]
    OUTBOX["Transactional outbox"]
    DELIVERY["Durable event delivery · Retry · Dead-letter handling"]
    AUDIT["Security and business audit"]
  end
  subgraph DATA["Persistence and configuration"]
    MONGO[("MongoDB replica set<br/>tenant-scoped collections and indexes")]
    MACCFG["MAC runtime configuration"]
    VAULT["Encrypted secret vault<br/>envelope encryption"]
    ARCHIVE["Immutable audit archive"]
  end
  subgraph PROVIDERS["External providers"]
    META["Meta APIs"]
    PAYMENT["Payments / banking"]
    EMAIL["Email / SMS"]
    OTHER["Other approved integrations"]
  end
  WEB --> ROUTE
  MWEB --> ROUTE
  ADMIN --> ROUTE
  DASH --> ROUTE
  ROUTE --> RATE --> VALID --> AUTH
  AUTH --> SESSION --> MEMBERS --> POLICY --> USECASE
  USECASE --> CORE
  USECASE --> DOMAINS
  USECASE --> MB
  USECASE --> IDEM
  USECASE --> AUDIT
  IDEM --> MONGO
  USECASE --> OUTBOX --> MONGO
  OUTBOX --> DELIVERY
  AUDIT --> MONGO
  AUDIT --> ARCHIVE
  CORE --> MONGO
  DOMAINS --> MONGO
  MB --> MONGO
  MACCFG --> VAULT
  MB --> MACCFG
  DELIVERY --> META
  DELIVERY --> PAYMENT
  DELIVERY --> EMAIL
  DELIVERY --> OTHER
```

### Request and mutation invariants

1. Treat browser input, tenant IDs, webhook payloads and external provider responses as untrusted.
2. Authenticate the user or workload before resolving access.
3. Derive tenant and membership context from trusted server-side state; never trust a client-selected tenant by itself.
4. Enforce default-deny RBAC and resource-aware ABAC for every protected route and data operation.
5. Validate schemas, request limits, origin/CSRF controls and idempotency requirements.
6. Commit business state and required outbox/audit evidence atomically within the transaction boundary.
7. Deliver external events asynchronously with bounded retries, replay protection and observable failure handling.
8. Return only safe projections; never expose secret values, signing keys or internal stack traces.
9. Keep provider-specific SDKs behind adapters and keep secrets server-side.
10. A passing build or CI run is not equivalent to deployment, production readiness, or acceptance.

## 3. Identity, access and workspace journey

```mermaid
flowchart TD
  START["Open Zuri OS"] --> SIGN["Global email + password sign-in"]
  SIGN --> AUTHN{"Credentials valid?"}
  AUTHN -- No --> DENY["Safe error · abuse controls · audit"]
  AUTHN -- Yes --> MFA{"MFA / step-up required?"}
  MFA -- Yes --> VERIFY["Verify enrolled factor or approved recovery"]
  VERIFY --> MFAOK{"MFA valid?"}
  MFAOK -- No --> DENY
  MFAOK -- Yes --> LOOKUP["Resolve active, authorized memberships"]
  MFA -- No --> LOOKUP
  LOOKUP --> COUNT{"Membership count"}
  COUNT -- "0" --> REQUEST["Request access route"]
  COUNT -- "1" --> BIND["Bind session to user + tenant + membership"]
  COUNT -- "2 or more" --> CHOOSE["Explicit workspace chooser"]
  CHOOSE --> SELECT{"Selected membership still active?"}
  SELECT -- No --> LOOKUP
  SELECT -- Yes --> BIND
  BIND --> ENTER["Enter authorized workspace"]
  ENTER --> SWITCH["Switch workspace"]
  SWITCH --> RECHECK["Revalidate active membership and policy"]
  RECHECK --> BIND
  REQUEST --> REVIEW["Administrator review / invitation / assignment"]
  REVIEW --> GRANT{"Access granted?"}
  GRANT -- No --> END["No membership or workspace access"]
  GRANT -- Yes --> LOOKUP
```

**Required properties:** one global identity may have multiple memberships; no-membership users do not receive tenant access; workspace switching revalidates authorization; sessions are bound to user, tenant and membership; MFA may be required before workspace disclosure; invitations and access requests do not silently grant privileges.

## 4. MAC and MAD control-plane architecture

```mermaid
flowchart LR
  subgraph MAC["MAC — Master Admin Console"]
    GOVERN["Governance · Administrators · Approvals"]
    TENANT["Tenants · Users · Memberships · Roles"]
    SEC["Security · MFA · Keyrings · Policy"]
    INFRA["Infrastructure inventory · Environments"]
    CFG["Runtime configuration · Version history"]
    SECRET["Secret vault · Encrypt · Rotate · Revoke"]
    ORIGIN["Approved origins · Service allowlists"]
    AUD["Privileged audit · Evidence"]
  end
  subgraph MAD["MAD — Master Admin Dashboard"]
    HEALTH["Service and deployment health"]
    ACTIVITY["Tenant activity"]
    METAOPS["Meta connections · Messaging · Ads"]
    USAGE["API usage · Rate limits"]
    FAIL["Failures · Webhooks · Queue health"]
    FIN["Revenue and operational reporting"]
  end
  MAC -->|governed configuration and control| RUNTIME["Zuri OS and MeBuMIP runtime services"]
  RUNTIME -->|telemetry and audited events| MAD
  MAC -->|security and configuration audit| AUD
  RUNTIME -->|health · usage · operational events| MAD
```

### MAC responsibilities
- Central governance and privileged administrator lifecycle.
- Tenant, identity, membership, role and policy administration.
- Infrastructure inventory and environment configuration.
- Approved frontend/API origins and service identity allowlists.
- Runtime configuration versioning and safe delivery.
- Encrypted secret creation, versioning, rotation, revocation and access audit.
- MFA/step-up for sensitive administrative operations.
- Security approvals, evidence and audit review.

### MAD responsibilities
- Runtime and deployment health, readiness and availability.
- Tenant activity and operational usage.
- Meta account/asset connection health and provider operations.
- Messaging, advertising and API consumption metrics.
- Webhook, queue, delivery and integration failures.
- Operational and revenue reporting, with permissions scoped to the underlying module.

MAC is the control plane; MAD is the operational observation plane. Dashboard visibility does not confer administrative authority.

## 5. Zuri OS business domain map

```mermaid
flowchart TB
  subgraph FOUNDATION["Shared business foundation"]
    ORG["Organizations · Locations · Users"]
    CATALOG["Products · Services · Pricing"]
    PARTY["Customers · Suppliers · Contacts"]
    ACCESS["Entitlements · Permissions · Audit"]
  end
  subgraph OPERATIONS["Business operations"]
    INVENTORY["Inventory<br/>Stock ledger · Reservations · Transfers"]
    PROCUREMENT["Procurement<br/>Requisitions · Purchase orders · Receiving"]
    ERP["ERP / Finance<br/>Invoicing · Journals · Double-entry ledger"]
    POS["POS<br/>Checkout · Tenders · Refunds · Receipts"]
    COMMERCE["Commerce<br/>Orders · Fulfilment · Returns"]
  end
  subgraph PEOPLE["People and work"]
    CRM["CRM<br/>Leads · Accounts · Customer lifecycle"]
    HR["HR / Payroll<br/>Employees · Payroll · Compliance"]
    ASSET["Assets / Projects"]
    WORK["Workflow automation"]
  end
  subgraph INSIGHT["Insight"]
    REPORT["Analytics · Reporting"]
    RECON["Reconciliation · Operational controls"]
  end
  FOUNDATION --> OPERATIONS
  FOUNDATION --> PEOPLE
  OPERATIONS --> INSIGHT
  PEOPLE --> INSIGHT
  ERP <--> POS
  INVENTORY <--> POS
  PROCUREMENT --> INVENTORY
  CRM <--> COMMERCE
  WORK --> OPERATIONS
  WORK --> PEOPLE
```

The domain list is the approved target catalogue. The December 10 implementation increment records foundational transactional service boundaries and contracts for Inventory, ERP, POS, CRM, HR, Payroll, Payments, Commerce, Assets, Projects, Workflow and Supply Chain. This does not mean every end-user workflow, legal rule, provider connection, offline replay path or production gate is complete.

### Business correctness requirements
- Inventory changes use an immutable/traceable stock ledger and explicit reservation semantics.
- Financial postings use balanced double-entry journal invariants and safe integer/minor-unit money representation.
- POS tenders, refunds and receipts are idempotent and reconcile with payment and ledger records.
- Procurement and receiving reconcile supplier documents with inventory and finance.
- HR/payroll rules require jurisdiction-specific legal validation before live payroll.
- Offline operations require deterministic replay, conflict policy and duplicate protection before activation.
- Analytics and reports must enforce the permissions of the data/module being reported.

## 6. MeBuMIP product architecture

```mermaid
flowchart TB
  CUSTOMER["MeBuMIP customer / business operator"]
  WEB["MeBuMIP Web"]
  API["MeBuMIP API"]
  ONBOARD["Tenant onboarding · Business profile · Team"]
  CONNECT["Meta authorization and asset connections"]
  VAULT["MAC-managed encrypted token/secret lifecycle"]
  ADAPTER["Versioned Meta provider adapters"]
  PAGES["A · Pages and Instagram management"]
  ADS["B · Advertising"]
  WA["C · WhatsApp Business Platform"]
  MULTI["D · Multi-business management"]
  EXT["E · Zuri OS / third-party integration API"]
  HOOK["Signed webhooks · Replay protection · Idempotent processing"]
  MAC["MAC control plane"]
  MAD["MAD operations"]
  CUSTOMER --> WEB --> API
  API --> ONBOARD
  API --> CONNECT
  CONNECT --> VAULT
  CONNECT --> ADAPTER
  ADAPTER --> PAGES
  ADAPTER --> ADS
  ADAPTER --> WA
  API --> MULTI
  API --> EXT
  ADAPTER --> HOOK
  API --> MAC
  API --> MAD
```

### Approved objectives and phase map

| Objective | Scope | Phase | Baseline status |
|---|---|---:|---|
| A | Facebook Pages and Instagram account management | 2 | Not started |
| B | Facebook and Instagram advertising | 3 | Not started |
| C | WhatsApp Business Platform/API | 4 | Not started |
| D | Multi-business Meta management | 5 | Not started |
| E | Zuri OS and third-party integrations | 6 | Not started |

| Phase | Scope | Baseline status |
|---:|---|---|
| 0 | Governance and Meta prerequisites | In progress; Meta portfolio/app setup deferred |
| 1 | Foundation, security, MAC and MAD | In progress |
| 2 | Facebook/Instagram | Not started |
| 3 | Advertising | Not started |
| 4 | WhatsApp | Not started |
| 5 | Multi-business SaaS | Not started |
| 6 | Zuri OS and third-party integrations | Not started |
| 7 | Production readiness and launch | Not started |

MeBuMIP must remain fail-closed until the business owns/authorizes the required Meta portfolio/app, permissions, provider credentials, review status and webhook configuration. Do not fabricate connected Meta assets or claim live provider access without evidence.

## 7. Infrastructure, deployment and trust boundaries

```mermaid
flowchart TB
  DEV["Developers"]
  REPO["GitHub monorepo<br/>openpayglobal/zurios"]
  PR["Pull requests · Review · Branch checks"]
  CI["GitHub Actions<br/>Install · Audit · Replica-set tests · OpenAPI · Lint · Typecheck · Test · Build"]
  subgraph VERCEL["Vercel projects"]
    ZWEB["zurios<br/>Zuri OS frontend"]
    ZAPI["zurios-api<br/>Zuri OS API"]
    MWEB["zuri-mebumip<br/>MeBuMIP frontend"]
    MAPI["zuri-mebumip-api<br/>MeBuMIP API"]
  end
  ATLAS[("MongoDB Atlas<br/>separate runtime DB users · replica set")]
  KMS["KMS / HSM<br/>workload identity · key policies"]
  MAC["MAC runtime-config / secret delivery"]
  PROVIDERS["Meta · Email · Payments · Other approved providers"]
  MON["Logs · Metrics · Alerts · Audit archive"]
  DEV --> REPO --> PR --> CI
  CI -->|verified source only| VERCEL
  ZWEB --> ZAPI
  MWEB --> MAPI
  ZAPI --> ATLAS
  MAPI --> ATLAS
  ZAPI --> MAC
  MAPI -->|OIDC service identity| MAC
  MAC --> KMS
  ZAPI --> PROVIDERS
  MAPI --> PROVIDERS
  VERCEL --> MON
  ATLAS --> MON
  KMS --> MON
```

### Canonical project topology
- `zurios` — Zuri OS frontend.
- `zurios-api` — Zuri OS API.
- `zuri-mebumip` — MeBuMIP frontend.
- `zuri-mebumip-api` — MeBuMIP API.
- GitHub is the source/CI control plane; Vercel hosts the web/API deployments; MongoDB Atlas is the persistence layer.
- Preview and Production are separate trust environments. Preview SSO and synthetic demo credentials must not be weakened or reused for Production.
- No provider credential or private key belongs in frontend bundles, source control, build logs or ordinary application telemetry.

### MAC-managed runtime configuration flow

```mermaid
sequenceDiagram
  participant Workload as Vercel workload
  participant OIDC as Vercel OIDC
  participant MAC as MAC runtime-config API
  participant KMS as KMS / HSM
  participant DB as MongoDB
  Workload->>OIDC: Obtain short-lived deployment identity
  Workload->>MAC: Request service-scoped configuration
  MAC->>MAC: Verify issuer, audience, project, environment and service allowlist
  MAC->>DB: Read approved config and encrypted secret metadata
  MAC->>KMS: Decrypt only authorized secret versions
  KMS-->>MAC: Plaintext secret in protected server memory
  MAC->>DB: Append access audit evidence
  MAC-->>Workload: No-store, service-scoped response
  Workload->>Workload: Cache only permitted non-secret settings with bounded TTL
```

**Bootstrap security constraint:** the MAC API cannot retrieve its own MongoDB connection URI from a collection in that same database before it connects. The first connection and KMS access require an independent bootstrap root of trust (for example, a narrowly scoped deployment bootstrap secret or an external OIDC-accessible secret store). Storing the bootstrap URI only inside the database it unlocks is a circular dependency.

## 8. Shared security, data and reliability model

```mermaid
flowchart TB
  AUTH["Identity · MFA · Workload OIDC"]
  TENANT["Tenant and membership context"]
  POLICY["Default-deny RBAC + ABAC"]
  DATA["Tenant-scoped data access"]
  TX["MongoDB transaction boundary"]
  IDEM["Idempotency record"]
  MUT["Business mutation"]
  OUTBOX["Outbox event"]
  AUDIT["Audit evidence"]
  WORKER["Durable worker"]
  PROVIDER["Provider / webhook"]
  ARCHIVE["Immutable archive and retention"]
  AUTH --> TENANT --> POLICY --> DATA --> TX
  TX --> IDEM
  TX --> MUT
  TX --> OUTBOX
  TX --> AUDIT
  OUTBOX --> WORKER --> PROVIDER
  AUDIT --> ARCHIVE
```

### Non-negotiable controls
- Tenant isolation must be enforced in routes, service boundaries, query filters, indexes and tests.
- ABAC backfill defaults to dry-run; review its report before any apply operation and before default-deny rollout.
- Idempotency keys and outbox records must be transactionally tied to protected mutations.
- Webhooks require signature validation, timestamp/replay checks, tenant/provider binding and idempotent processing.
- Audit records require attributable actors, canonical payloads, integrity verification, key rotation support and independent retention/archive controls.
- Secret storage requires envelope encryption, authenticated context, versioning, access policy, rotation and revocation.
- Backup/restore and disaster recovery must be demonstrated, not merely documented.
- Security review, threat model, isolation testing and independent acceptance remain release gates.

## 9. Repository/documentation map

The repository is the implementation home; this map is logical and may not enumerate every generated or transient file.

```text
zurios/
├── apps/
│   ├── web/                    # Zuri OS browser application
│   ├── api/                    # Zuri OS Fastify API
│   ├── mebumip-web/            # MeBuMIP browser application (workspace naming may vary)
│   └── mebumip-api/            # MeBuMIP API (workspace naming may vary)
├── packages/
│   ├── core-platform/          # Identity, policy, audit, idempotency, outbox
│   ├── design-system/          # Shared UI components and tokens
│   ├── domain-contracts/       # Shared domain schemas and invariants
│   └── domain-services/        # Transactional domain service boundaries
├── docs/
│   ├── architecture/           # System architecture, ADRs, delivery gates
│   ├── api/                    # OpenAPI and API/event contracts
│   ├── database/               # Data model, indexes, migration guidance
│   ├── integrations/           # Meta and third-party integration contracts
│   ├── operations/             # Deployment, MAC, bootstrap and runbooks
│   ├── product/                # Product requirements
│   ├── products/zuri-mebumip/  # MeBuMIP product-specific source docs
│   ├── project/                # Execution plan and progress registers
│   ├── security/               # Threat model, audit, key management
│   └── ux/                     # Journeys and design specifications
├── .github/workflows/          # CI, security and deployment automation
├── pnpm-workspace.yaml
└── pnpm-lock.yaml
```

This is an architectural orientation, not a promise that each listed directory or app path exists under exactly that name. Use the repository tree and workspace manifests as the source of truth for physical paths.

## 10. Delivery status and outstanding gates — 2026-12-10

### Verified source/engineering increments recorded in the project branches
- PR #18 contains substantial identity/workspace, invitation/onboarding, MAC configuration, Vercel OIDC, key-management, demo-seeding and MeBuMIP foundation work. It remains **draft, open and unmerged** at this baseline.
- PR #26 adds domain-contracts and transactional service boundaries for multiple business domains. It remains **draft, open and unmerged** at this baseline.
- PR #20 records the coordinated MongoDB Node.js driver 7.10.0 security upgrade and regenerated lockfile in the PR #18 dependency chain; use the latest exact-head CI and dependency-audit result as the acceptance evidence.
- PR #21 records dry-run-by-default ABAC backfill and default-deny rollout guidance. Production backfill has not been run.
- PR #22 records the shared design-system foundation and initial Zuri OS integration.
- PR #23 records domain contract foundations for ERP/POS/Inventory, including money/integer invariants and schema tests.
- PR #25 previously repaired the repository lockfile on main; confirm current branch history before assuming a particular commit is deployed.
- The repository's project progress register and project-wide audit are the authoritative rolling records for exact commit SHAs, CI run IDs, deployment results and outstanding remediation.

### External and production gates still recorded as outstanding
1. **Production database:** provision and verify a dedicated backed-up MongoDB replica set; do not use the M0 demo cluster for customer or production workloads.
2. **MAC bootstrap root:** resolve the circular bootstrap dependency with an independent, narrowly scoped root of trust.
3. **Encryption KMS/HSM:** provision the external OIDC trust, exact-subject role, key policy and Production-only configuration; prove encryption, rotation, revocation and audit.
4. **Production runtime:** configure environment-specific production variables and approved origins; prove real Vercel OIDC claims and service-scoped MAC secret delivery.
5. **Signing acceptance:** test deployed Production JWT/audit signing, verification, key rotation and historical verification.
6. **Email and Meta providers:** connect real approved provider accounts; verify OAuth, permissions, templates, webhook signatures and lifecycle.
7. **Public access:** resolve SSO/custom-domain/public access policy explicitly; do not silently weaken Preview or Production protection.
8. **Deployment acceptance:** deploy each latest exact source head and test health/readiness, authentication, workspace switching, customer onboarding and provider paths.
9. **Security acceptance:** complete threat model, tenant-isolation tests, dependency audit, audit archive controls, backup/restore drills and independent security review.
10. **Domain acceptance:** complete operational workflows and legal/provider validation for payments, payroll, offline POS, inventory, finance and other business domains.
11. **Release governance:** merge PRs in dependency order only after exact-head CI, CodeQL/dependency audit, review, deployment and acceptance gates are satisfied.

### Release decision

`SOURCE IMPLEMENTATION ≠ DEPLOYMENT ≠ PRODUCTION ACCEPTANCE`

A feature is production-ready only when its code, security controls, external prerequisites, deployment configuration, live operational tests, recovery evidence and required approvals are all complete. Keep blocked modules disabled for real customer operations until their gates pass.

## 11. Canonical documentation and progress references

- [Documentation index](../README.md)
- [Ecosystem overview](../ZURI-ECOSYSTEM-OVERVIEW.md)
- [Technical architecture](./ZURI-OS-TECHNICAL-ARCHITECTURE-v1.0.md)
- [Master execution plan](../project/ZURI-OS-MASTER-EXECUTION-PLAN.md)
- [Progress register](../project/ZURI-OS-PROGRESS-REGISTER.md)
- [Project-wide audit](../security/PROJECT-WIDE-AUDIT-2026-11.md)
- [Production bootstrap readiness audit](../operations/PRODUCTION-BOOTSTRAP-READINESS-2026-12-10.md)
- [Vercel deployment topology](../operations/VERCEL-DEPLOYMENT-TOPOLOGY.md)
- [MAC runtime configuration operations](../operations/MAC-VERCEL-RUNTIME-CONFIGURATION.md)
- [MeBuMIP roadmap](../products/zuri-mebumip/IMPLEMENTATION-ROADMAP.md)
- [MeBuMIP architecture](../products/zuri-mebumip/ARCHITECTURE.md)
- [MeBuMIP progress register](../products/zuri-mebumip/PROGRESS.md)

---

**Maintenance rule:** Update this architecture and the progress registers together when product scope, system boundaries, project topology, trust model, phase status or acceptance evidence changes. Never mark a capability `[VERIFIED]` based only on a diagram, plan, PR description or unmerged branch.
