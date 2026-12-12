import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { AlignCenter, AlignLeft, AlignRight, Bold, Download, FilePlus2, FileText, Italic, List, ListOrdered, Loader2, Underline } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { errMsg, hrApi } from '@/lib/hrApi';
import { buildLetterPdf, downloadBlob, uploadLetterPdf } from '@/lib/letterPdf';
import { saveSignatory, type Signatory } from '@/lib/letterTemplates';
import { LetterPages, type LetterPageItem } from './Letterhead';

export function Field({ label, required, hint, children, className }: { label: string; required?: boolean; hint?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('space-y-1', className)}>
      <Label className="text-xs font-medium text-slate-600">
        {label} {required && <span className="text-red-500">*</span>}
      </Label>
      {children}
      {hint && <p className="text-[11px] text-slate-500">{hint}</p>}
    </div>
  );
}

export function SignatoryFields({ value, onChange }: { value: Signatory; onChange: (s: Signatory) => void }) {
  const set = (k: keyof Signatory, v: string) => {
    const next = { ...value, [k]: v };
    onChange(next);
    saveSignatory(next);
  };
  return (
    <>
      <Field label="Signed by (name)">
        <Input className="h-9" value={value.name} onChange={(e) => set('name', e.target.value)} placeholder="Authorised Signatory" />
      </Field>
      <Field label="Signatory designation">
        <Input className="h-9" value={value.title} onChange={(e) => set('title', e.target.value)} placeholder="Human Resources" />
      </Field>
      <Field label="Company name in the letter">
        <Input className="h-9" value={value.company ?? 'Upskillab'} onChange={(e) => set('company', e.target.value)} placeholder="Upskillab" />
      </Field>
    </>
  );
}

/** Reserve the next reference number once per prepared letter. */
export async function reserveNumber(type: 'offer' | 'promotion' | 'relieving') {
  const r: any = await hrApi.post('/letters/number', { type });
  return String(r?.number || '');
}

/**
 * Editable letterhead preview + "Generate PDF". `onGenerated` receives the
 * uploaded PDF url (save it to the backend there).
 */
export function LetterComposer({
  pages,
  fileName,
  generateLabel,
  onGenerated,
  disabled,
}: {
  pages: string[];
  fileName: string;
  generateLabel: string;
  onGenerated: (fileUrl: string, blob: Blob) => Promise<void>;
  disabled?: boolean;
}) {
  const refs = useRef<Record<number, HTMLDivElement | null>>({});
  const nextId = useRef(1);
  const toItems = (list: string[]): LetterPageItem[] => list.map((html) => ({ id: nextId.current++, html }));
  const [items, setItems] = useState<LetterPageItem[]>(() => toItems(pages));
  // New template text (e.g. "Refresh letter") replaces the pages; edits until then live in the page DOM.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setItems(toItems(pages));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [anyFull, setAnyFull] = useState(false);
  const onFull = useCallback((v: boolean) => setAnyFull(v), []);
  const pageEls = () => items.map((p) => refs.current[p.id] || null);

  const addPage = () => setItems((xs) => [...xs, { id: nextId.current++, html: '<div class="dense"><p><br></p></div>' }]);
  const removePage = (id: number) => {
    if (!confirm('Remove this page from the letter?')) return;
    setItems((xs) => xs.filter((p) => p.id !== id));
  };
  // Formatting for the text being edited (same tools as the letterhead app).
  const cmd = (name: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    document.execCommand(name, false);
  };

  // Each step reports its own failure so the real reason is visible.
  const generate = async () => {
    setBusy(true);
    let step = 'building the PDF';
    try {
      setProgress('Building PDF…');
      const blob = await buildLetterPdf(pageEls());
      step = 'uploading the PDF';
      const url = await uploadLetterPdf(blob, fileName, ({ attempt, percent }) =>
        setProgress(`Uploading ${percent}%${attempt > 1 ? ` (retry ${attempt - 1})` : ''}`),
      );
      step = 'saving the letter';
      setProgress('Saving…');
      await onGenerated(url, blob);
    } catch (e: any) {
      const reason = errMsg(e, e?.message === 'Network Error' ? 'the server could not be reached' : 'unknown error');
      console.error(`Letter failed while ${step}:`, e);
      toast.error(`Failed while ${step}: ${reason}`, { duration: 10000 });
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  const preview = async () => {
    setBusy(true);
    try {
      downloadBlob(await buildLetterPdf(pageEls()), fileName);
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not build the PDF'));
    } finally {
      setBusy(false);
    }
  };

  const tool = 'inline-flex h-8 min-w-8 items-center justify-center rounded-md border border-slate-200 bg-white px-2 text-slate-700 hover:bg-slate-50';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2" role="toolbar" aria-label="Text formatting">
        <span className="mr-1 text-xs text-slate-500">Edit text:</span>
        <button type="button" className={tool} onMouseDown={cmd('bold')} title="Bold"><Bold className="h-3.5 w-3.5" /></button>
        <button type="button" className={tool} onMouseDown={cmd('italic')} title="Italic"><Italic className="h-3.5 w-3.5" /></button>
        <button type="button" className={tool} onMouseDown={cmd('underline')} title="Underline"><Underline className="h-3.5 w-3.5" /></button>
        <button type="button" className={tool} onMouseDown={cmd('insertUnorderedList')} title="Bullet list"><List className="h-3.5 w-3.5" /></button>
        <button type="button" className={tool} onMouseDown={cmd('insertOrderedList')} title="Numbered list"><ListOrdered className="h-3.5 w-3.5" /></button>
        <button type="button" className={tool} onMouseDown={cmd('justifyLeft')} title="Align left"><AlignLeft className="h-3.5 w-3.5" /></button>
        <button type="button" className={tool} onMouseDown={cmd('justifyCenter')} title="Center"><AlignCenter className="h-3.5 w-3.5" /></button>
        <button type="button" className={tool} onMouseDown={cmd('justifyRight')} title="Align right"><AlignRight className="h-3.5 w-3.5" /></button>
        <button type="button" className={`${tool} ml-auto gap-1 text-xs`} onClick={addPage} title="Add a blank page at the end"><FilePlus2 className="h-3.5 w-3.5" /> Add page</button>
      </div>
      <div className="max-h-[56vh] overflow-y-auto rounded-xl bg-[#eceae6] p-3 sm:p-5">
        <LetterPages pages={items} pageRefs={refs} onFullChange={onFull} onRemove={removePage} />
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {anyFull && <span className="mr-auto text-xs font-medium text-amber-700">A page is full – some text may be cut off.</span>}
        <Button variant="outline" onClick={preview} disabled={busy || disabled} className="rounded-lg">
          <Download className="mr-1.5 h-4 w-4" /> Download preview
        </Button>
        <Button onClick={generate} disabled={busy || disabled} className="rounded-lg bg-orange-500 text-white hover:bg-orange-600">
          {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <FileText className="mr-1.5 h-4 w-4" />}
          {busy && progress ? progress : generateLabel}
        </Button>
      </div>
    </div>
  );
}

export function PdfLink({ url, label = 'View PDF' }: { url?: string | null; label?: string }) {
  if (!url) return null;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-md bg-orange-50 px-2 py-1 text-xs font-medium text-orange-700 hover:underline">
      <FileText className="h-3.5 w-3.5" /> {label}
    </a>
  );
}
