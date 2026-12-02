import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { hrApi } from '@/lib/hrApi';
import { PAGE_H, PAGE_W } from '@/components/letters/Letterhead';

/**
 * Letterhead pages → A4 PDF. Each page is rendered as an image so the PDF
 * looks exactly like the screen (same approach as upskillab-letterhead/).
 */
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
      scale: 2.5,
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
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
  }
  return pdf.output('blob');
}

export const safeFileName = (s: string) => s.replace(/[^A-Za-z0-9 _.-]/g, '-').replace(/\s+/g, '-').replace(/-+/g, '-');

/** Upload the PDF to S3 (HR upload endpoint, folder "letters"); returns its url. */
export async function uploadLetterPdf(blob: Blob, fileName: string): Promise<string> {
  const file = new File([blob], safeFileName(fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`), { type: 'application/pdf' });
  const res = await hrApi.upload(file, 'letters');
  if (!res?.url) throw new Error('Upload failed');
  return res.url;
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
