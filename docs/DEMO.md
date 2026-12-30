# Five-minute walkthrough

Every document used here is fictional. The PDFs are in `public/samples/`, and all together in `fileready-demo-files.zip`.

## 1. Look at the documents

Select **Load demonstration**. Open `conditional-approval.pdf`. It lists five conditions on page 1.

## 2. Run the checks

Select **Run review**.

| Check | Expected result | Evidence |
|---|---|---|
| Bank-statement month coverage | Missing: February 2026, 11 of 12 found | Approval page 1, 11 statement pages |
| Business narrative | Missing | Approval page 1 |
| Insurance validity | Human review: expires August 31, 2026, before the September 6 condition date | Approval page 1, insurance page 1 |
| Borrower name | Human review: Alex Morgan and Alex J Morgan | Application page 1, worksheet page 1 |
| Monthly qualifying income | Human review: $9,200 and $8,800 for the same period | Application page 1, worksheet page 1 |
| Guideline version | Human review, always | Sample guideline page 2 |

A mismatch is something to look into. It is not proof of fraud.

## 3. Fix one issue

Select **Add February statement**, then **Re-run review**. Only the month check changes. Select **Apply all corrections** and re-run. All five checks become ready for a reviewer. The guideline version still needs a person.

## 4. Record a decision

Open a finding, look at the source page, enter a name and a reason, and save. The tool's original finding stays visible beside the decision. **Audit history** shows every step.

## 5. Hand it over

Select **Export review package**. The ZIP has `review-summary.pdf`, the source PDFs, `manifest.json`, the findings and the history.

## Try to break it

- Upload `unreadable-test.pdf`. It has no readable text, so checks move to human review.
- Remove a statement month, or change a role, and re-run.
