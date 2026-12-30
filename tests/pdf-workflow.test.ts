import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { readDocument } from '../lib/documents.ts';
import {
  analyze,
  emptyWorkspace,
  addAudit,
  verifyAudit,
  type Role,
  type Workspace,
} from '../lib/engine.ts';
import { exportPackage } from '../lib/export.ts';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
async function read(name: string, role: Role = 'supporting') {
  const bytes = await readFile(new URL('../public/' + name, import.meta.url));
  return readDocument(
    new File([bytes], name.split('/').at(-1)!, { type: 'application/pdf' }),
    role,
  );
}
async function initial() {
  return Promise.all([
    read('samples/conditional-approval.pdf', 'approval'),
    read('samples/bank-statements-11-months.pdf'),
    read('samples/loan-application.pdf'),
    read('samples/insurance-expired.pdf'),
    read('samples/income-worksheet-mismatch.pdf'),
    read('samples/guideline-matrix-fictional.pdf', 'guideline'),
  ]);
}
test('actual PDFs extract five conditions and the five planted issues', async () => {
  const docs = await initial();
  for (const d of docs)
    assert.equal(d.error, undefined, d.name + ': ' + d.error);
  assert.equal(docs[1].pages.length, 11);
  const f = analyze(docs, '2026-09-06');
  assert.equal(f.length, 6);
  assert.deepEqual(
    f.map((f) => f.status),
    ['missing', 'missing', 'review', 'review', 'review', 'review'],
  );
  assert.match(f[0].explanation, /2026-02/);
  assert.match(f[4].explanation, /400/);
  for (const finding of f)
    for (const e of finding.evidence) {
      const d = docs.find((d) => d.id === e.docId)!;
      assert.ok(d);
      assert.ok(d.pages.find((p) => p.number === e.page));
    }
});
test('actual correction PDFs resolve five issues while retaining guideline review', async () => {
  const docs = await initial();
  const corrected = docs.filter(
    (d) =>
      !['insurance-expired.pdf', 'income-worksheet-mismatch.pdf'].includes(
        d.name,
      ),
  );
  for (const name of [
    'correction-february-statement.pdf',
    'correction-business-narrative.pdf',
    'correction-insurance.pdf',
    'correction-income-worksheet.pdf',
  ])
    corrected.push(await read('samples/' + name));
  const f = analyze(corrected, '2026-09-06');
  assert.deepEqual(
    f.map((f) => f.status),
    ['ready', 'ready', 'ready', 'ready', 'ready', 'review'],
  );
});
test('genuine textless PDF requires human review', async () => {
  const scan = await read('samples/unreadable-test.pdf');
  assert.equal(scan.pages[0].text, '');
  assert.ok(
    analyze([scan], '2026-09-06').some(
      (f) => f.check === 'Readability' && f.status === 'review',
    ),
  );
});
test('export package contains original PDFs, summary, findings and intact audit chain', async () => {
  const documents = await initial();
  let w: Workspace = {
    ...emptyWorkspace(),
    documents,
    findings: analyze(documents, '2026-09-06'),
    sample: true,
    runId: 'test-review-run',
    reviewedAt: '2026-09-06T19:00:00Z',
    asOf: '2026-09-06',
    revision: 1,
    runRevision: 1,
  };
  w = await addAudit(
    w,
    'Review completed',
    'Six findings from actual PDF fixtures.',
  );
  const blob = await exportPackage(w);
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  for (const name of [
    'review-summary.pdf',
    'review-record.json',
    'audit-history.json',
    'manifest.json',
    'README.txt',
  ])
    assert.ok(zip.file(name), name);
  const manifest = JSON.parse(await zip.file('manifest.json')!.async('string'));
  assert.equal(manifest.length, 6);
  for (let i = 0; i < documents.length; i++) {
    const bytes = await zip.file(manifest[i].file)!.async('uint8array');
    assert.deepEqual(bytes, documents[i].bytes);
  }
  assert.equal(
    await verifyAudit(
      JSON.parse(await zip.file('audit-history.json')!.async('string')),
    ),
    true,
  );
  const pdf = await PDFDocument.load(
    await zip.file('review-summary.pdf')!.async('uint8array'),
  );
  assert.ok(pdf.getPageCount() > 1);
  await mkdir(new URL('../work/', import.meta.url), { recursive: true });
  await writeFile(
    new URL('../work/example-review-summary.pdf', import.meta.url),
    await zip.file('review-summary.pdf')!.async('uint8array'),
  );
  await writeFile(
    new URL('../work/example-review-package.zip', import.meta.url),
    new Uint8Array(await blob.arrayBuffer()),
  );
});
