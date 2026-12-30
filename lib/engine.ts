import type { AIExtraction } from './ai';
export type Role = 'approval' | 'supporting' | 'guideline';
export type Page = { number: number; text: string };
export type LoanDocument = {
  id: string;
  name: string;
  role: Role;
  hash: string;
  bytes: Uint8Array;
  pages: Page[];
  error?: string;
};
export type Evidence = { docId: string; page: number; quote: string };
export type Condition = { id: string; text: string; evidence: Evidence };
export type Status = 'ready' | 'missing' | 'review';
export type Finding = {
  id: string;
  title: string;
  condition: string;
  status: Status;
  explanation: string;
  check: string;
  evidence: Evidence[];
  rule: string;
};
export type Decision = {
  findingId: string;
  outcome: 'accepted' | 'follow-up';
  reviewer: string;
  note: string;
  at: string;
  runId: string;
};
export type AuditEvent = {
  id: string;
  at: string;
  action: string;
  detail: string;
  previousHash: string;
  hash: string;
};
export type Workspace = {
  aiExtractions?: AIExtraction[];
  documents: LoanDocument[];
  findings: Finding[];
  audit: AuditEvent[];
  decisions: Decision[];
  runId: string;
  reviewedAt: string;
  revision: number;
  runRevision: number;
  asOf: string;
  sample: boolean;
};
export const ENGINE_VERSION = '1.0.0';
export const emptyWorkspace = (): Workspace => ({
  documents: [],
  findings: [],
  audit: [],
  decisions: [],
  runId: '',
  reviewedAt: '',
  revision: 0,
  runRevision: -1,
  asOf: new Date().toISOString().slice(0, 10),
  sample: false,
});
export const normalize = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]/g, '');
export function field(text: string, labels: string[]): string | undefined {
  for (const line of text.split('\n'))
    for (const label of labels) {
      const m = line.match(new RegExp('^\\s*' + label + '\\s*:\\s*(.+)$', 'i'));
      if (m) return m[1].trim();
    }
}
export function extractConditions(docs: LoanDocument[]): Condition[] {
  const result: Condition[] = [];
  for (const doc of docs.filter((d) => d.role === 'approval'))
    for (const page of doc.pages) {
      const lines = page.text.split('\n');
      let current = '';
      let index = 0;
      const flush = () => {
        if (current)
          result.push({
            id: `${doc.id}-${page.number}-${index++}`,
            text: current,
            evidence: { docId: doc.id, page: page.number, quote: current },
          });
        current = '';
      };
      for (const line of lines) {
        if (/^\s*(?:\d+[.)]|C\d+\s*[:.-]|[•●])\s+/.test(line)) {
          flush();
          current = line
            .replace(/^\s*(?:\d+[.)]|C\d+\s*[:.-]|[•●])\s+/, '')
            .trim();
        } else if (
          current &&
          line.trim() &&
          !/^(?:Page \d|FICTIONAL|Independent prototype)/i.test(line)
        )
          current += ' ' + line.trim();
        else if (!line.trim()) flush();
      }
      flush();
      if (
        !result.some(
          (c) => c.evidence.docId === doc.id && c.evidence.page === page.number,
        ) &&
        page.text.trim()
      )
        result.push({
          id: `${doc.id}-${page.number}-manual`,
          text: 'Review unstructured approval page',
          evidence: {
            docId: doc.id,
            page: page.number,
            quote: page.text.slice(0, 1200),
          },
        });
    }
  return result;
}
const money = (s: string | undefined) =>
  s && /^\$?\s*[\d,]+(?:\.\d{1,2})?$/.test(s)
    ? Number(s.replace(/[$,\s]/g, ''))
    : undefined;
export function isoDate(s: string | undefined): string | undefined {
  const m = s?.match(/^\d{4}-\d{2}-\d{2}$/);
  if (!m) return;
  const date = new Date(s! + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === s
    ? s
    : undefined;
}
export function monthsBetween(start: string, end: string): string[] {
  if (
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(start) ||
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(end) ||
    start > end
  )
    return [];
  const result = [];
  let y = Number(start.slice(0, 4)),
    m = Number(start.slice(5));
  for (let i = 0; i < 60; i++) {
    const s = `${y}-${String(m).padStart(2, '0')}`;
    if (s > end) break;
    result.push(s);
    if (++m === 13) {
      m = 1;
      y++;
    }
  }
  return result.at(-1) === end ? result : [];
}
function pages(docs: LoanDocument[]) {
  return docs.flatMap((doc) =>
    doc.pages.map((page) => ({
      doc,
      page,
      evidence: { docId: doc.id, page: page.number, quote: page.text },
    })),
  );
}
export function analyze(docs: LoanDocument[], asOf: string): Finding[] {
  const findings: Finding[] = [];
  const support = docs.filter((d) => d.role === 'supporting');
  const ps = pages(support);
  const conditions = extractConditions(docs);
  if (!docs.some((d) => d.role === 'approval'))
    findings.push({
      id: 'approval-missing',
      title: 'Conditional approval required',
      condition: 'A conditional approval is needed to establish the checklist.',
      status: 'missing',
      explanation:
        'Add the approval PDF and assign it the Conditional approval role.',
      check: 'Required document',
      evidence: [],
      rule: 'FileReady input requirement; not a lender policy.',
    });
  if (docs.filter((d) => d.role === 'approval').length > 1)
    findings.push({
      id: 'multiple-approvals',
      title: 'Multiple approvals uploaded',
      condition: 'Confirm which approval is applicable.',
      status: 'review',
      explanation:
        'All approval conditions are shown. Resolve superseded versions before accepting findings.',
      check: 'Version control',
      evidence: [],
      rule: 'Reviewer must identify the applicable approval.',
    });
  for (const c of conditions) {
    const f: Finding = {
      id: c.id,
      title: c.text,
      condition: c.text,
      status: 'review',
      explanation:
        'This condition needs manual interpretation. No automated clearance was attempted.',
      check: 'Human interpretation',
      evidence: [c.evidence],
      rule: 'Loan-specific conditional approval.',
    };
    const t = c.text.toLowerCase();
    if (
      t.includes('bank statement') &&
      /\d{4}-\d{2}\s+(?:through|to)\s+\d{4}-\d{2}/.test(t)
    ) {
      f.title = 'Bank-statement month coverage';
      f.check = 'Missing statement month';
      const range = t.match(/(\d{4}-\d{2})\s+(?:through|to)\s+(\d{4}-\d{2})/)!;
      const expected = monthsBetween(range[1], range[2]);
      const account = t.match(/(?:ending|account)\s+(\d{4})/)?.[1];
      const candidates = ps.filter(
        (p) =>
          /bank statement/i.test(p.page.text) &&
          (!account || field(p.page.text, ['Account ending']) === account),
      );
      const covered = new Set<string>();
      const ambiguous: string[] = [];
      for (const p of candidates) {
        const s = isoDate(field(p.page.text, ['Statement start'])),
          e = isoDate(field(p.page.text, ['Statement end']));
        if (
          s &&
          e &&
          s.slice(0, 7) === e.slice(0, 7) &&
          s.endsWith('-01') &&
          Number(e.slice(8)) ===
            new Date(
              Date.UTC(Number(e.slice(0, 4)), Number(e.slice(5, 7)), 0),
            ).getUTCDate()
        )
          covered.add(s.slice(0, 7));
        else ambiguous.push(p.doc.name);
        f.evidence.push({
          ...p.evidence,
          quote: p.page.text
            .split('\n')
            .filter((l) => /statement|account ending/i.test(l))
            .join('\n'),
        });
      }
      const missing = expected.filter((m) => !covered.has(m));
      if (!expected.length) {
        f.explanation =
          'The requested statement range is invalid or exceeds 60 months. Review the condition.';
      } else if (!account) {
        f.explanation =
          'No account identifier was found in the condition. Confirm the required account before assessing month coverage.';
      } else if (ambiguous.length) {
        f.explanation = `Statement dates could not establish complete month coverage for: ${[...new Set(ambiguous)].join(', ')}. Manually inspect coverage before treating any month as missing.`;
      } else {
        f.status = missing.length ? 'missing' : 'ready';
        f.explanation = missing.length
          ? `No full-month statement found for ${missing.join(', ')} for account ending ${account}. ${expected.length - missing.length} of ${expected.length} requested months found.`
          : `All ${expected.length} requested full months are present for account ending ${account}. Transaction eligibility and income calculation still need underwriting review.`;
      }
    } else if (/provide (?:a |the )?business narrative/i.test(c.text)) {
      f.title = 'Business narrative';
      f.check = 'Required document';
      const found = ps.filter((p) =>
        /^business narrative$/im.test(p.page.text),
      );
      f.status = found.length ? 'ready' : 'missing';
      f.explanation = found.length
        ? 'A document identifying itself as a business narrative was found. A reviewer must assess its content.'
        : 'No readable document identified as a business narrative was found.';
      f.evidence.push(
        ...found.map((p) => ({
          ...p.evidence,
          quote: p.page.text.slice(0, 900),
        })),
      );
    } else if (t.includes('insurance') && t.includes('valid')) {
      f.title = 'Insurance document validity';
      f.check = 'Document expired';
      const candidates = ps.filter((p) =>
        /insurance declaration/i.test(p.page.text),
      );
      const date =
        isoDate(t.match(/valid on (\d{4}-\d{2}-\d{2})/)?.[1]) ?? isoDate(asOf);
      if (!candidates.length) {
        f.status = 'missing';
        f.explanation = 'No readable insurance declaration was found.';
      } else {
        const values = candidates.map((p) => ({
          p,
          start: isoDate(field(p.page.text, ['Policy effective'])),
          end: isoDate(field(p.page.text, ['Policy expiration'])),
        }));
        f.evidence.push(
          ...values.map((v) => ({
            ...v.p.evidence,
            quote: v.p.page.text
              .split('\n')
              .filter((l) => /policy|insured/i.test(l))
              .join('\n'),
          })),
        );
        if (
          !date ||
          values.length !== 1 ||
          values.some((v) => !v.start || !v.end || v.start > v.end)
        ) {
          f.explanation =
            'Confirm the relevant policy and its effective and expiration dates. Multiple policies or unreadable dates require human review.';
        } else {
          const v = values[0];
          f.status = v.start! <= date && v.end! >= date ? 'ready' : 'review';
          f.explanation =
            v.end! < date
              ? `Policy expiration ${v.end} is before the required date ${date}. Request updated coverage.`
              : v.start! > date
                ? `Policy does not take effect until ${v.start}, after the required date ${date}.`
                : `The stated policy period includes ${date}. This checks dates only, not coverage adequacy or authenticity.`;
        }
      }
    } else if (t.includes('borrower name') && t.includes('match')) {
      f.title = 'Borrower name consistency';
      f.check = 'Name mismatch';
      const apps = ps.filter((p) => /^loan application$/im.test(p.page.text));
      const bases = apps
        .map((p) => ({ p, name: field(p.page.text, ['Borrower name']) }))
        .filter((x) => x.name);
      const values = ps.flatMap((p) => {
        const value = field(p.page.text, [
          'Borrower name',
          'Account holder',
          'Insured name',
        ]);
        return value ? [{ p, value }] : [];
      });
      f.evidence.push(
        ...values.map((v) => ({
          ...v.p.evidence,
          quote: v.p.page.text
            .split('\n')
            .filter((l) => /borrower name|account holder|insured name/i.test(l))
            .join('\n'),
        })),
      );
      if (bases.length !== 1 || values.length < 2) {
        f.explanation =
          'One unambiguous application borrower and at least one comparable supporting name are required.';
      } else {
        const differences = values.filter(
          (v) => normalize(v.value) !== normalize(bases[0].name!),
        );
        const absent = support.filter(
          (d) => !d.error && !values.some((v) => v.p.doc.id === d.id),
        );
        f.status = differences.length || absent.length ? 'review' : 'ready';
        f.explanation = differences.length
          ? `Application says “${bases[0].name}”; ${differences.map((v) => `${v.p.doc.name} says “${v.value}”`).join('; ')}. Confirm identity; a variation alone is not a rejection.`
          : absent.length
            ? `Comparable name labels could not be found in ${absent.map((d) => d.name).join(', ')}. Inspect these documents manually.`
            : `All ${values.length} extracted name fields match after spacing, case and punctuation normalization. This does not verify identity.`;
      }
    } else if (t.includes('income') && t.includes('reconcile')) {
      f.title = 'Monthly qualifying income consistency';
      f.check = 'Income mismatch';
      const values = ps.flatMap((p) => {
        const raw = field(p.page.text, ['Monthly qualifying income']);
        const value = money(raw);
        return value !== undefined
          ? [{ p, value, raw, period: field(p.page.text, ['Income period']) }]
          : [];
      });
      f.evidence.push(
        ...values.map((v) => ({
          ...v.p.evidence,
          quote: v.p.page.text
            .split('\n')
            .filter((l) => /income period|monthly qualifying income/i.test(l))
            .join('\n'),
        })),
      );
      const app = values.filter((v) =>
        /^loan application$/im.test(v.p.page.text),
      );
      const worksheet = values.filter((v) =>
        /^income worksheet$/im.test(v.p.page.text),
      );
      if (
        app.length !== 1 ||
        worksheet.length !== 1 ||
        !app[0].period ||
        app[0].period !== worksheet[0].period
      ) {
        f.explanation =
          'Cannot establish one application and one worksheet with the same income period and a labeled monthly qualifying income. Gross deposits and net income are not interchangeable.';
      } else {
        const diff = Math.abs(app[0].value - worksheet[0].value);
        f.status = diff > 0.01 ? 'review' : 'ready';
        f.explanation =
          diff > 0.01
            ? `Application: $${app[0].value.toLocaleString('en-US')}/month. Worksheet: $${worksheet[0].value.toLocaleString('en-US')}/month. Difference: $${diff.toLocaleString('en-US')}/month for ${app[0].period}. Reconcile the figures; no qualifying-income recalculation was performed.`
            : `Both documents state $${app[0].value.toLocaleString('en-US')}/month for ${app[0].period}. The calculation itself remains for underwriting review.`;
      }
    }
    // Never imply that a compound condition was satisfied by checking only one clause.
    const boundedPatterns = [
      /^provide bank statements from \d{4}-\d{2} (?:through|to) \d{4}-\d{2} for account ending \d{4}\.?$/i,
      /^provide (?:a |the )?business narrative\.?$/i,
      /^provide insurance declaration valid on \d{4}-\d{2}-\d{2}\.?$/i,
      /^confirm borrower name matches application across supporting documents\.?$/i,
      /^reconcile monthly qualifying income across income worksheet and application\.?$/i,
    ];
    if (
      f.status === 'ready' &&
      !boundedPatterns.some((pattern) => pattern.test(c.text.trim()))
    ) {
      f.status = 'review';
      f.explanation +=
        ' Additional or unfamiliar condition wording needs human interpretation before this condition can be considered ready.';
    }
    // Unreadable supporting pages prevent a confident absence or match finding.
    if (
      (f.status === 'missing' || f.status === 'ready') &&
      support.some(
        (d) => d.error || d.pages.some((p) => p.text.trim().length < 20),
      )
    ) {
      f.status = 'review';
      f.explanation +=
        ' Some supporting content is unreadable, so this result requires manual verification.';
    }
    findings.push(f);
  }
  for (const doc of docs)
    if (
      doc.error ||
      doc.pages.some((p) => p.text.trim().length < 20) ||
      !doc.pages.length
    )
      findings.push({
        id: `unreadable-${doc.id}`,
        title: `Unreadable content: ${doc.name}`,
        condition: 'All document pages must be inspectable.',
        status: 'review',
        check: 'Readability',
        explanation:
          doc.error ||
          'At least one page contains little or no extractable text. Scanned PDFs need OCR or manual inspection. This version does not perform OCR.',
        evidence: doc.pages
          .filter((p) => p.text.trim().length < 20)
          .map((p) => ({
            docId: doc.id,
            page: p.number,
            quote: 'No reliable text extracted.',
          })),
        rule: 'FileReady extraction safeguard.',
      });
  const guidelines = docs.filter((d) => d.role === 'guideline');
  findings.push({
    id: 'guideline-applicability',
    title: 'Confirm applicable guideline version',
    condition:
      'Confirm the lender, product and effective guideline before using this review.',
    status: 'review',
    check: 'Guideline applicability',
    explanation: guidelines.length
      ? 'Guidelines are available as reference evidence. A human must confirm the version and product; uploading a guideline does not turn its contents into automated rules. The matrix in the demonstration is fictional.'
      : 'No guideline was added. Upload the applicable guideline and have a reviewer confirm its product and effective date.',
    evidence: guidelines.map((d) => ({
      docId: d.id,
      page: Math.min(2, d.pages.length) || 1,
      quote: d.pages[Math.min(1, d.pages.length - 1)]?.text.slice(0, 450) ?? '',
    })),
    rule: 'Version confirmation is a reviewer task. The five automated checks use explicit loan conditions, not inferred lender policy.',
  });
  return findings;
}
export async function sha256(data: Uint8Array | string) {
  const bytes =
    typeof data === 'string'
      ? new TextEncoder().encode(data)
      : new Uint8Array(data);
  return Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
  )
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
export async function addAudit(
  w: Workspace,
  action: string,
  detail: string,
): Promise<Workspace> {
  const e = {
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    action,
    detail,
    previousHash: w.audit.at(-1)?.hash ?? 'GENESIS',
  };
  const hash = await sha256(JSON.stringify(e));
  return { ...w, audit: [...w.audit, { ...e, hash }] };
}
export async function verifyAudit(events: AuditEvent[]) {
  let previous = 'GENESIS';
  for (const event of events) {
    const { hash, ...rest } = event;
    if (
      event.previousHash !== previous ||
      (await sha256(JSON.stringify(rest))) !== hash
    )
      return false;
    previous = hash;
  }
  return true;
}
