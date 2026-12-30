# FileReady

**Checks a loan file against its approval conditions and links every finding to the exact page.**

A lender asks for 12 months of bank statements. The file has 11. If nobody catches that early, the loan goes back and forth again.

FileReady reads the PDFs, compares them with the conditions on the approval letter, and shows what is missing, expired or inconsistent. A person opens the evidence, makes the decision and records the reason.

![FileReady findings screen: 6 items need attention, with a missing February bank statement at the top](docs/images/findings.png)


https://github.com/user-attachments/assets/1153ea51-5543-4903-b610-1eeb1ff50869


**[Watch the 84-second demo](docs/media/fileready-demo.mp4)** · [Why the AI does not decide](DECISIONS.md) · [Architecture](docs/ARCHITECTURE.md)

> Working prototype. Every borrower, lender and document in this repo is fictional. It is not affiliated with any lender and it does not approve loans.

## The main decision

The easy way to build this is to give all the PDFs to an AI model and ask, "Is this file complete?"

I did not do that. If the model is wrong, nobody can see why, and in lending someone has to explain the answer.

| Who | Job |
|---|---|
| **Rules** | Run the checks. The same file gets the same answer every time. |
| **AI (optional)** | Suggests fields from unfamiliar text. It must quote the exact words and page. One quote that does not match, and the whole answer is rejected. |
| **Person** | Opens the evidence, decides, and writes down the reason. |

The full reasoning, including what this costs, is in [DECISIONS.md](DECISIONS.md).

## What it checks

| Check | Example from the demo file |
|---|---|
| Missing bank statement month | February 2026 is absent, 11 of 12 found |
| Missing document | No business narrative in the file |
| Expired insurance | Policy ends 6 days before the required date |
| Name mismatch | "Alex Morgan" and "Alex J Morgan" |
| Income mismatch | $9,200 on the application, $8,800 on the worksheet |

If a page cannot be read, or a condition is worded in a way the rules do not know, FileReady does not guess. It sends the item to a person.

![Evidence view: the finding on the left and the source PDF page on the right](docs/images/evidence.png)

## Try it

You need Node.js 22.13 or newer. No API key or account is needed.

```sh
git clone https://github.com/LakshyaMalik18/fileready.git
cd fileready
npm ci
npm run dev
```

Open the address it prints, then:

1. Select **Load demonstration**. Six sample PDFs load.
2. Select **Run review**. Five planted issues show up, plus a reminder to confirm the guideline version.
3. Open **Bank-statement month coverage** to see the source pages.
4. Select **Apply all corrections**, then **Re-run review**. The five checks turn green. The guideline still needs a person.
5. Select **Export review package** to get a ZIP with the summary, source PDFs, findings and history.

There is a longer walkthrough in [docs/DEMO.md](docs/DEMO.md).

## Where the data goes

- The standard checks run in the browser. No PDF is uploaded.
- The file is saved in that browser until you select **New file** or clear the site data.
- The optional AI step sends the text of one selected document to OpenAI, and only after you confirm.

To turn the AI step on for local use, copy `.env.example` to `.dev.vars` and add your key. `.dev.vars` is ignored by Git. The app has no login of its own, so do not put a version with a live key on a public address.

## Limits

- Tested on the fictional files in this repo, not on real loan files. I make no claim about accuracy or time saved.
- The AI step is tested with simulated replies. It has not been run against a live model yet.
- Scanned PDFs are not supported (no OCR). They go to a person.
- The checks look for specific labels and condition wording. Other layouts go to manual review.
- Reviewer names are typed in, not verified. The history can show accidental changes, but it is not tamper-proof.
- It does not test legal compliance (TRID, fair lending, HMDA, AML, ATR/QM).

## Built with

React, TypeScript, Vinext on Cloudflare Workers, PDF.js, pdf-lib, JSZip and IndexedDB. OpenAI Responses API for the optional AI step.

```sh
npm test            # 23 tests: rules, real PDF reading, export, AI citation checks
npm run typecheck
npm run lint
npm run build
```

| Path | What is there |
|---|---|
| `lib/engine.ts` | The five checks and the review history |
| `lib/ai.ts` | AI request and quote validation |
| `lib/documents.ts` | PDF reading and page rendering |
| `lib/export.ts` | Review package |
| `app/page.tsx` | The interface |
| `public/samples/` | Fictional PDFs, rebuilt with `scripts/make_samples.py` |

## Author

Lakshya Malik · [lakshyamalik.com](https://lakshyamalik.com) · [LinkedIn](https://www.linkedin.com/in/lakshya-malik-37426627a)

Source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). You can read it, learn from it and run it for noncommercial use.
