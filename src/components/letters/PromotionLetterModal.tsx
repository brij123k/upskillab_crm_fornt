import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { errMsg, hrApi } from '@/lib/hrApi';
import { loadSignatory, promotionLetterPages, relievingLetterPages, todayIso } from '@/lib/letterTemplates';
import { Field, LetterComposer, PdfLink, SignatoryFields, reserveNumber } from './LetterParts';

/** Promotion letter from the employees table. Saved to Employee Documents; optionally emailed. */
export function PromotionLetterModal({ open, onOpenChange, userId, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; userId: string | null; onDone?: () => void }) {
  const [data, setData] = useState<any>(null);
  const [pages, setPages] = useState<string[] | null>(null);
  const [number, setNumber] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ url: string; emailed: boolean } | null>(null);
  const [send, setSend] = useState(true);
  const [signatory, setSignatory] = useState(loadSignatory());
  const [form, setForm] = useState({ previousDesignation: '', newDesignation: '', effectiveDate: todayIso(), newAnnualCtc: '' });

  useEffect(() => {
    if (!open || !userId) return;
    setData(null);
    setPages(null);
    setNumber('');
    setDone(null);
    hrApi
      .get(`/letters/employee/${userId}`)
      .then((d: any) => {
        setData(d);
        setForm({ previousDesignation: d.employee?.designation || '', newDesignation: '', effectiveDate: todayIso(), newAnnualCtc: '' });
      })
      .catch((e) => {
        toast.error(errMsg(e, 'Could not load the employee'));
        onOpenChange(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, userId]);

  const prepare = async () => {
    if (!form.newDesignation.trim()) return toast.error('Enter the new designation');
    if (!form.effectiveDate) return toast.error('Choose the effective date');
    setBusy(true);
    try {
      const ref = number || (await reserveNumber('promotion'));
      setNumber(ref);
      setPages(
        promotionLetterPages({
          employee: data.employee,
          number: ref,
          date: todayIso(),
          previousDesignation: form.previousDesignation.trim(),
          newDesignation: form.newDesignation.trim(),
          effectiveDate: form.effectiveDate,
          newAnnualCtc: Number(form.newAnnualCtc) || undefined,
          signatory,
        }),
      );
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not prepare the letter'));
    } finally {
      setBusy(false);
    }
  };

  const save = async (fileUrl: string) => {
    const r: any = await hrApi.post(`/letters/promotion/${userId}`, {
      number,
      fileUrl,
      newDesignation: form.newDesignation.trim(),
      previousDesignation: form.previousDesignation.trim() || undefined,
      effectiveDate: form.effectiveDate,
      newAnnualCtc: Number(form.newAnnualCtc) || undefined,
      send,
    });
    setDone({ url: fileUrl, emailed: !!r?.emailSent });
    if (send && !r?.emailSent) toast.warning('Saved to Employee Documents, but the email could not be sent');
    else toast.success(send ? 'Promotion letter sent and saved to Employee Documents' : 'Promotion letter saved to Employee Documents');
    onDone?.();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[94vh] overflow-y-auto rounded-2xl sm:max-w-[920px]">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold text-slate-800">Promotion letter{data?.employee?.name ? `: ${data.employee.name}` : ''}</DialogTitle>
          <DialogDescription>Generated on the Upskillab letterhead and saved to the employee’s documents.</DialogDescription>
        </DialogHeader>
        {!data ? (
          <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-orange-500" /></div>
        ) : done ? (
          <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-5 text-sm text-emerald-900">
            <p className="flex items-center gap-2 font-semibold"><CheckCircle2 className="h-5 w-5" /> Promotion letter {done.emailed ? 'sent to the employee and ' : ''}saved to Employee Documents.</p>
            <PdfLink url={done.url} label="View promotion letter" />
            <div><Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button></div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-2">
              <Field label="Current designation">
                <Input className="h-9" value={form.previousDesignation} onChange={(e) => setForm((f) => ({ ...f, previousDesignation: e.target.value }))} />
              </Field>
              <Field label="New designation" required>
                <Input className="h-9" value={form.newDesignation} onChange={(e) => setForm((f) => ({ ...f, newDesignation: e.target.value }))} placeholder="e.g. Senior Business Development Executive" />
              </Field>
              <Field label="Effective from" required>
                <Input type="date" className="h-9" value={form.effectiveDate} onChange={(e) => setForm((f) => ({ ...f, effectiveDate: e.target.value }))} />
              </Field>
              <Field label="Revised annual CTC (₹) – optional" hint={data.salary ? `Current: ₹${Number(data.salary.annualCtc).toLocaleString('en-IN')}. Update the salary structure separately in Salary & CTC.` : undefined}>
                <Input type="number" min={0} className="h-9" value={form.newAnnualCtc} onChange={(e) => setForm((f) => ({ ...f, newAnnualCtc: e.target.value }))} />
              </Field>
              <SignatoryFields value={signatory} onChange={setSignatory} />
              <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
                <Checkbox checked={send} onCheckedChange={(v) => setSend(v === true)} /> Email the letter to {data.employee?.email}
              </label>
              <div className="sm:col-span-2">
                <Button onClick={prepare} disabled={busy} className="rounded-lg bg-slate-900 text-white hover:bg-slate-800">
                  {busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} {pages ? 'Refresh letter from these details' : 'Prepare promotion letter'}
                </Button>
              </div>
            </div>
            {pages && (
              <LetterComposer pages={pages} fileName={`Promotion-Letter-${data.employee?.name || ''}`} generateLabel={send ? 'Generate & send' : 'Generate & save'} onGenerated={save} />
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Relieving letter for an approved exit (Exit Management). */
export function RelievingLetterModal({ open, onOpenChange, exit, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; exit: any | null; onDone?: () => void }) {
  const employeeId = exit ? String(exit.employeeId?._id || exit.employeeId || '') : '';
  const [data, setData] = useState<any>(null);
  const [pages, setPages] = useState<string[] | null>(null);
  const [number, setNumber] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ url: string; emailed: boolean } | null>(null);
  const [send, setSend] = useState(true);
  const [signatory, setSignatory] = useState(loadSignatory());
  const [form, setForm] = useState({ designation: '', department: '', dateOfJoining: '', lastWorkingDay: '', resignationDate: '' });

  const iso = (d?: string | Date | null) => (d ? new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) : '');

  useEffect(() => {
    if (!open || !exit || !employeeId) return;
    setData(null);
    setPages(null);
    setNumber('');
    setDone(null);
    hrApi
      .get(`/letters/employee/${employeeId}`)
      .then((d: any) => {
        setData(d);
        setForm({
          designation: d.employee?.designation || '',
          department: d.employee?.department || '',
          dateOfJoining: d.employee?.dateOfJoining ? String(d.employee.dateOfJoining).slice(0, 10) : '',
          lastWorkingDay: iso(exit.lastWorkingDay || exit.requestedLastWorkingDay),
          resignationDate: iso(exit.decisionAt),
        });
      })
      .catch((e) => {
        toast.error(errMsg(e, 'Could not load the employee'));
        onOpenChange(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, exit?._id]);

  const prepare = async () => {
    if (!form.lastWorkingDay) return toast.error('Choose the last working day');
    setBusy(true);
    try {
      const ref = number || exit?.relievingLetter?.number || (await reserveNumber('relieving'));
      setNumber(ref);
      setPages(
        relievingLetterPages({
          employee: { ...data.employee, designation: form.designation.trim(), department: form.department.trim(), dateOfJoining: form.dateOfJoining || null },
          number: ref,
          date: todayIso(),
          lastWorkingDay: form.lastWorkingDay,
          resignationDate: form.resignationDate || undefined,
          signatory,
        }),
      );
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not prepare the letter'));
    } finally {
      setBusy(false);
    }
  };

  const save = async (fileUrl: string) => {
    const r: any = await hrApi.post(`/letters/relieving/${exit._id}`, { number, fileUrl, send });
    setDone({ url: fileUrl, emailed: !!r?.emailSent });
    if (send && !r?.emailSent) toast.warning('Saved, but the email could not be sent');
    else toast.success(send ? 'Relieving letter sent' : 'Relieving letter saved');
    onDone?.();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[94vh] overflow-y-auto rounded-2xl sm:max-w-[920px]">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold text-slate-800">Relieving letter{data?.employee?.name ? `: ${data.employee.name}` : ''}</DialogTitle>
          <DialogDescription>Generated on the Upskillab letterhead, saved to Employee Documents and shown on this exit.</DialogDescription>
        </DialogHeader>
        {!data ? (
          <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-orange-500" /></div>
        ) : done ? (
          <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-5 text-sm text-emerald-900">
            <p className="flex items-center gap-2 font-semibold"><CheckCircle2 className="h-5 w-5" /> Relieving letter {done.emailed ? 'sent and ' : ''}saved.</p>
            <PdfLink url={done.url} label="View relieving letter" />
            <div><Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button></div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-2">
              <Field label="Designation">
                <Input className="h-9" value={form.designation} onChange={(e) => setForm((f) => ({ ...f, designation: e.target.value }))} />
              </Field>
              <Field label="Department">
                <Input className="h-9" value={form.department} onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))} />
              </Field>
              <Field label="Date of joining">
                <Input type="date" className="h-9" value={form.dateOfJoining} onChange={(e) => setForm((f) => ({ ...f, dateOfJoining: e.target.value }))} />
              </Field>
              <Field label="Last working day" required>
                <Input type="date" className="h-9" value={form.lastWorkingDay} onChange={(e) => setForm((f) => ({ ...f, lastWorkingDay: e.target.value }))} />
              </Field>
              <Field label="Resignation accepted on">
                <Input type="date" className="h-9" value={form.resignationDate} onChange={(e) => setForm((f) => ({ ...f, resignationDate: e.target.value }))} />
              </Field>
              <div />
              <SignatoryFields value={signatory} onChange={setSignatory} />
              <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
                <Checkbox checked={send} onCheckedChange={(v) => setSend(v === true)} /> Email the letter to {data.employee?.email}
              </label>
              <div className="sm:col-span-2">
                <Button onClick={prepare} disabled={busy} className="rounded-lg bg-slate-900 text-white hover:bg-slate-800">
                  {busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} {pages ? 'Refresh letter from these details' : 'Prepare relieving letter'}
                </Button>
              </div>
            </div>
            {pages && (
              <LetterComposer pages={pages} fileName={`Relieving-Letter-${data.employee?.name || ''}`} generateLabel={send ? 'Generate & send' : 'Generate & save'} onGenerated={save} />
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
