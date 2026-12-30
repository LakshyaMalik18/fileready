import { sha256, type LoanDocument, type Role } from './engine.ts';
export async function readDocument(
  file: File,
  role: Role,
): Promise<LoanDocument> {
  if (file.size > 20 * 1024 * 1024)
    throw new Error(`${file.name}: maximum size is 20 MB.`);
  if (!/\.pdf$/i.test(file.name))
    throw new Error(`${file.name}: only PDF documents are supported.`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const doc: LoanDocument = {
    id: crypto.randomUUID(),
    name: file.name,
    role,
    bytes,
    hash: await sha256(bytes),
    pages: [],
  };
  try {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc =
      typeof window === 'undefined'
        ? new URL(
            '../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs',
            import.meta.url,
          ).href
        : '/pdf.worker.min.mjs';
    const task = pdfjs.getDocument({
      data: bytes.slice(),
      useSystemFonts: true,
    });
    const pdf = await task.promise;
    try {
      if (pdf.numPages > 100)
        throw new Error('Maximum 100 pages per document.');
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        let text = '',
          y: number | undefined;
        for (const item of content.items) {
          if (!('str' in item)) continue;
          const nextY = Math.round(item.transform[5]);
          if (
            y !== undefined &&
            Math.abs(y - nextY) > 3 &&
            !text.endsWith('\n')
          )
            text += '\n';
          text += item.str + (item.hasEOL ? '\n' : ' ');
          y = nextY;
        }
        doc.pages.push({
          number: i,
          text: text
            .split('\n')
            .map((l) => l.trim())
            .join('\n'),
        });
        page.cleanup();
      }
    } finally {
      await task.destroy();
    }
  } catch (e) {
    doc.error = e instanceof Error ? e.message : 'Unable to read PDF.';
  }
  return doc;
}
export async function renderPage(
  bytes: Uint8Array,
  pageNumber: number,
  canvas: HTMLCanvasElement,
) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc =
    typeof window === 'undefined'
      ? new URL(
          '../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs',
          import.meta.url,
        ).href
      : '/pdf.worker.min.mjs';
  const task = pdfjs.getDocument({ data: bytes.slice(), useSystemFonts: true });
  const pdf = await task.promise;
  try {
    const page = await pdf.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1.35 });
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvas, viewport }).promise;
  } finally {
    await task.destroy();
  }
}
