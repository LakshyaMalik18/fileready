# Decisions

The product decisions behind FileReady, in plain language: what I chose, why, and what it costs.

## 1. Rules decide. AI only suggests.

**The question:** Should an AI model tell the reviewer whether a loan file is complete?

**Decision:** No. Fixed rules run the checks. AI is optional, and it can only suggest fields for a person to verify.

**Why:** A reviewer has to explain the result to someone else. "The model said so" is not an explanation. A rule can say: February 2026 is missing, 11 of 12 months were found, here are the pages.

**What it costs:** Rules only understand wording and labels they were built for. Everything else goes to a person, so the tool automates less than an AI-only version would claim to.

**Where to look:** `lib/engine.ts` never calls an AI provider.

## 2. No matching quote, no suggestion.

**The question:** How do you stop an AI from inventing a value?

**Decision:** Every AI suggestion must include the page number and the exact words. The server checks that those words are on that page. If one quote fails, the whole answer is rejected.

**Why:** If a model made up one quote, I do not want a reviewer trusting the rest of that answer.

**What it costs:** Some good suggestions get thrown out with the bad one. A matching quote also only proves the words are there, not that the AI understood them. That is why a person still checks.

**Where to look:** `validateAIResult` in `lib/ai.ts`.

## 3. "Not sure" is a valid answer.

**The question:** What should happen when a page cannot be read?

**Decision:** The item goes to human review. It never shows as passed, and it never shows as missing.

**Why:** A false green check is the most expensive mistake here, because nobody looks again. A false "missing" sends the borrower after a document they already gave.

**What it costs:** One unreadable page can move several checks to manual review.

**Where to look:** The unreadable-page rule at the end of the condition loop in `lib/engine.ts`.

## 4. Green means "ready for a reviewer", not "approved".

**The question:** What should a passing check say?

**Decision:** It says "Ready for reviewer". The person's decision is stored separately, with their reason, and the tool's original finding stays visible.

**Why:** The tool compares dates, names and numbers. It does not judge the loan. The wording should not promise more than the check did.

**What it costs:** A file is never finished without a person, even when every check passes.

## 5. The file stays in the browser.

**The question:** Where should loan documents be processed?

**Decision:** On the reviewer's own device. Nothing is uploaded for the standard checks.

**Why:** Loan files hold very sensitive information. The easiest data to protect is data you never collect.

**What it costs:** No shared workspace and no central record. A real company would need logins, access control and managed storage before using it.

## What I would do next

1. Sit with reviewers and find out which gaps cost them the most time.
2. Test on approved, redacted files and measure missed issues, false alarms and review time.
3. Add OCR for scanned documents.
4. Only then decide where AI should do more.
