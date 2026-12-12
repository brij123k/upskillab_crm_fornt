import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { hrApi } from '@/lib/hrApi';
import { PAGE_H, PAGE_W } from '@/components/letters/Letterhead';

/**
 * Letterhead pages → A4 PDF. Each page is rendered as an image so the PDF
 * looks exactly like the screen (same approach as upskillab-letterhead/).
 */
// ~190 dpi and JPEG 0.8: sharp text, about half the size of the old 2.5 / 0.92
// PDFs, so uploads finish on slow connections.
const PDF_SCALE = 2;
const JPEG_QUALITY = 0.8;

async function renderPage(el: HTMLElement) {
  const host = document.createElement('div');
  host.style.cssText = `position:fixed;left:-10000px;top:0;width:${PAGE_W}px;height:${PAGE_H}px;`;
  const clone = el.cloneNode(true) as HTMLElement;
  clone.style.transform = 'none';
  clone.classList.add('is-exporting');
  clone.querySelectorAll('[contenteditable]').forEach((n) => n.removeAttribute('contenteditable'));
  host.appendChild(clone);
  document.body.appendChild(host);
  try {
    return await html2canvas(clone, {
      scale: PDF_SCALE,
      backgroundColor: '#ffffff',
      width: PAGE_W,
      height: PAGE_H,
      windowWidth: PAGE_W,
      useCORS: true,
    });
  } finally {
    host.remove();
  }
}

export async function buildLetterPdf(pages: (HTMLElement | null)[]): Promise<Blob> {
  const els = pages.filter(Boolean) as HTMLElement[];
  if (!els.length) throw new Error('Nothing to export');
  try {
    await (document as any).fonts?.ready;
  } catch {
    /* ignore */
  }
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
  for (let i = 0; i < els.length; i += 1) {
    const canvas = await renderPage(els[i]);
    if (i > 0) pdf.addPage('a4', 'portrait');
    pdf.addImage(canvas.toDataURL('image/jpeg', JPEG_QUALITY), 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
  }
  return pdf.output('blob');
}

export const safeFileName = (s: string) => s.replace(/[^A-Za-z0-9 _.-]/g, '-').replace(/\s+/g, '-').replace(/-+/g, '-');

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Human reason for a failed upload (shown to HR and logged in the console). */
export function uploadFailureReason(e: any): string {
  const status = e?.response?.status ?? e?.statusCode;
  const serverMsg = e?.response?.data?.message ?? (e?.statusCode ? e?.message : undefined);
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'your device is offline';
  if (e?.code === 'ECONNABORTED' || e?.code === 'ETIMEDOUT' || /timeout/i.test(e?.message || '')) return 'the internet is too slow – the upload timed out';
  if (status === 413) return 'the PDF is too large for the server';
  if (status && status >= 500) return `the server could not store the file${serverMsg ? ` (${serverMsg})` : ''}`;
  if (status) return String(serverMsg || `server answered ${status}`);
  if (e?.message === 'Network Error') return 'the connection to the server dropped (slow / unstable internet, or the server was restarting)';
  return e?.message || 'unknown error';
}

const retryable = (e: any) => {
  const status = e?.response?.status ?? e?.statusCode;
  return !status || status >= 500 || status === 408 || status === 429;
};

/**
 * Upload the PDF to S3 (HR upload endpoint, folder "letters"); returns its url.
 * Slow-connection safe: generous timeout sized to the file, up to 4 attempts
 * with back-off, and size / speed / reason logged for every attempt.
 */
export async function uploadLetterPdf(
  blob: Blob,
  fileName: string,
  onProgress?: (info: { attempt: number; percent: number }) => void,
): Promise<string> {
  const file = new File([blob], safeFileName(fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`), { type: 'application/pdf' });
  const kb = Math.round(file.size / 1024);
  // allow for ~10 KB/s plus 60 s, at most 10 minutes
  const timeout = Math.min(600_000, 60_000 + Math.ceil(file.size / 10_240) * 1000);
  const attempts = 4;
  let lastErr: any;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const started = performance.now();
    try {
      const res = await hrApi.upload(file, 'letters', {
        timeout,
        onProgress: (percent) => onProgress?.({ attempt, percent }),
      });
      if (!res?.url) throw new Error('Upload failed – the server returned no file link');
      const secs = (performance.now() - started) / 1000;
      console.info(`[letter upload] ok: ${kb} KB in ${secs.toFixed(1)} s (${Math.round(kb / Math.max(secs, 0.1))} KB/s), attempt ${attempt}`);
      return res.url;
    } catch (e: any) {
      lastErr = e;
      const secs = ((performance.now() - started) / 1000).toFixed(1);
      console.warn(`[letter upload] attempt ${attempt}/${attempts} failed after ${secs} s for ${kb} KB: ${uploadFailureReason(e)}`, e);
      if (attempt === attempts || !retryable(e)) break;
      await sleep(attempt * 3000);
    }
  }
  const err: any = new Error(`${uploadFailureReason(lastErr)} (PDF ${kb} KB, tried ${attempts}×)`);
  err.cause = lastErr;
  throw err;
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeFileName(fileName);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
