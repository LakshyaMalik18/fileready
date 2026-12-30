import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  analyze,
  extractConditions,
  emptyWorkspace,
  addAudit,
  verifyAudit,
  monthsBetween,
  isoDate,
  type LoanDocument,
} from '../lib/engine.ts';
function doc(
  name: string,
  text: string,
  role: LoanDocument['role'] = 'supporting',
): LoanDocument {
  return {
    id: name,
    name,
    role,
    hash: name,
    bytes: new Uint8Array(),
    pages: [{ number: 1, text }],
  };
}
const approval = (condition: string) =>
  doc('approval', 'Conditional approval\n1. ' + condition, 'approval');
const find = (docs: LoanDocument[], check: string) =>
  analyze(docs, '2026-09-06').find((f) => f.check === check)!;
const bank = (month: string, account = '4821') =>
  doc(
    'bank-' + month,
    `Bank statement\nAccount holder: Alex Morgan\nAccount ending: ${account}\nStatement start: ${month}-01\nStatement end: ${month}-${month.endsWith('02') ? '28' : '31'}`,
  );
test('extracts all numbered conditions with their actual approval page', () => {
  const d = doc(
    'approval',
    '1. Provide business narrative.\n2. Review title commitment.',
    'approval',
  );
  d.pages.push({ number: 2, text: '3. Confirm vesting with counsel.' });
  const c = extractConditions([d]);
  assert.equal(c.length, 3);
  assert.equal(c[2].evidence.page, 2);
  assert.equal(c[1].text, 'Review title commitment.');
});
test('missing February resolves only after the actual statement is added', () => {
  const a = approval(
    'Provide bank statements from 2026-01 through 2026-03 for account ending 4821.',
  );
  const ds = [a, bank('2026-01'), bank('2026-03')];
  const f = find(ds, 'Missing statement month');
  assert.equal(f.status, 'missing');
  assert.match(f.explanation, /2026-02/);
  assert.equal(f.evidence[0].docId, 'approval');
  assert.equal(
    find([...ds, bank('2026-02')], 'Missing statement month').status,
    'ready',
  );
});
test('a duplicate or different account cannot fill a missing month', () => {
  const a = approval(
    'Provide bank statements from 2026-01 through 2026-03 for account ending 4821.',
  );
  assert.equal(
    find(
      [
        a,
        bank('2026-01'),
        bank('2026-01'),
        bank('2026-03'),
        bank('2026-02', '9999'),
      ],
      'Missing statement month',
    ).status,
    'missing',
  );
});
test('partial month and ambiguous account require review', () => {
  const a = approval(
    'Provide bank statements from 2026-01 through 2026-01 for account ending 4821.',
  );
  const b = bank('2026-01');
  b.pages[0].text = b.pages[0].text.replace('2026-01-01', '2026-01-04');
  assert.equal(find([a, b], 'Missing statement month').status, 'review');
});
test('unreadable documents prevent confident missing or ready results', () => {
  const scan = doc('scan', '');
  const f = find(
    [approval('Provide business narrative.'), scan],
    'Required document',
  );
  assert.equal(f.status, 'review');
  assert.ok(
    analyze([scan], '2026-09-06').some((f) => f.check === 'Readability'),
  );
});
test('unsupported conditions stay in the checklist for manual review', () => {
  const f = find(
    [approval('Obtain an acceptable appraisal.')],
    'Human interpretation',
  );
  assert.equal(f.status, 'review');
  assert.equal(f.evidence[0].page, 1);
});
test('insurance dates check required date and future effective date', () => {
  const a = approval('Provide insurance declaration valid on 2026-09-06.');
  const p = doc(
    'policy',
    'Insurance declaration\nPolicy effective: 2025-09-01\nPolicy expiration: 2026-08-31',
  );
  assert.match(find([a, p], 'Document expired').explanation, /before/);
  p.pages[0].text =
    'Insurance declaration\nPolicy effective: 2026-09-01\nPolicy expiration: 2027-08-31';
  assert.equal(find([a, p], 'Document expired').status, 'ready');
  p.pages[0].text =
    'Insurance declaration\nPolicy effective: 2026-10-01\nPolicy expiration: 2027-08-31';
  assert.equal(find([a, p], 'Document expired').status, 'review');
});
test('income only compares the same measure for the same period', () => {
  const a = approval(
    'Reconcile monthly qualifying income across income worksheet and application.',
  );
  const app = doc(
    'app',
    'Loan application\nIncome period: 2025-09 through 2026-08\nMonthly qualifying income: $9,200.00',
  );
  const worksheet = doc(
    'worksheet',
    'Income worksheet\nIncome period: 2025-09 through 2026-08\nMonthly qualifying income: $8,800.00',
  );
  assert.match(find([a, app, worksheet], 'Income mismatch').explanation, /400/);
  worksheet.pages[0].text = worksheet.pages[0].text.replace('8,800', '9,200');
  assert.equal(find([a, app, worksheet], 'Income mismatch').status, 'ready');
  worksheet.pages[0].text = worksheet.pages[0].text.replace(
    '2025-09',
    '2024-09',
  );
  assert.equal(find([a, app, worksheet], 'Income mismatch').status, 'review');
});
test('gross deposits are not substituted for qualifying income', () => {
  const a = approval(
    'Reconcile monthly qualifying income across income worksheet and application.',
  );
  const p = doc(
    'app',
    'Loan application\nMonthly qualifying income: $9,200.00\nIncome period: 2026',
  );
  const g = doc(
    'worksheet',
    'Income worksheet\nGross deposits: $9,200.00\nIncome period: 2026',
  );
  assert.equal(find([a, p, g], 'Income mismatch').status, 'review');
});
test('name variation triggers review, case and punctuation do not', () => {
  const a = approval(
    'Confirm borrower name matches application across supporting documents.',
  );
  const app = doc('app', 'Loan application\nBorrower name: Alex Morgan');
  const b = doc('bank', 'Bank statement\nAccount holder: ALEX MORGAN');
  assert.equal(find([a, app, b], 'Name mismatch').status, 'ready');
  b.pages[0].text = 'Bank statement\nAccount holder: Alex J Morgan';
  assert.equal(find([a, app, b], 'Name mismatch').status, 'review');
});
test('guideline presence never automatically confirms applicability', () => {
  const g = doc('matrix', 'Dated lender matrix', 'guideline');
  assert.equal(find([g], 'Guideline applicability').status, 'review');
});
test('invalid dates and reversed or overlong month ranges are rejected', () => {
  assert.equal(isoDate('2026-02-30'), undefined);
  assert.equal(isoDate('2024-02-29'), '2024-02-29');
  assert.deepEqual(monthsBetween('2026-03', '2026-01'), []);
  assert.deepEqual(monthsBetween('2020-01', '2026-08'), []);
});
test('audit chain verifies and detects a changed event', async () => {
  let w = await addAudit(emptyWorkspace(), 'Upload', 'one.pdf');
  w = await addAudit(w, 'Review', 'findings');
  assert.equal(await verifyAudit(w.audit), true);
  w.audit[0].detail = 'altered';
  assert.equal(await verifyAudit(w.audit), false);
});
test('passing a known clause does not clear additional unimplemented requirements', () => {
  const a = approval('Provide business narrative signed by a licensed CPA.');
  const b = doc(
    'narrative',
    'Business narrative\nBorrower name: Alex Morgan\nUnsigned illustrative narrative.',
  );
  assert.equal(find([a, b], 'Required document').status, 'review');
});
