# Lost & Found Detective

Privacy-first Lost & Found recovery platform powered by Google Gemini, Google Maps, and Firebase, built as a single-language TypeScript monorepo (`shared/`, `server/`, `client/`).

## Architecture & 6-Stage Autonomous Workflow

```text
[1. Report & Photo Intake] -> [2. Gemini Vision Perception] -> [3. Scope-Isolated Matching]
          -> [4. Detective Agent Challenge] -> [5. Isolated Verdict (1 Attempt)] -> [6. 6-Digit OTP Recovery]
```

1. **Report & Photo Intake**: Owners (`lost`) and finders (`found`) submit descriptions, optional photos, scope (`COLLEGE` or `PUBLIC`), and pin-drop coordinates.
2. **Perception (Single Gemini Call + Single Embedding)**: `analyzeItem` extracts `{ title, category, publicSummary, publicTags, privateTraits }` in one structured-JSON call, and `generateEmbedding` computes the vector once at creation time.
3. **Scope-Isolated Matching (`0–100`)**: Filters opposite-type `OPEN` reports within the same scope (`COLLEGE` vs `PUBLIC`), scoring cosine similarity (`55%`), Haversine geo proximity (`30%`), and asymmetric time plausibility (`15%`, 12h found-before-lost grace window) with dynamic re-weighting when location or embedding is absent.
4. **Detective Agent Challenge**: Generates 2–3 non-leading verification questions from `privateTraits` without revealing secret trait values.
5. **Isolated Verdict (Strict 1-Attempt Cap)**: Evaluates claimant answers inside prompt-injection delimiters, returning `VERIFIED | NEEDS_MORE_INFO | ESCALATE | REJECTED` and permanently locking the match after 1 attempt.
6. **6-Digit OTP Handover Recovery**: On `VERIFIED`, generates a 6-digit OTP visible only to the verified claimant and notifies both parties; the finder confirms physical handover via `/api/v1/recoveries/:id/confirm` to mark the recovery `COMPLETED` and reports `RESOLVED`.

## Google Services Integration Paths

- **`@google/genai` (Gemini Flash Vision & Embeddings)**:
  - `server/src/services/geminiService.ts` (`analyzeItem`, `generateEmbedding`, `generateRawQuestions`, `evaluateRawAnswers`)
- **Google Maps JavaScript API (`@vis.gl/react-google-maps`)**:
  - `client/src/components/MapPicker.tsx` (pin-drop location picker and ~450m approximate zone display, with offline grid fallback when `VITE_GOOGLE_MAPS_API_KEY` is unset)
- **Firebase Auth & Firestore Repository**:
  - `client/src/services/firebase.ts` (Google Sign-In with offline Demo Judge account switcher fallback)
  - `server/src/repositories/firestoreRepository.ts` (Firestore persistence adapter implementing `IRepository`, alongside local SQLite in `server/src/repositories/sqliteRepository.ts`)
  - `server/src/services/storageService.ts` (Firebase Storage bucket upload/download with local signed preview fallback)

## Security & Accessibility Highlights

- **Security**:
  - Zod schema validation on environment variables (`server/src/config/env.ts`) and all request payloads/queries (`server/src/validation/schemas.ts`).
  - Strict stripping of `privateTraits`, embeddings, and raw found-item images in public API DTOs (`server/src/security/sanitizer.ts`), plus ~450m coordinate rounding and HMAC-signed expiring image tokens.
  - Cryptographic nonce XML delimiters (`wrapUntrustedInput`) guarding Gemini prompts against prompt injection.
  - Strict 1-attempt verification cap per match (`409 Conflict` on subsequent attempts) and 6-digit handover OTP confirmation.
- **Accessibility**:
  - High-contrast WCAG AA solid-color palette (`#0F172A` / `#FFFFFF`, zero gradients, zero `backdrop-blur`).
  - Semantic landmarks (`<header>`, `<nav>`, `<main>`, `<section>`, `<article>`, `<form>`, `<footer>`), skip-to-content link, and explicit `<label htmlFor>` bindings.
  - `aria-live="polite"` status banner and `role="log" aria-live="polite"` Detective Agent conversation log in `client/src/components/VerificationView.tsx`.
  - Keyboard-visible focus rings (`*:focus-visible` in `client/src/index.css`) and descriptive `alt` text.

## Setup & Commands

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure environment (optional for offline demo mode)**:
   Copy `.env.example` to `.env` and set `GEMINI_API_KEY`, `VITE_GOOGLE_MAPS_API_KEY`, and Firebase credentials as needed. With no keys set, the server runs locally on SQLite (`better-sqlite3`), seeds 4 demo reports (`2 COLLEGE`, `2 PUBLIC`), and enables the Demo Judge switcher.
3. **Run development servers** (Express API on `:3001`, Vite client on `:5173`):
   ```bash
   npm run dev
   ```
4. **Typecheck, test, and production build**:
   ```bash
   npm run typecheck
   npm test
   npm run build
   ```
