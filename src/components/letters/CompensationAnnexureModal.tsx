import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Download, Loader2, Printer } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { errMsg, hrApi } from '@/lib/hrApi';
import { buildLetterPdf, downloadBlob, safeFileName } from '@/lib/letterPdf';
import { compensationAnnexureHtml, loadSignatory, todayIso } from '@/lib/letterTemplates';
import { LetterPages, type LetterPageItem } from './Letterhead';

/**
 * Annexure I – compensation details of an employee's current approved salary
 * structure, on the letterhead. Download as PDF or print. The amounts come
 * from the server (salary rules); nothing is calculated here.
 */
export function CompensationAnnexureModal({
  open,
  onOpenChange,
  userId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  userId: string | null;
}) {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'pdf' | 'print' | null>(null);
  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({});

  useEffect(() => {
    if (!open || !userId) return;
    setData(null);
    setError('');
    hrApi
      .get(`/letters/annexure/${userId}`)
      .then(setData)
      .catch((e) => setError(errMsg(e, 'Could not load the salary details')));
  }, [open, userId]);

  const pages: LetterPageItem[] = useMemo(() => {
    if (!data?.salary) return [];
    const s = data.salary;
    return [
      {
        id: 1,
        html: compensationAnnexureHtml({
          employee: data.employee,
          designation: data.designation,
          joiningDate: data.employee?.dateOfJoining,
          annualCtc: Number(s.annualCtc) || 0,
          breakup: s.breakup || null,
          effectiveFrom: s.effectiveFrom ? String(s.effectiveFrom).slice(0, 10) : null,
          date: todayIso(),
          signature: 'both',
          signatory: loadSignatory(),
        }),
      },
    ];
  }, [data]);

  const fileName = `Annexure-I-Compensation-${safeFileName(data?.employee?.name || 'employee')}.pdf`;

  const makePdf = () => buildLetterPdf(pages.map((p) => pageRefs.current[p.id]));

  const download = async () => {
    setBusy('pdf');
    try {
      downloadBlob(await makePdf(), fileName);
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not create the PDF'));
    } finally {
      setBusy(null);
    }
  };

  const print = async () => {
    setBusy('print');
    try {
      const url = URL.createObjectURL(await makePdf());
      const w = window.open(url, '_blank');
      if (!w) {
        toast.error('Allow pop-ups to print, or use Download PDF');
        return;
      }
      // the browser's PDF viewer opens the print dialog once loaded
      w.addEventListener?.('load', () => setTimeout(() => w.print(), 300));
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not prepare the printout'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[94vh] overflow-y-auto rounded-2xl sm:max-w-[920px]">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold text-slate-800">
            Annexure I – Compensation details{data?.employee?.name ? `: ${data.employee.name}` : ''}
          </DialogTitle>
          <DialogDescription>Current approved salary structure on the Upskillab letterhead.</DialogDescription>
        </DialogHeader>

        {error ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">{error}</div>
        ) : !data ? (
          <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-orange-500" /></div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button variant="outline" className="rounded-lg" disabled={!!busy} onClick={print}>
                {busy === 'print' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Printer className="mr-2 h-4 w-4" />}
                Print
              </Button>
              <Button className="rounded-lg bg-orange-500 text-white hover:bg-orange-600" disabled={!!busy} onClick={download}>
                {busy === 'pdf' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
                Download PDF
              </Button>
            </div>
            <div className="overflow-x-auto rounded-xl bg-slate-100 p-3">
              <LetterPages pages={pages} editable={false} pageRefs={pageRefs} />
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
