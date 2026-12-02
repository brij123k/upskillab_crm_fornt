import { forwardRef, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import logo from '@/assets/letterhead/logo.png';
import watermark from '@/assets/letterhead/watermark.png';
import iconPhone from '@/assets/letterhead/icon-phone.png';
import iconMail from '@/assets/letterhead/icon-mail.png';
import iconPin from '@/assets/letterhead/icon-pin.png';
import './letterhead.css';

// A4 at 96 dpi
export const PAGE_W = 794;
export const PAGE_H = 1123;

/** The Upskillab letterhead (same design as the upskillab-letterhead app). */
export const Letterhead = forwardRef<HTMLDivElement, { children: ReactNode }>(function Letterhead({ children }, ref) {
  return (
    <div className="lh-page" ref={ref}>
      <svg className="lh-band" width={PAGE_W} height={PAGE_H} viewBox={`0 0 ${PAGE_W} ${PAGE_H}`} aria-hidden="true">
        <polygon points="0,0 75.5,0 75.5,704.7 0,679.8" fill="#f86306" />
        <polygon points="0,686.2 56.3,704.4 56.3,1123 0,1123" fill="#111111" />
      </svg>
      <img className="lh-watermark" src={watermark} alt="" />
      <img className="lh-logo" src={logo} alt="Upskillab" />
      <img className="lh-icon" style={{ top: 25.6 }} src={iconPhone} alt="" />
      <img className="lh-icon" style={{ top: 64.9 }} src={iconMail} alt="" />
      <img className="lh-icon" style={{ top: 104.3 }} src={iconPin} alt="" />
      <div className="lh-contact" style={{ top: 27.5, lineHeight: '13.4px' }}>
        +91 931 942 6464<br />+91 931 942 7070
      </div>
      <div className="lh-contact" style={{ top: 67.6, lineHeight: '13.1px' }}>
        info@upskillab.com.<br />
        <a href="https://upskillab.com/" target="_blank" rel="noreferrer">https://upskillab.com/</a>
      </div>
      <div className="lh-contact" style={{ top: 105.1, lineHeight: '15px' }}>
        H/187, Sector 63, Noida<br />201301, Uttar Pradesh
      </div>
      <div className="lh-rule" />
      <div className="lh-body">{children}</div>
    </div>
  );
});

/** Scales an A4 sheet down to the available width (preview only; the PDF is always full size). */
export function Sheet({ children, maxWidth = PAGE_W }: { children: ReactNode; maxWidth?: number }) {
  const outer = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = outer.current?.parentElement;
    if (!el) return;
    const fit = () => setScale(Math.min(1, Math.max(0.3, (Math.min(el.clientWidth, maxWidth)) / PAGE_W)));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [maxWidth]);
  return (
    <div ref={outer} className="relative mx-auto bg-white shadow-[0_1px_2px_rgba(0,0,0,.18),0_10px_32px_rgba(0,0,0,.16)]" style={{ width: PAGE_W * scale, height: PAGE_H * scale }}>
      <div style={{ width: PAGE_W, height: PAGE_H, transform: `scale(${scale})`, transformOrigin: '0 0' }}>{children}</div>
    </div>
  );
}

/** One editable page: the DOM owns the text after the first render. */
function EditableBody({ html, editable, onChange }: { html: string; editable: boolean; onChange: (html: string, full: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    ref.current.innerHTML = html;
    onChange(ref.current.innerHTML, ref.current.scrollHeight > ref.current.clientHeight + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [html]);
  return (
    <div
      ref={ref}
      className="lh-editable"
      contentEditable={editable}
      suppressContentEditableWarning
      spellCheck={editable}
      onInput={() => ref.current && onChange(ref.current.innerHTML, ref.current.scrollHeight > ref.current.clientHeight + 1)}
    />
  );
}

export interface LetterPageItem {
  id: number;
  html: string;
}

/**
 * Letter pages on the letterhead, editable before the PDF is made.
 * `pageRefs` gets the page elements by page id (for buildLetterPdf()).
 */
export function LetterPages({
  pages,
  editable = true,
  pageRefs,
  onFullChange,
  onRemove,
}: {
  pages: LetterPageItem[];
  editable?: boolean;
  pageRefs: React.MutableRefObject<Record<number, HTMLDivElement | null>>;
  onFullChange?: (anyFull: boolean) => void;
  onRemove?: (id: number) => void;
}) {
  const [full, setFull] = useState<Record<number, boolean>>({});
  useEffect(() => {
    const ids = new Set(pages.map((p) => p.id));
    onFullChange?.(Object.entries(full).some(([id, v]) => v && ids.has(Number(id))));
  }, [full, pages, onFullChange]);
  return (
    <div className="space-y-5">
      {pages.map((p, i) => (
        <div key={p.id} className="space-y-1.5">
          <div className="flex items-center justify-between gap-3 text-xs text-slate-500">
            <span>Page {i + 1} of {pages.length}{editable ? ' · click the text to edit' : ''}</span>
            {full[p.id] && <span className="font-medium text-amber-700">This page is full – move the extra text to another page.</span>}
            {editable && onRemove && pages.length > 1 && (
              <button type="button" className="ml-auto text-slate-500 underline hover:text-red-600" onClick={() => onRemove(p.id)}>Remove page</button>
            )}
          </div>
          <Sheet>
            <Letterhead ref={(el) => (pageRefs.current[p.id] = el)}>
              <EditableBody html={p.html} editable={editable} onChange={(_, isFull) => setFull((f) => (f[p.id] === isFull ? f : { ...f, [p.id]: isFull }))} />
            </Letterhead>
          </Sheet>
        </div>
      ))}
    </div>
  );
}
