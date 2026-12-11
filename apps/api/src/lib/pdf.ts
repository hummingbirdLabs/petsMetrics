import { extractText, getDocumentProxy } from 'unpdf';

export interface PdfExtraction {
  text: string;
  totalPages: number;
}

const PAGE_BATCH_SIZE = 4;

// Text extraction does not need font rendering or image decoding. Disabling
// those keeps pdf.js well below the Workers memory limit on large PDFs.
const PDF_OPTIONS = {
  useSystemFonts: false,
  disableFontFace: true,
  isEvalSupported: false,
  isOffscreenCanvasSupported: false,
  isImageDecoderSupported: false,
  disableAutoFetch: true,
  disableStream: true,
  verbosity: 0,
} as const;

export async function extractPdfText(bytes: ArrayBuffer): Promise<PdfExtraction> {
  const pdf = await getDocumentProxy(new Uint8Array(bytes), PDF_OPTIONS);
  try {
    const totalPages = pdf.numPages;
    if (totalPages === 0) return { text: '', totalPages: 0 };

    const pages: string[] = [];

    for (let start = 1; start <= totalPages; start += PAGE_BATCH_SIZE) {
      const batch: number[] = [];
      for (let page = start; page < start + PAGE_BATCH_SIZE && page <= totalPages; page += 1) {
        batch.push(page);
      }

      const result = await extractText(pdf, { pages: batch, mergePages: false });
      batch.forEach((page, index) => {
        const text = result.text[index]?.trim() ?? '';
        pages.push(`[[PAGE:${page}]]\n${text}`);
      });
    }

    return {
      text: pages.join('\n\n').trim(),
      totalPages,
    };
  } finally {
    await pdf.loadingTask.destroy();
  }
}
