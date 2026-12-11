import { extractText, getDocumentProxy } from 'unpdf';

export interface PdfExtraction {
  text: string;
  totalPages: number;
}

export async function extractPdfText(bytes: ArrayBuffer): Promise<PdfExtraction> {
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  try {
    const result = await extractText(pdf, { mergePages: true });
    return {
      text: result.text.trim(),
      totalPages: result.totalPages,
    };
  } finally {
    await pdf.loadingTask.destroy();
  }
}
