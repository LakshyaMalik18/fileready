# Architecture

## Stack

React 19, TypeScript, Vinext/Vite, accessible Shadcn/Base UI primitives, Cloudflare Workers. PDF.js reads/renders PDFs; pdf-lib writes the review summary; JSZip creates the handoff package. IndexedDB stores the single local workspace.

## Main data flow

```mermaid
flowchart LR
    P[PDF files] --> E[Page text extraction + SHA-256]
    E --> I[Device-local IndexedDB]
    E --> C[Numbered approval conditions]
    C --> R[Five explicit document checks]
    R --> V[Findings + source page references]
    V --> H[Human review with reason]
    H --> A[Local hash-linked history]
    A --> Z[Summary PDF + original files + JSON ZIP]
    E -. Explicit request .-> API[Server OpenAI gateway]
    API --> S[Structured fields + exact source quotes]
    S --> Q[Citation validation]
    Q --> H
```

## Separation of responsibilities

- `documents.ts` handles PDF mechanics and preserves original bytes. Failed/low-text extraction remains visible.
- `engine.ts` contains pure rules; it never calls an AI provider. Unsupported content defaults to review, not a successful finding.
- `ai.ts` and `app/api/ai-extract/route.ts` are an optional advisory extraction path. API secrets remain server-side. Suggestions are not promoted to automated clearance.
- `page.tsx` coordinates the visible workflow. Mutations serialize behind a busy lock. New document versions or review dates make findings stale; exporting and reviewer decisions require a new run.
- `storage.ts` commits each workspace change to IndexedDB before confirming the UI mutation. Save failures are surfaced.
- `export.ts` includes the current source files, source hashes, review findings, decisions and audit events. The summary does not repackage the file as lender-approved.

## Data model

`LoanDocument`: original filename, UUID, role, bytes, SHA-256, extracted pages and optional error.

`Finding`: source condition, rule type, status, explanation and `{docId, page, quote}` evidence references.

`Decision`: finding ID, review-run ID, outcome, reviewer-entered name, reason and timestamp. Earlier-run decisions remain in history but do not apply to a new run.

`AuditEvent`: UUID, timestamp, action, detail, previous hash and hash of the canonical serialized event fields. Review events include full finding snapshots and document hashes.

`AIExtraction`: source document ID/hash, model, timestamp and structured suggestions. Each suggestion must cite an actual source page containing its exact quote and value. These fields still require semantic verification by a person.

## Storage/access scope

One browser/device and one file workspace. No shared accounts, organizational permissions, OCR, background jobs, LOS integration, document authenticity service or immutable audit retention. The app has no authentication layer, so a deployment with a live API key needs its own access control.

## Extension points

Add independently validated rule handlers to `engine.ts`. Preserve citations and route uncertainty to human review. For AI-assisted rule inputs, first introduce an explicit verified-field model with reviewer sign-off; do not feed arbitrary model text into passing conditions. Add centralized storage and authenticated review identities before any multi-user pilot.
