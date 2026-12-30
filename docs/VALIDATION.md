# What was tested

Last run: December 29, 2026. All 23 tests, the type check, lint and the production build passed.

## Covered

- **Rules:** missing and duplicate months, wrong account, partial months, unreadable PDFs, unknown and compound conditions, insurance dates, income for the same period, name variations, invalid dates, altered history.
- **Real PDF reading:** the sample PDFs in this repo produce the five planted issues. The correction PDFs resolve them. The guideline check stays open.
- **Export:** the ZIP holds the original files, unchanged, with a readable summary and an intact history.
- **AI contract:** strict schema, `store: false`, input limits, and rejection of invented quotes and values. Provider replies are simulated.
- **Browser run:** load, review, open evidence, correct, re-run, export and view history, in desktop Chrome with no page errors.

## Not covered

- Real loan files or a wide range of PDF layouts.
- A live AI model.
- Scanned documents.
- A security review. `npm audit` reports 3 moderate advisories in an image library that comes with the Vinext framework. FileReady does not use that feature.

Passing tests show how the prototype behaves on these fixtures. They do not show accuracy on real loans.
