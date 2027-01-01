import { createCanvas, type Canvas } from '@napi-rs/canvas';
import { createWorker, type Worker } from 'tesseract.js';
import type { OcrPageResult } from '../../types/ocr.ts';
import { AppError } from '../utils/errors.ts';
import { sanitizeExtractedText } from '../utils/ocrMasking.ts';

export const OCR_ENGINE_NAME = 'Tesseract.js + PDF.js';
export const OCR_ENGINE_VERSION = 'tesseract.js/7 + pdfjs-dist/6';

const DEFAULT_MAX_PAGES = 15;
const MIN_DIGITAL_CHARS_PER_PAGE = 25;
const MAX_PAGE_TEXT_CHARS = 8000;
const MAX_TOTAL_TEXT_CHARS = 50000;
const MAX_RENDER_DIMENSION = 2200;

export interface OcrEngineRunResult {
  engineName: string;
  engineVersion: string;
  totalPageCount: number;
  processedPageCount: number;
  truncatedPages: boolean;
  pages: OcrPageResult[];
  combinedText: string;
  averageConfidence: number; // 0-100
}

// Serialize Tesseract WASM calls inside one lazily initialized worker to avoid runaway CPU/RAM.
let workerPromise: Promise<Worker> | null = null;
let workerQueue: Promise<void> = Promise.resolve();

async function getOcrWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = createWorker('eng', 1, {
      logger: () => {
        // Silence noisy progress output so extracted content never leaks into logs.
      },
      errorHandler: () => {
        // Handled via the rejected recognize() promise so corrupt images never crash the server.
      },
    }).catch((err) => {
      workerPromise = null;
      throw err;
    });
  }
  return workerPromise;
}

function hasValidImageHeader(buffer: Buffer, mimeType: 'image/jpeg' | 'image/png'): boolean {
  if (buffer.length < 16) return false;
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
}

async function runImageOcrSerialized(imageBuffer: Buffer): Promise<{ text: string; confidence: number }> {
  let result: { text: string; confidence: number } = { text: '', confidence: 0 };
  let capturedError: unknown = null;

  const task = workerQueue.then(async () => {
    try {
      const worker = await getOcrWorker();
      const { data } = await worker.recognize(imageBuffer);
      result = {
        text: sanitizeExtractedText(data.text ?? '', MAX_PAGE_TEXT_CHARS),
        confidence: Math.max(0, Math.min(100, Math.round(data.confidence ?? 0))),
      };
    } catch (err) {
      capturedError = err;
    }
  });

  workerQueue = task;
  await task;

  if (capturedError) {
    throw capturedError;
  }
  return result;
}

class NodeCanvasFactory {
  create(width: number, height: number): { canvas: Canvas; context: ReturnType<Canvas['getContext']> } {
    const safeW = Math.max(1, Math.min(MAX_RENDER_DIMENSION, Math.ceil(width)));
    const safeH = Math.max(1, Math.min(MAX_RENDER_DIMENSION, Math.ceil(height)));
    const canvas = createCanvas(safeW, safeH);
    const context = canvas.getContext('2d');
    return { canvas, context };
  }

  reset(canvasAndContext: { canvas: Canvas; context: unknown }, width: number, height: number) {
    canvasAndContext.canvas.width = Math.max(1, Math.min(MAX_RENDER_DIMENSION, Math.ceil(width)));
    canvasAndContext.canvas.height = Math.max(1, Math.min(MAX_RENDER_DIMENSION, Math.ceil(height)));
  }

  destroy(canvasAndContext: { canvas: Canvas; context: unknown }) {
    canvasAndContext.canvas.width = 0;
    canvasAndContext.canvas.height = 0;
  }
}

async function processImageDocument(
  buffer: Buffer,
  mimeType: 'image/jpeg' | 'image/png'
): Promise<OcrEngineRunResult> {
  if (!hasValidImageHeader(buffer, mimeType)) {
    throw new AppError(
      'Image OCR failed. The uploaded file does not contain a valid PNG or JPEG header.',
      422,
      'OCR_CORRUPT_IMAGE'
    );
  }
  try {
    const ocr = await runImageOcrSerialized(buffer);
    const page: OcrPageResult = {
      pageNumber: 1,
      method: 'ocr',
      text: ocr.text,
      charCount: ocr.text.length,
      confidence: ocr.confidence,
      warnings: ocr.text.length < 10 ? ['Little or no readable text detected in image.'] : [],
    };
    return {
      engineName: 'Tesseract.js',
      engineVersion: OCR_ENGINE_VERSION,
      totalPageCount: 1,
      processedPageCount: 1,
      truncatedPages: false,
      pages: [page],
      combinedText: ocr.text,
      averageConfidence: ocr.confidence,
    };
  } catch {
    throw new AppError(
      'Image OCR failed. The image may be corrupted, unreadable, or unsupported.',
      422,
      'OCR_ENGINE_FAILED'
    );
  }
}

async function processPdfDocument(buffer: Buffer, maxPages: number): Promise<OcrEngineRunResult> {
  let pdfjs: typeof import('pdfjs-dist/legacy/build/pdf.mjs');
  try {
    pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  } catch {
    throw new AppError('PDF parser is unavailable in the server runtime.', 503, 'OCR_ENGINE_UNAVAILABLE');
  }

  let loadingTask: ReturnType<typeof pdfjs.getDocument>;
  let doc: Awaited<ReturnType<typeof pdfjs.getDocument>['promise']>;
  try {
    loadingTask = pdfjs.getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: true,
      disableFontFace: true,
      verbosity: 0,
    });
    doc = await loadingTask.promise;
  } catch {
    throw new AppError(
      'Unable to parse PDF file. The document may be corrupted, encrypted, or password-protected.',
      422,
      'OCR_CORRUPT_PDF'
    );
  }

  const totalPageCount = doc.numPages;
  const pagesToProcess = Math.min(totalPageCount, Math.max(1, maxPages));
  const truncatedPages = totalPageCount > pagesToProcess;
  const pages: OcrPageResult[] = [];
  const canvasFactory = new NodeCanvasFactory();

  try {
    for (let pageNum = 1; pageNum <= pagesToProcess; pageNum += 1) {
      const page = await doc.getPage(pageNum);
      const warnings: string[] = [];

      // Step 1: Extract embedded digital text directly first (fast & high accuracy).
      let embeddedText = '';
      try {
        const textContent = await page.getTextContent();
        const lines: string[] = [];
        let currentLine = '';
        let lastY: number | null = null;
        for (const item of textContent.items as Array<{ str?: string; transform?: number[]; hasEOL?: boolean }>) {
          const str = typeof item.str === 'string' ? item.str : '';
          const y = Array.isArray(item.transform) ? Math.round(item.transform[5]) : null;
          if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
            if (currentLine.trim()) lines.push(currentLine.trim());
            currentLine = str;
          } else {
            currentLine += currentLine && str && !currentLine.endsWith(' ') && !str.startsWith(' ') ? ` ${str}` : str;
          }
          if (item.hasEOL) {
            if (currentLine.trim()) lines.push(currentLine.trim());
            currentLine = '';
            lastY = null;
          } else if (y !== null) {
            lastY = y;
          }
        }
        if (currentLine.trim()) lines.push(currentLine.trim());
        embeddedText = sanitizeExtractedText(lines.join('\n'), MAX_PAGE_TEXT_CHARS);
      } catch {
        warnings.push('Embedded text extraction failed for this page; attempting OCR fallback.');
      }

      if (embeddedText.length >= MIN_DIGITAL_CHARS_PER_PAGE) {
        pages.push({
          pageNumber: pageNum,
          method: 'digital_text',
          text: embeddedText,
          charCount: embeddedText.length,
          confidence: 95,
          warnings,
        });
        continue;
      }

      // Step 2: Scanned/sparse page → render to PNG in memory and run Tesseract OCR.
      try {
        const baseViewport = page.getViewport({ scale: 1.0 });
        const maxSide = Math.max(baseViewport.width, baseViewport.height, 1);
        const scale = Math.min(2.0, MAX_RENDER_DIMENSION / maxSide);
        const viewport = page.getViewport({ scale });
        const canvasAndContext = canvasFactory.create(viewport.width, viewport.height);

        // Fill crisp white background before rendering PDF page for better OCR accuracy.
        canvasAndContext.context.fillStyle = '#FFFFFF';
        canvasAndContext.context.fillRect(0, 0, canvasAndContext.canvas.width, canvasAndContext.canvas.height);

        type RenderParams = Parameters<typeof page.render>[0];
        await page.render({
          canvas: canvasAndContext.canvas as unknown as RenderParams['canvas'],
          viewport,
        }).promise;

        const pngBuffer = canvasAndContext.canvas.toBuffer('image/png');
        canvasFactory.destroy(canvasAndContext);

        const ocr = await runImageOcrSerialized(pngBuffer);
        if (ocr.text.length < 10) {
          warnings.push('Little or no readable text detected on scanned page.');
        }
        pages.push({
          pageNumber: pageNum,
          method: 'ocr',
          text: ocr.text,
          charCount: ocr.text.length,
          confidence: ocr.confidence,
          warnings,
        });
      } catch {
        warnings.push('Scanned page rendering or OCR failed for this page.');
        pages.push({
          pageNumber: pageNum,
          method: 'ocr',
          text: embeddedText,
          charCount: embeddedText.length,
          confidence: embeddedText.length > 0 ? 50 : 0,
          warnings,
        });
      }
    }
  } finally {
    await loadingTask.destroy().catch(() => {});
  }

  const combinedRaw = pages
    .map((p) => `--- Page ${p.pageNumber} ---\n${p.text}`)
    .join('\n\n');
  const combinedText = sanitizeExtractedText(combinedRaw, MAX_TOTAL_TEXT_CHARS);

  const avgConfidence =
    pages.length === 0
      ? 0
      : Math.round(pages.reduce((sum, p) => sum + p.confidence, 0) / pages.length);

  // If every single page failed to yield any text and had warnings, fail honestly.
  const totalChars = pages.reduce((sum, p) => sum + p.charCount, 0);
  if (totalChars === 0 && pages.some((p) => p.warnings.length > 0)) {
    throw new AppError(
      'Unable to extract readable text from this PDF. Please upload a clearer scan or unencrypted PDF.',
      422,
      'OCR_EMPTY_RESULT'
    );
  }

  return {
    engineName: pages.some((p) => p.method === 'ocr')
      ? OCR_ENGINE_NAME
      : 'PDF.js (Digital Text)',
    engineVersion: OCR_ENGINE_VERSION,
    totalPageCount,
    processedPageCount: pagesToProcess,
    truncatedPages,
    pages,
    combinedText,
    averageConfidence: avgConfidence,
  };
}

export async function runDocumentOcrEngine(params: {
  buffer: Buffer;
  mimeType: 'application/pdf' | 'image/jpeg' | 'image/png';
  maxPages?: number;
  timeoutMs?: number;
}): Promise<OcrEngineRunResult> {
  const maxPages = Math.max(1, Math.min(30, params.maxPages ?? DEFAULT_MAX_PAGES));
  const timeoutMs = Math.max(15000, Math.min(180000, params.timeoutMs ?? 90000));

  const work =
    params.mimeType === 'application/pdf'
      ? processPdfDocument(params.buffer, maxPages)
      : processImageDocument(params.buffer, params.mimeType);

  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(
        new AppError(
          'OCR processing timed out. Try uploading a smaller or fewer-page document.',
          504,
          'OCR_TIMEOUT'
        )
      );
    }, timeoutMs);
  });

  try {
    return await Promise.race([work, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
