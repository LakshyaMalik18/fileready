'use client';
import { useEffect, useRef, useState } from 'react';
import {
  FileCheck2,
  UploadCloud,
  ShieldCheck,
  ArrowRight,
  Files,
  Play,
  Download,
  FileText,
  CheckCircle2,
  CircleAlert,
  CircleX,
  ChevronRight,
  History,
  ExternalLink,
  Trash2,
  RefreshCw,
  LockKeyhole,
  BookOpen,
  LoaderCircle,
  ChevronLeft,
  ClipboardCheck,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/components/ui/alert-dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  emptyWorkspace,
  analyze,
  addAudit,
  verifyAudit,
  isoDate,
  ENGINE_VERSION,
  type Workspace,
  type Role,
  type Finding,
  type Evidence,
  type LoanDocument,
  type Status,
} from '@/lib/engine';
import { readDocument, renderPage } from '@/lib/documents';
import { loadWorkspace, saveWorkspace } from '@/lib/storage';
import type { AIExtraction, AIResult } from '@/lib/ai';
import { downloadBlob, exportPackage } from '@/lib/export';
const labels: Record<Status, string> = {
  ready: 'Ready for reviewer',
  missing: 'Missing',
  review: 'Human review required',
};
const roleLabels: Record<Role, string> = {
  approval: 'Conditional approval',
  supporting: 'Supporting document',
  guideline: 'Guideline / matrix',
};
function Badge({ status }: { status: Status }) {
  const Icon =
    status === 'ready'
      ? CheckCircle2
      : status === 'missing'
        ? CircleX
        : CircleAlert;
  return (
    <span className={`status ${status}`}>
      <Icon size={15} />
      {labels[status]}
    </span>
  );
}
function PdfPage({ doc, page }: { doc: LoanDocument; page: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    const temp = document.createElement('canvas');
    renderPage(doc.bytes, page, temp)
      .then(() => {
        if (cancelled || !ref.current) return;
        ref.current.width = temp.width;
        ref.current.height = temp.height;
        ref.current.getContext('2d')?.drawImage(temp, 0, 0);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setError(
            'This page could not be rendered. Download the original PDF for manual inspection.',
          );
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [doc, page]);
  return (
    <div className="pdf-paper">
      {loading && (
        <div className="pdf-loading">
          <LoaderCircle className="spin" />
          Rendering source page…
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <canvas
        ref={ref}
        style={{ display: loading || error ? 'none' : 'block' }}
        aria-label={`${doc.name}, page ${page}`}
      />
    </div>
  );
}
export default function Home() {
  const [w, setW] = useState<Workspace>(emptyWorkspace);
  const latest = useRef(w);
  const [hydrated, setHydrated] = useState(false);
  const [busy, setBusy] = useState('');
  const busyRef = useRef(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [tab, setTab] = useState('upload');
  const [filter, setFilter] = useState('all');
  const [role, setRole] = useState<Role>('supporting');
  const [date, setDate] = useState('');
  const [selected, setSelected] = useState<Finding | null>(null);
  const [evidence, setEvidence] = useState<Evidence | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [reviewer, setReviewer] = useState('');
  const [note, setNote] = useState('');
  const [outcome, setOutcome] = useState<'accepted' | 'follow-up'>('follow-up');
  const [reset, setReset] = useState(false);
  const [aiConfigured, setAiConfigured] = useState(false);
  const [aiModel, setAiModel] = useState('');
  const [aiTarget, setAiTarget] = useState<LoanDocument | null>(null);
  const [integrity, setIntegrity] = useState(true);
  const fileInput = useRef<HTMLInputElement>(null);
  const viewRef = useRef(tab);
  useEffect(() => {
    viewRef.current = tab;
  }, [tab]);
  const stale = w.runRevision !== w.revision;
  const disabled = !!busy || !hydrated || !integrity;
  const evidenceDoc = w.documents.find((d) => d.id === evidence?.docId);
  const ready = w.findings.filter((f) => f.status === 'ready').length;
  const missing = w.findings.filter((f) => f.status === 'missing').length;
  const reviews = w.findings.filter((f) => f.status === 'review').length;
  useEffect(() => {
    fetch('/api/ai-extract')
      .then((r) => r.json())
      .then((value) => {
        const c = value as { configured?: boolean; model?: string };
        setAiConfigured(c.configured === true);
        setAiModel(c.model ?? '');
      })
      .catch(() => {});
  }, []);
  useEffect(() => {
    loadWorkspace()
      .then(async (stored) => {
        if (stored) {
          const ok = await verifyAudit(stored.audit);
          setIntegrity(ok);
          if (!ok)
            setError(
              'The local audit chain did not verify. Export or reset this workspace before further review.',
            );
          latest.current = stored;
          setW(stored);
          setDate(stored.asOf);
          if (stored.findings.length) setTab('review');
        } else setDate(latest.current.asOf);
      })
      .catch(() =>
        setError(
          'Local storage is unavailable. Allow site storage to retain a review workspace.',
        ),
      )
      .finally(() => setHydrated(true));
  }, []);
  async function commit(next: Workspace) {
    await saveWorkspace(next);
    latest.current = next;
    setW(next);
  }
  async function action(label: string, fn: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(label);
    setError('');
    setNotice('');
    try {
      await fn();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'The operation could not be completed. Please try again.',
      );
    } finally {
      busyRef.current = false;
      setBusy('');
    }
  }
  async function addFiles(files: File[], assignedRole: Role) {
    await action('Reading PDFs', async () => {
      const current = latest.current;
      if (current.documents.length + files.length > 40)
        throw new Error('A workspace supports up to 40 PDFs.');
      if (
        current.documents.reduce((sum, d) => sum + d.bytes.length, 0) +
          files.reduce((sum, f) => sum + f.size, 0) >
        80 * 1024 * 1024
      )
        throw new Error('The workspace limit is 80 MB.');
      const docs: LoanDocument[] = [];
      let duplicates = 0;
      for (const file of files) {
        const d = await readDocument(file, assignedRole);
        if ([...current.documents, ...docs].some((x) => x.hash === d.hash)) {
          duplicates++;
          continue;
        }
        docs.push(d);
      }
      if (!docs.length) {
        setNotice('These documents are already in the file.');
        return;
      }
      const next = await addAudit(
        {
          ...current,
          documents: [...current.documents, ...docs],
          revision: current.revision + 1,
        },
        'Documents added',
        JSON.stringify(
          docs.map((d) => ({
            name: d.name,
            hash: d.hash,
            role: d.role,
            error: d.error ?? null,
          })),
        ),
      );
      await commit(next);
      setNotice(
        `${docs.length} document${docs.length === 1 ? '' : 's'} added${duplicates ? `; ${duplicates} duplicate skipped` : ''}. Re-run the review to assess changes.`,
      );
    });
  }
  async function loadDemo() {
    await action('Loading and reading sample PDFs', async () => {
      const base = latest.current;
      if (base.documents.length)
        throw new Error('Start a new file before loading the demonstration.');
      const list: [string, Role][] = [
        ['samples/conditional-approval.pdf', 'approval'],
        ['samples/bank-statements-11-months.pdf', 'supporting'],
        ['samples/loan-application.pdf', 'supporting'],
        ['samples/insurance-expired.pdf', 'supporting'],
        ['samples/income-worksheet-mismatch.pdf', 'supporting'],
        ['samples/guideline-matrix-fictional.pdf', 'guideline'],
      ];
      const docs = [];
      for (const [url, r] of list) {
        const response = await fetch('/' + url);
        if (!response.ok)
          throw new Error('A sample PDF could not be loaded. Please retry.');
        docs.push(
          await readDocument(
            new File([await response.blob()], url.split('/').at(-1)!, {
              type: 'application/pdf',
            }),
            r,
          ),
        );
      }
      let next = {
        ...base,
        documents: docs,
        revision: base.revision + 1,
        asOf: '2026-09-06',
        sample: true,
      };
      next = await addAudit(
        next,
        'Demonstration loaded',
        JSON.stringify(
          docs.map((d) => ({ name: d.name, sha256: d.hash, role: d.role })),
        ),
      );
      await commit(next);
      setDate(next.asOf);
      setNotice(
        'Six real PDF files loaded. The borrower, lender and guideline are all fictional. Run review to inspect the results.',
      );
    });
  }
  async function runReview() {
    await action('Checking conditions', async () => {
      const cur = latest.current;
      if (!cur.documents.length) throw new Error('Add your PDFs first.');
      if (!isoDate(date)) throw new Error('Enter a valid review date.');
      const findings = analyze(cur.documents, date);
      const next = await addAudit(
        {
          ...cur,
          findings,
          runId: crypto.randomUUID(),
          reviewedAt: new Date().toISOString(),
          asOf: date,
          runRevision: cur.revision,
        },
        'Review completed',
        JSON.stringify({
          engine: ENGINE_VERSION,
          asOf: date,
          documents: cur.documents.map((d) => ({
            name: d.name,
            hash: d.hash,
            role: d.role,
          })),
          findings,
        }),
      );
      await commit(next);
      setFilter('all');
      setTab('review');
      setSelected(null);
      setSheetOpen(false);
      setNotice(
        'Review complete. Automated findings remain separate from reviewer decisions.',
      );
    });
  }
  async function changeRole(id: string, value: Role) {
    await action('Updating document role', async () => {
      const cur = latest.current;
      const d = cur.documents.find((d) => d.id === id)!;
      await commit(
        await addAudit(
          {
            ...cur,
            documents: cur.documents.map((d) =>
              d.id === id ? { ...d, role: value } : d,
            ),
            revision: cur.revision + 1,
          },
          'Document role changed',
          `${d.name}: ${d.role} → ${value}`,
        ),
      );
    });
  }
  async function removeDoc(id: string) {
    await action('Removing document', async () => {
      const cur = latest.current;
      const d = cur.documents.find((d) => d.id === id)!;
      await commit(
        await addAudit(
          {
            ...cur,
            documents: cur.documents.filter((d) => d.id !== id),
            revision: cur.revision + 1,
          },
          'Document removed',
          `${d.name}; SHA-256 ${d.hash}`,
        ),
      );
      setNotice(
        'Document removed from the active file. Its previous review evidence remains in the audit record.',
      );
    });
  }
  async function correction(all = false) {
    await action('Reading corrected documents', async () => {
      const cur = latest.current;
      if (!cur.sample)
        throw new Error(
          'Corrections are available for the fictional demonstration only.',
        );
      const names = all
        ? [
            'correction-february-statement.pdf',
            'correction-business-narrative.pdf',
            'correction-insurance.pdf',
            'correction-income-worksheet.pdf',
          ]
        : ['correction-february-statement.pdf'];
      const additions = [];
      for (const name of names) {
        const r = await fetch('/samples/' + name);
        if (!r.ok) throw new Error('The correction file could not be loaded.');
        const d = await readDocument(
          new File([await r.blob()], name, { type: 'application/pdf' }),
          'supporting',
        );
        if (!cur.documents.some((x) => x.hash === d.hash)) additions.push(d);
      }
      if (!additions.length) {
        setNotice('The correction documents are already present.');
        return;
      }
      const removed = all
        ? cur.documents.filter((d) =>
            ['insurance-expired.pdf', 'income-worksheet-mismatch.pdf'].includes(
              d.name,
            ),
          )
        : [];
      const next = await addAudit(
        {
          ...cur,
          documents: [
            ...cur.documents.filter((d) => !removed.includes(d)),
            ...additions,
          ],
          revision: cur.revision + 1,
        },
        'Correction documents added',
        JSON.stringify({
          added: additions.map((d) => ({ name: d.name, hash: d.hash })),
          superseded: removed.map((d) => ({ name: d.name, hash: d.hash })),
        }),
      );
      await commit(next);
      setNotice(
        'Corrections added. Re-run the review to see which findings changed.',
      );
    });
  }
  async function saveDecision() {
    await action('Recording reviewer decision', async () => {
      const cur = latest.current;
      if (cur.revision !== cur.runRevision)
        throw new Error('Re-run the review before recording a decision.');
      if (!selected || !cur.findings.some((f) => f.id === selected.id))
        throw new Error('Select a current finding.');
      if (!reviewer.trim() || note.trim().length < 10)
        throw new Error(
          'Enter a reviewer name and a reason of at least 10 characters.',
        );
      const decision = {
        findingId: selected.id,
        outcome,
        reviewer: reviewer.trim(),
        note: note.trim(),
        at: new Date().toISOString(),
        runId: cur.runId,
      };
      await commit(
        await addAudit(
          { ...cur, decisions: [...cur.decisions, decision] },
          'Reviewer decision recorded',
          JSON.stringify(decision),
        ),
      );
      setNote('');
      setNotice(
        'Decision recorded. The original automated finding is preserved.',
      );
    });
  }
  async function doExport() {
    await action('Preparing review package', async () => {
      const cur = latest.current;
      if (cur.runRevision !== cur.revision || !cur.runId)
        throw new Error(
          'Run the review on the current documents before exporting.',
        );
      const next = await addAudit(
        cur,
        'Review package requested',
        `Review run ${cur.runId}; ${cur.documents.length} documents; ${cur.findings.length} findings.`,
      );
      await commit(next);
      const blob = await exportPackage(next);
      downloadBlob(blob, 'fileready-review-package.zip');
      setNotice(
        'Review package prepared with the summary PDF, source documents, findings, file hashes and audit history.',
      );
    });
  }
  async function extractWithAI(doc: LoanDocument) {
    await action('Requesting AI extraction', async () => {
      const r = await fetch('/api/ai-extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: doc.name,
          role: doc.role,
          pages: doc.pages,
        }),
      });
      const body = (await r.json()) as {
        error?: string;
        model: string;
        result: AIResult;
      };
      if (!r.ok) throw new Error(body.error || 'AI extraction failed.');
      const extraction: AIExtraction = {
        docId: doc.id,
        documentHash: doc.hash,
        model: body.model,
        at: new Date().toISOString(),
        result: body.result,
      };
      const cur = latest.current;
      await commit(
        await addAudit(
          { ...cur, aiExtractions: [...(cur.aiExtractions ?? []), extraction] },
          'AI suggestions received',
          JSON.stringify(extraction),
        ),
      );
      setSelected(null);
      setEvidence({ docId: doc.id, page: 1, quote: '' });
      setSheetOpen(true);
      setNotice(
        'AI suggestions are ready for verification. They do not change automated findings or clear conditions.',
      );
    });
  }
  function openFinding(f: Finding) {
    setSelected(f);
    setEvidence(f.evidence[0] ?? null);
    setSheetOpen(true);
    setNote('');
  }
  function openDoc(d: LoanDocument) {
    setSelected(null);
    setEvidence({
      docId: d.id,
      page: 1,
      quote: d.pages[0]?.text ?? 'No text extracted.',
    });
    setSheetOpen(true);
  }
  // The structured surface uses the same visible review action. Unsupported browsers simply omit it.
  useEffect(() => {
    const context = (
      document as Document & {
        modelContext?: {
          registerTool: (
            tool: unknown,
            options: unknown,
          ) => void | Promise<void>;
        };
      }
    ).modelContext;
    if (!context?.registerTool) return;
    const controller = new AbortController();
    const tools = [
      {
        name: 'get_file_review_summary',
        description:
          'Read the current file review statuses, whether the review is stale, and document count. Does not return borrower text.',
        inputSchema: {
          type: 'object',
          properties: {},
          additionalProperties: false,
        },
        annotations: { readOnlyHint: true, untrustedContentHint: false },
        execute(input: unknown) {
          if (!input || typeof input !== 'object' || Object.keys(input).length)
            throw new Error('Expected an empty object.');
          const c = latest.current;
          return {
            view: viewRef.current,
            documents: c.documents.length,
            runId: c.runId,
            stale: c.revision !== c.runRevision,
            counts: {
              ready: c.findings.filter((f) => f.status === 'ready').length,
              missing: c.findings.filter((f) => f.status === 'missing').length,
              review: c.findings.filter((f) => f.status === 'review').length,
            },
          };
        },
      },
      {
        name: 'open_file_review',
        description:
          'Navigate to the condition review screen. Does not run checks or change findings.',
        inputSchema: {
          type: 'object',
          properties: {},
          additionalProperties: false,
        },
        annotations: { readOnlyHint: false, untrustedContentHint: false },
        async execute(input: unknown) {
          if (!input || typeof input !== 'object' || Object.keys(input).length)
            throw new Error('Expected an empty object.');
          setTab('review');
          await new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          );
          return { view: viewRef.current };
        },
      },
    ];
    for (const tool of tools)
      try {
        Promise.resolve(
          context.registerTool(tool, { signal: controller.signal }),
        ).catch(() => {});
      } catch {}
    return () => controller.abort();
  }, []);
  return (
    <main className="workspace">
      <header className="topbar">
        <div className="brand">
          <FileCheck2 /> FileReady <span>REVIEW WORKSPACE</span>
        </div>
        <span className="private">
          <LockKeyhole size={15} /> Local checks · Optional AI
        </span>
        <Button
          variant="outline"
          onClick={() => setReset(true)}
          disabled={!!busy || !hydrated}
        >
          New file
        </Button>
      </header>
      <div className="shell">
        <div className="workspace-heading">
          <div>
            <div className="eyebrow">
              INDEPENDENT PROTOTYPE · FICTIONAL DATA
            </div>
            <h1>
              {w.documents.length ? (
                'Loan file review'
              ) : (
                <>
                  Every condition.
                  <br />
                  <span>Evidence attached.</span>
                </>
              )}
            </h1>
            <p className="intro">
              {w.documents.length ? (
                <>
                  {w.sample
                    ? 'Alex Morgan · FR-DEMO-001 · Fictional borrower'
                    : 'Your document workspace'}{' '}
                  <span className="meta-dot">·</span> {w.documents.length}{' '}
                  documents
                </>
              ) : (
                'Prepare a loan file for human review, with a clear path from each condition to its supporting document.'
              )}
            </p>
          </div>
          {w.documents.length > 0 && (
            <div className="header-actions">
              <Button
                variant="outline"
                onClick={doExport}
                disabled={disabled || !w.runId || stale}
              >
                <Download />
                Export review package
              </Button>
              <Button onClick={runReview} disabled={disabled}>
                <RefreshCw />
                {w.runId ? 'Re-run review' : 'Run review'}
              </Button>
            </div>
          )}
        </div>
        <div aria-live="polite">
          {busy && (
            <div className="notice processing">
              <LoaderCircle size={18} className="spin" />
              {busy}…
            </div>
          )}
          {notice && (
            <div className="notice">
              <CheckCircle2 size={18} />
              {notice}
            </div>
          )}
        </div>
        {error && (
          <div className="notice error" role="alert">
            <CircleAlert size={18} />
            {error}
          </div>
        )}
        <Tabs
          value={tab}
          onValueChange={(v) => setTab(String(v))}
          className="workspace-tabs"
        >
          <TabsList variant="line" className="workspace-nav">
            <TabsTrigger value="upload">
              <UploadCloud />
              Documents <span className="count">{w.documents.length}</span>
            </TabsTrigger>
            <TabsTrigger value="review">
              <ClipboardCheck />
              Condition review
            </TabsTrigger>
            <TabsTrigger value="audit">
              <History />
              Audit history <span className="count">{w.audit.length}</span>
            </TabsTrigger>
            <TabsTrigger value="sources">
              <BookOpen />
              Scope & sources
            </TabsTrigger>
          </TabsList>
          <TabsContent value="upload">
            <div className="main-grid">
              <section className="panel">
                <div className="section-heading">
                  <h2>Add loan documents</h2>
                  <span className="step">01 / UPLOAD</span>
                </div>
                <span className="field-label">Document role</span>
                <Select
                  value={role}
                  onValueChange={(v) => {
                    if (v) setRole(v as Role);
                  }}
                >
                  <SelectTrigger
                    className="role-picker"
                    aria-label="Role for new documents"
                  >
                    <SelectValue>{roleLabels[role]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(roleLabels).map(([v, l]) => (
                      <SelectItem value={v} key={v}>
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div
                  className="dropzone"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (!disabled)
                      void addFiles(Array.from(e.dataTransfer.files), role);
                  }}
                >
                  <div className="upload-icon">
                    <UploadCloud size={30} />
                  </div>
                  <h3>Drop PDFs here</h3>
                  <p>
                    Or choose files from your device.
                    <br />
                    PDFs up to 20 MB each · 100 pages each
                  </p>
                  <Button
                    onClick={() => fileInput.current?.click()}
                    disabled={disabled}
                  >
                    Choose documents <ArrowRight size={16} />
                  </Button>
                  <input
                    ref={fileInput}
                    type="file"
                    accept="application/pdf,.pdf"
                    multiple
                    hidden
                    onChange={(e) => {
                      if (e.target.files)
                        void addFiles(Array.from(e.target.files), role);
                      e.target.value = '';
                    }}
                  />
                  <small>
                    Text-based PDFs supported. Scans and unclear text require
                    manual review.
                  </small>
                </div>
                <div className="upload-footer">
                  <ShieldCheck size={18} />
                  <span>
                    Standard checks run on this device. Optional AI sends
                    selected document text to OpenAI only when you request it.
                  </span>
                </div>
              </section>
              <aside className="panel navy">
                <Files size={28} />
                <span className="eyebrow light">TRY THE COMPLETE WORKFLOW</span>
                <h2>
                  A file with five
                  <br />
                  issues to find.
                </h2>
                <p>
                  Inspect a fictional bank-statement loan alongside a fictional
                  lender guideline.
                </p>
                <ul className="demo-list">
                  <li>
                    <CircleX />
                    Missing month & business narrative
                  </li>
                  <li>
                    <CircleAlert />
                    Expired insurance document
                  </li>
                  <li>
                    <CircleAlert />
                    Name & income differences
                  </li>
                </ul>
                <Button
                  className="demo-button"
                  onClick={loadDemo}
                  disabled={disabled || w.documents.length > 0}
                >
                  <Play size={16} />
                  Load demonstration
                </Button>
                <a
                  className="light-link"
                  href="/samples/fileready-demo-files.zip"
                  download
                >
                  <Download size={15} />
                  Download sample PDFs
                </a>
                <small>
                  Every file is fictional. Independent project, not affiliated
                  with any lender.
                </small>
              </aside>
            </div>
            {w.documents.length > 0 && (
              <section className="panel document-panel">
                <div className="section-heading">
                  <div>
                    <h2>Documents in this file</h2>
                    <p className="muted">
                      Confirm each document’s role before reviewing.
                    </p>
                  </div>
                  <div className="date-field">
                    <label htmlFor="review-date">Review date</label>
                    <Input
                      type="date"
                      id="review-date"
                      value={date}
                      disabled={disabled}
                      onChange={(e) => {
                        const v = e.target.value;
                        setDate(v);
                        if (isoDate(v))
                          void action('Updating review date', async () => {
                            const cur = latest.current;
                            if (v !== cur.asOf)
                              await commit(
                                await addAudit(
                                  {
                                    ...cur,
                                    asOf: v,
                                    revision: cur.revision + 1,
                                  },
                                  'Review date changed',
                                  v,
                                ),
                              );
                          });
                      }}
                    />
                  </div>
                </div>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Document</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Extraction</TableHead>
                      <TableHead>
                        <span className="sr-only">Actions</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {w.documents.map((d) => (
                      <TableRow key={d.id}>
                        <TableCell>
                          <button
                            className="document-link"
                            onClick={() => openDoc(d)}
                          >
                            <FileText size={18} />
                            <span>
                              {d.name}
                              <small>
                                {d.pages.length} pages ·{' '}
                                {(d.bytes.length / 1024).toFixed(0)} KB ·
                                SHA-256 {d.hash.slice(0, 10)}…
                              </small>
                            </span>
                          </button>
                        </TableCell>
                        <TableCell>
                          <Select
                            value={d.role}
                            onValueChange={(v) => {
                              if (v) void changeRole(d.id, v as Role);
                            }}
                            disabled={disabled}
                          >
                            <SelectTrigger aria-label={`Role for ${d.name}`}>
                              <SelectValue>{roleLabels[d.role]}</SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              {Object.entries(roleLabels).map(([v, l]) => (
                                <SelectItem key={v} value={v}>
                                  {l}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell>
                          <span
                            className={`extraction ${d.error || d.pages.some((p) => p.text.length < 20) ? 'attention' : ''}`}
                          >
                            {d.error || d.pages.some((p) => p.text.length < 20)
                              ? 'Review readability'
                              : 'Text extracted'}
                          </span>
                        </TableCell>
                        <TableCell>
                          <div className="button-row">
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`AI extraction for ${d.name}`}
                              onClick={() => setAiTarget(d)}
                              disabled={disabled || !aiConfigured}
                            >
                              <Sparkles size={16} />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Remove ${d.name}`}
                              onClick={() => removeDoc(d.id)}
                              disabled={disabled}
                            >
                              <Trash2 size={16} />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </section>
            )}
          </TabsContent>
          <TabsContent value="review">
            {!w.findings.length ? (
              <section className="panel empty-review">
                <ClipboardCheck size={36} />
                <h2>Your checklist starts with the approval</h2>
                <p>
                  Add your PDFs and run a review to extract numbered conditions
                  and check their evidence.
                </p>
                <Button
                  onClick={
                    w.documents.length ? runReview : () => setTab('upload')
                  }
                  disabled={disabled}
                >
                  {w.documents.length ? 'Run review' : 'Add documents'}
                  <ArrowRight />
                </Button>
              </section>
            ) : (
              <>
                {stale && (
                  <div className="notice warning">
                    <RefreshCw size={18} />
                    Documents or review date changed. These results are from the
                    previous run. Re-run before recording decisions or
                    exporting.
                  </div>
                )}
                <div className="review-summary">
                  <div className="summary-title">
                    <span className="eyebrow">CURRENT FINDINGS</span>
                    <h2>
                      {missing + reviews === 1
                        ? '1 item needs attention'
                        : `${missing + reviews} items need attention`}
                    </h2>
                    <p>
                      {w.findings.length} checks ·{' '}
                      {w.reviewedAt
                        ? new Date(w.reviewedAt).toLocaleString()
                        : ''}
                    </p>
                  </div>
                  <div className="summary-stat ready">
                    <strong>{ready}</strong>
                    <span>Ready for reviewer</span>
                  </div>
                  <div className="summary-stat missing">
                    <strong>{missing}</strong>
                    <span>Missing</span>
                  </div>
                  <div className="summary-stat review">
                    <strong>{reviews}</strong>
                    <span>Human review</span>
                  </div>
                </div>
                <section className="panel condition-panel">
                  <div className="section-heading">
                    <div>
                      <h2>Conditions & evidence</h2>
                      <p className="muted">
                        Machine findings are preserved separately from reviewer
                        decisions.
                      </p>
                    </div>
                    <Select
                      value={filter}
                      onValueChange={(v) => setFilter(String(v))}
                    >
                      <SelectTrigger aria-label="Filter findings">
                        <SelectValue>
                          {filter === 'all'
                            ? 'All findings'
                            : labels[filter as Status]}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All findings</SelectItem>
                        {Object.entries(labels).map(([v, l]) => (
                          <SelectItem key={v} value={v}>
                            {l}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="condition-list">
                    {w.findings
                      .filter((f) => filter === 'all' || f.status === filter)
                      .map((f) => {
                        const decision = w.decisions
                          .filter(
                            (d) => d.findingId === f.id && d.runId === w.runId,
                          )
                          .at(-1);
                        return (
                          <button
                            key={f.id}
                            className="condition-row"
                            onClick={() => openFinding(f)}
                          >
                            <span className={`condition-symbol ${f.status}`}>
                              {f.status === 'ready' ? (
                                <CheckCircle2 size={20} />
                              ) : f.status === 'missing' ? (
                                <CircleX size={20} />
                              ) : (
                                <CircleAlert size={20} />
                              )}
                            </span>
                            <span className="condition-copy">
                              <span className="check-type">{f.check}</span>
                              <strong>{f.title}</strong>
                              <span>{f.explanation}</span>
                              <small>
                                {f.evidence.length} evidence reference
                                {f.evidence.length === 1 ? '' : 's'}
                                {decision
                                  ? ` · ${decision.outcome === 'accepted' ? 'Reviewer accepted' : 'Follow-up requested'} by ${decision.reviewer}`
                                  : ' · Awaiting reviewer decision'}
                              </small>
                            </span>
                            <span className="condition-end">
                              <Badge status={f.status} />
                              <span className="inspect">
                                Inspect evidence <ChevronRight size={16} />
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    {!w.findings.some(
                      (f) => filter === 'all' || f.status === filter,
                    ) && (
                      <p className="no-results">
                        No findings match this filter.
                      </p>
                    )}
                  </div>
                </section>
                {w.sample && (
                  <div className="correction-bar">
                    <div>
                      <h3>Show what happens when a file improves</h3>
                      <p>
                        Add the missing February statement, then re-run. Or
                        apply all fictional corrections.
                      </p>
                    </div>
                    <div className="button-row">
                      <Button
                        variant="outline"
                        disabled={disabled}
                        onClick={() => correction(false)}
                      >
                        Add February statement
                      </Button>
                      <Button
                        variant="outline"
                        disabled={disabled}
                        onClick={() => correction(true)}
                      >
                        Apply all corrections
                      </Button>
                    </div>
                  </div>
                )}
                <p className="review-footnote">
                  A green finding means a bounded document check passed. It is
                  not condition clearance, final loan approval or a
                  legal-compliance determination.
                </p>
              </>
            )}
          </TabsContent>
          <TabsContent value="audit">
            <section className="panel">
              <div className="section-heading">
                <div>
                  <h2>Review history</h2>
                  <p className="muted">
                    Uploads, rule inputs, review snapshots and human decisions.
                  </p>
                </div>
                <span className={`status ${integrity ? 'ready' : 'review'}`}>
                  <ShieldCheck size={16} />
                  {integrity ? 'Local chain verified' : 'Verification failed'}
                </span>
              </div>
              <div className="audit-note">
                <LockKeyhole size={20} />
                <p>
                  History is saved on this device. Events are linked by hashes,
                  but this is not an immutable company audit system. Reviewer
                  names are self-entered. A production pilot would need
                  authenticated users and centrally retained records.
                </p>
              </div>
              {w.audit.length ? (
                <ol className="audit-list">
                  {[...w.audit].reverse().map((e) => (
                    <li key={e.id}>
                      <span className="audit-node" />
                      <div>
                        <div className="audit-heading">
                          <strong>{e.action}</strong>
                          <time>{new Date(e.at).toLocaleString()}</time>
                        </div>
                        <details>
                          <summary>Inspect recorded details</summary>
                          <pre>{e.detail}</pre>
                        </details>
                        <small>
                          Event hash {e.hash.slice(0, 20)}… · Previous{' '}
                          {e.previousHash.slice(0, 16)}
                          {e.previousHash === 'GENESIS' ? '' : '…'}
                        </small>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <div className="empty-review">
                  <History size={32} />
                  <p>Your first upload starts the audit history.</p>
                </div>
              )}
            </section>
          </TabsContent>
          <TabsContent value="sources">
            <div className="scope-grid">
              <section className="panel">
                <div className="eyebrow">PURPOSE & BOUNDARIES</div>
                <h2>Document controls for human review</h2>
                <p className="scope-intro">
                  FileReady supports evidence gathering and loan-file quality
                  review. Its five checks use explicit conditions from the
                  uploaded approval. It does not certify legal compliance.
                </p>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Compliance area</TableHead>
                      <TableHead>What this version does</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {[
                      [
                        'Loan-file auditing',
                        'Links conditions, source pages and recorded reviewer decisions.',
                      ],
                      [
                        'Income documentation',
                        'Flags differences between comparable, labeled monthly income figures. Does not assess ATR/QM.',
                      ],
                      [
                        'Potential document issues',
                        'Flags name differences, missing documents and invalid coverage dates. Does not prove fraud or verify identity.',
                      ],
                      [
                        'TRID, fair lending & HMDA',
                        'Not assessed. No disclosure-timing, discrimination or reporting tests.',
                      ],
                      [
                        'AML, servicing & licensing',
                        'Not assessed. No screening, servicing or license checks.',
                      ],
                      [
                        'Data handling',
                        'Processes PDFs in the browser and saves this workspace on this device. Optional AI sends selected extracted text to OpenAI after an explicit request.',
                      ],
                    ].map(([a, b]) => (
                      <TableRow key={a}>
                        <TableCell className="scope-area">{a}</TableCell>
                        <TableCell>{b}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <a
                  className="source-link"
                  href="https://www.consumerfinance.gov/compliance/compliance-resources/mortgage-resources/"
                  target="_blank"
                  rel="noreferrer"
                >
                  CFPB mortgage compliance resources <ExternalLink size={15} />
                </a>
              </section>
              <aside className="panel sources-panel">
                <div className="eyebrow">DEMONSTRATION SOURCES</div>
                <h2>
                  Fictional files.
                  <br />
                  Explicit limits.
                </h2>
                <article>
                  <span className="source-date">
                    FICTIONAL · GUIDELINE MATRIX · PAGE 2
                  </span>
                  <h3>Example Lender guideline matrix</h3>
                  <p>
                    Stands in for the product guideline a reviewer would keep
                    beside the loan file. It is reference evidence only and does
                    not drive any check.
                  </p>
                  <a
                    href="/samples/guideline-matrix-fictional.pdf#page=2"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open the sample matrix, page 2 <ArrowRight size={14} />
                  </a>
                </article>
                <div className="source-caveat">
                  <CircleAlert size={20} />
                  <p>
                    With a real file, a person must confirm the lender, product
                    and effective version. FileReady always leaves that step
                    open for human review.
                  </p>
                </div>
              </aside>
            </div>
            <section className="panel limits-panel">
              <div className="section-heading">
                <h2>
                  <Sparkles size={21} className="inline-icon" />
                  Optional AI extraction
                </h2>
                <span className={`status ${aiConfigured ? 'ready' : 'review'}`}>
                  {aiConfigured ? 'API configured' : 'API key not configured'}
                </span>
              </div>
              <p>
                The working demo uses local PDF extraction and explicit rules.
                With a server API key, the sparkle button beside a document
                sends that document’s extracted text to the OpenAI Responses API
                ({aiModel || 'configured model'}). AI returns structured field
                and condition suggestions with page citations. The server
                rejects citations that do not appear on the stated page.
                Suggestions are saved as advisory evidence; they never silently
                change the checklist or make a lending decision. A person must
                verify their meaning.
              </p>
              <p>
                To enable it, follow the included README. No API key is embedded
                in the browser or included with this project. Scans still
                require OCR. Do not describe the local-only demo as an AI model
                run.
              </p>
            </section>
            <section className="panel limits-panel">
              <h2>How this version reads a file</h2>
              <p>
                Text extraction preserves page references. Numbered approval
                conditions are interpreted by five bounded, transparent checks.
                Unsupported conditions and unstructured approval pages require
                manual review. Fields use explicit labels such as “Account
                holder,” “Statement start,” and “Monthly qualifying income.”
                Other layouts may need manual review. Scanned PDFs are not
                OCR-processed. Guidelines are reference evidence and are not
                automatically converted into policy rules.
              </p>
            </section>
          </TabsContent>
        </Tabs>
        <footer className="workspace-footer">
          <span>
            <FileCheck2 size={16} />
            FileReady · Independent portfolio prototype
          </span>
          <span>
            Review assistant · Engine {ENGINE_VERSION} · No automated loan
            decisions
          </span>
        </footer>
      </div>
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent className="evidence-sheet">
          <SheetHeader>
            <div className="eyebrow">02 / REVIEW → 03 / EVIDENCE</div>
            <SheetTitle>
              {selected?.title ?? evidenceDoc?.name ?? 'Document evidence'}
            </SheetTitle>
            <SheetDescription>
              {selected
                ? 'Inspect the source, then record your judgment.'
                : 'Original PDF and extracted page text.'}
            </SheetDescription>
          </SheetHeader>
          <div className="evidence-layout">
            <aside className="evidence-sidebar">
              {selected && (
                <>
                  <Badge status={selected.status} />
                  <p className="finding-explanation">{selected.explanation}</p>
                  <div className="condition-source">
                    <strong>Condition</strong>
                    <p>{selected.condition}</p>
                    <strong>Rule basis</strong>
                    <p>{selected.rule}</p>
                  </div>
                  <h3>Evidence references</h3>
                  <div className="evidence-links">
                    {selected.evidence.map((e, i) => (
                      <button
                        key={`${e.docId}-${e.page}-${i}`}
                        className={
                          evidence?.docId === e.docId &&
                          evidence?.page === e.page
                            ? 'active'
                            : ''
                        }
                        onClick={() => setEvidence(e)}
                      >
                        <FileText size={16} />
                        <span>
                          {w.documents.find((d) => d.id === e.docId)?.name ??
                            'Source removed'}
                          <small>Page {e.page}</small>
                        </span>
                        <ChevronRight size={15} />
                      </button>
                    ))}
                  </div>
                  {!selected.evidence.length && (
                    <p className="muted">
                      No document is available to cite. Add the required input.
                    </p>
                  )}
                  <form
                    className="decision-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void saveDecision();
                    }}
                  >
                    <h3>Record human review</h3>
                    <label htmlFor="reviewer">Reviewer name</label>
                    <Input
                      id="reviewer"
                      value={reviewer}
                      maxLength={80}
                      onChange={(e) => setReviewer(e.target.value)}
                      placeholder="Your name"
                      required
                    />
                    <span className="field-label">Decision</span>
                    <Select
                      value={outcome}
                      onValueChange={(v) => {
                        if (v) setOutcome(v as 'accepted' | 'follow-up');
                      }}
                    >
                      <SelectTrigger aria-label="Reviewer decision">
                        <SelectValue>
                          {outcome === 'accepted'
                            ? 'Accept evidence for this review'
                            : 'Request follow-up'}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="follow-up">
                          Request follow-up
                        </SelectItem>
                        <SelectItem value="accepted">
                          Accept evidence for this review
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <label htmlFor="review-note">Reason / next action</label>
                    <Textarea
                      id="review-note"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      minLength={10}
                      maxLength={2000}
                      placeholder="Explain what you verified or what is needed…"
                      required
                    />
                    <Button type="submit" disabled={disabled || stale}>
                      Record decision
                    </Button>
                    <small>
                      Self-entered reviewer identity. Acceptance does not clear
                      a loan condition.
                    </small>
                    {w.decisions
                      .filter(
                        (d) =>
                          d.findingId === selected.id && d.runId === w.runId,
                      )
                      .map((d, i) => (
                        <p className="decision-record" key={i}>
                          <strong>
                            {d.reviewer}: {d.outcome}
                          </strong>
                          <br />
                          {d.note}
                          <small>{new Date(d.at).toLocaleString()}</small>
                        </p>
                      ))}
                  </form>
                </>
              )}
              {!selected && evidenceDoc && (
                <div className="condition-source">
                  <strong>Document identity</strong>
                  <p>{evidenceDoc.name}</p>
                  <strong>SHA-256</strong>
                  <p className="hash">{evidenceDoc.hash}</p>
                  <p>
                    {roleLabels[evidenceDoc.role]} · {evidenceDoc.pages.length}{' '}
                    pages
                  </p>
                </div>
              )}
              {evidenceDoc &&
                (w.aiExtractions ?? [])
                  .filter(
                    (a) =>
                      a.docId === evidenceDoc.id &&
                      a.documentHash === evidenceDoc.hash,
                  )
                  .slice(-1)
                  .map((a) => (
                    <div className="ai-results" key={a.at}>
                      <h3>
                        <Sparkles size={16} />
                        AI suggestions
                      </h3>
                      <small>{a.model} · Unverified interpretation</small>
                      <p>{a.result.notes}</p>
                      {a.result.suggestions.map((s, i) => (
                        <button
                          key={i}
                          onClick={() =>
                            setEvidence({
                              docId: evidenceDoc.id,
                              page: s.page,
                              quote: s.quote,
                            })
                          }
                        >
                          <strong>{s.kind.replaceAll('_', ' ')}</strong>
                          <span>{s.value}</span>
                          <small>Inspect citation · Page {s.page}</small>
                        </button>
                      ))}
                    </div>
                  ))}
            </aside>
            <section className="evidence-viewer">
              {evidenceDoc && evidence ? (
                <>
                  <div className="pdf-toolbar">
                    <span>{evidenceDoc.name}</span>
                    <div className="button-row">
                      <Button
                        size="icon"
                        variant="outline"
                        aria-label="Previous page"
                        disabled={evidence.page <= 1}
                        onClick={() =>
                          setEvidence({
                            ...evidence,
                            page: evidence.page - 1,
                            quote: '',
                          })
                        }
                      >
                        <ChevronLeft size={16} />
                      </Button>
                      <span>
                        {evidence.page} / {evidenceDoc.pages.length || '?'}
                      </span>
                      <Button
                        size="icon"
                        variant="outline"
                        aria-label="Next page"
                        disabled={evidence.page >= evidenceDoc.pages.length}
                        onClick={() =>
                          setEvidence({
                            ...evidence,
                            page: evidence.page + 1,
                            quote: '',
                          })
                        }
                      >
                        <ChevronRight size={16} />
                      </Button>
                      <Button
                        size="icon"
                        variant="outline"
                        aria-label="Download source PDF"
                        onClick={() =>
                          downloadBlob(
                            new Blob([new Uint8Array(evidenceDoc.bytes)], {
                              type: 'application/pdf',
                            }),
                            evidenceDoc.name,
                          )
                        }
                      >
                        <Download size={16} />
                      </Button>
                    </div>
                  </div>
                  {evidence.quote && (
                    <div className="evidence-quote">
                      <span className="eyebrow">
                        CITED TEXT / PAGE {evidence.page}
                      </span>
                      <p>{evidence.quote}</p>
                    </div>
                  )}
                  <PdfPage
                    key={`${evidenceDoc?.id}-${evidence?.page}`}
                    doc={evidenceDoc}
                    page={evidence.page}
                  />
                  <details className="extracted-text">
                    <summary>Inspect full extracted page text</summary>
                    <pre>
                      {evidenceDoc.pages.find((p) => p.number === evidence.page)
                        ?.text || 'No reliable text extracted.'}
                    </pre>
                  </details>
                </>
              ) : (
                <div className="empty-review">
                  <FileText size={36} />
                  <p>Select a source reference to inspect its PDF page.</p>
                </div>
              )}
            </section>
          </div>
        </SheetContent>
      </Sheet>
      <AlertDialog
        open={!!aiTarget}
        onOpenChange={(open) => {
          if (!open) setAiTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Extract this document with AI?</AlertDialogTitle>
            <AlertDialogDescription>
              The extracted text of {aiTarget?.name} will be sent through the
              server to OpenAI. The original PDF remains on this device.
              Suggestions require human verification and do not change review
              statuses. API usage may incur charges.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep local</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const doc = aiTarget;
                setAiTarget(null);
                if (doc) void extractWithAI(doc);
              }}
            >
              Send text for AI extraction
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={reset} onOpenChange={setReset}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Start a new file?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the current documents, findings and history from this
              device. Export the review package first if you want to retain a
              copy.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep current file</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                void action('Clearing local workspace', async () => {
                  const next = emptyWorkspace();
                  await commit(next);
                  setIntegrity(true);
                  setDate(next.asOf);
                  setTab('upload');
                  setReset(false);
                  setSheetOpen(false);
                  setNotice(
                    'Local workspace cleared. You can start a new file.',
                  );
                })
              }
            >
              Clear and start new file
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}
