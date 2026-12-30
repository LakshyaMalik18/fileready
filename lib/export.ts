import JSZip from 'jszip';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { ENGINE_VERSION, type Workspace } from './engine.ts';
export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const ascii = (s: string) =>
  s
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/[^\x20-\x7e\n]/g, ' ');
export async function makeSummary(w: Workspace) {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page = pdf.addPage(),
    y = 745;
  let pageNo = 0;
  function next() {
    if (pageNo) page = pdf.addPage();
    pageNo++;
    y = 745;
    page.drawText('FILEREADY / REVIEW RECORD', {
      x: 42,
      y,
      size: 15,
      font: bold,
      color: rgb(0.08, 0.16, 0.28),
    });
    y -= 28;
    page.drawText('Independent prototype - human review required', {
      x: 42,
      y,
      size: 10,
      font: regular,
    });
    y -= 30;
    page.drawText(String(pageNo), { x: 550, y: 30, size: 9, font: regular });
  }
  next();
  function line(value: string, strong = false) {
    if (strong && y < 130) next();
    const font = strong ? bold : regular;
    const words = ascii(value)
      .split(/\s+/)
      .flatMap((word) => {
        const parts: string[] = [];
        let part = '';
        for (const char of word) {
          if (font.widthOfTextAtSize(part + char, 10) > 510 && part) {
            parts.push(part);
            part = '';
          }
          part += char;
        }
        if (part) parts.push(part);
        return parts;
      });
    let current = '';
    for (const word of words) {
      const candidate = current ? current + ' ' + word : word;
      if (font.widthOfTextAtSize(candidate, 10) > 510 && current) {
        write(current);
        current = word;
      } else current = candidate;
    }
    if (current) write(current);
    y -= 5;
    function write(text: string) {
      if (y < 65) next();
      page.drawText(text, { x: 42, y, size: 10, font });
      y -= 15;
    }
  }
  line(`Review run: ${w.runId}`);
  line(
    `Reviewed at: ${w.reviewedAt} | As of: ${w.asOf} | Engine: ${ENGINE_VERSION}`,
  );
  line(
    w.sample
      ? 'Borrower documents: fictional demonstration files.'
      : 'Borrower documents: user-supplied.',
  );
  line(
    'Five bounded document checks. No legal compliance, fraud, identity or credit decision.',
  );
  for (const f of w.findings) {
    line(`${f.status.toUpperCase()}: ${f.title}`, true);
    line(f.explanation);
    line(`Rule: ${f.rule}`);
    for (const e of f.evidence) {
      const d = w.documents.find((d) => d.id === e.docId);
      line(
        `Evidence: ${d?.name ?? e.docId}, page ${e.page}. ${e.quote.slice(0, 500)}`,
      );
    }
    const decisions = w.decisions.filter(
      (d) => d.findingId === f.id && d.runId === w.runId,
    );
    for (const d of decisions)
      line(`Reviewer: ${d.reviewer} | ${d.outcome} | ${d.at} | ${d.note}`);
    y -= 8;
  }
  line('Source documents', true);
  for (const d of w.documents) line(`${d.name}: SHA-256 ${d.hash}`);
  line('Audit history', true);
  for (const e of w.audit) line(`${e.at} | ${e.action} | ${e.detail}`);
  line(
    'History is stored on this device. Hash linking detects an altered chain when hashes are not recomputed; it is not a trusted signature, immutable log or authenticated reviewer identity.',
  );
  return pdf.save();
}
export async function exportPackage(w: Workspace) {
  const zip = new JSZip();
  const summary = await makeSummary(w);
  zip.file('review-summary.pdf', summary);
  zip.file(
    'review-record.json',
    JSON.stringify(
      {
        engineVersion: ENGINE_VERSION,
        ...w,
        documents: w.documents.map(({ bytes: _bytes, ...d }) => d),
      },
      null,
      2,
    ),
  );
  zip.file('audit-history.json', JSON.stringify(w.audit, null, 2));
  const manifest = w.documents.map((d, i) => ({
    file: `documents/${String(i + 1).padStart(2, '0')}-${d.name.replace(/[^a-zA-Z0-9_.-]/g, '_')}`,
    originalName: d.name,
    sha256: d.hash,
    role: d.role,
    pages: d.pages.length,
  }));
  w.documents.forEach((d, i) => zip.file(manifest[i].file, d.bytes));
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  zip.file(
    'README.txt',
    'FileReady independent prototype\nReview findings are evidence for human review, not a lending or legal-compliance decision.\nThe summary includes source filenames and page numbers. Source hashes and review snapshots are in JSON. Reviewer names are self-entered, not authenticated. Local audit history is not immutable.\nConfirm that any guideline in this package is the current version with the lender.\n',
  );
  return zip.generateAsync({ type: 'blob' });
}
