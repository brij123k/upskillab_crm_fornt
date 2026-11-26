import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Banknote, CheckCircle2, ChevronDown, ChevronRight, Clock, Gift, Loader2, PauseCircle, PencilLine, PlayCircle, RefreshCw, Search, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { KpiCard, KpiGrid } from '@/components/reports/ReportUI';
import { Empty, MonthSelect, PageHeader, Spinner, StatusPill, TableWrap, Td, Th } from '@/components/hr/HrUI';
import { downloadCsv, errMsg, fmtDate, hrApi, inr, lastMonthKey, monthLabel, todayKey, useHrAccess } from '@/lib/hrApi';
import { cn } from '@/lib/utils';
import { AdjustmentDialog, EntryBreakup } from './PayrollRunPage';

export function SalaryPaymentsPage() {
  const access = useHrAccess();
  const [month, setMonth] = useState(lastMonthKey());
  const [data, setData] = useState<any>({ run: null, entries: [], ready: false, totals: {} });
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [adjust, setAdjust] = useState<{ type: string; employee: string; title: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res: any = await hrApi.get(`/payroll/payments/${month}`);
      setData(res || { run: null, entries: [], ready: false, totals: {} });
      setSelected([]);
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not load salary payments'));
    } finally {
      setLoading(false);
    }
  }, [month]);
  useEffect(() => {
    if (access.loaded && access.payroll.managePayments) load();
  }, [load, access.loaded, access.payroll.managePayments]);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data.entries || []).filter(
      (e: any) => (filter === 'all' || (e.payment?.status || 'pending') === filter) && (!s || `${e.employee?.name} ${e.employee?.code}`.toLowerCase().includes(s)),
    );
  }, [data.entries, filter, q]);

  if (access.loaded && !access.payroll.managePayments) {
    return (
      <div className="p-1">
        <PageHeader icon={Wallet} title="Salary Payments" />
        <Empty text="You do not have access to salary payments." icon={Wallet} />
      </div>
    );
  }

  const t = data.totals || {};
  const selRows = rows.filter((e: any) => selected.includes(e._id));
  const selStatus = (s: string) => selRows.filter((e: any) => (e.payment?.status || 'pending') === s);
  const allSelected = rows.length > 0 && rows.every((e: any) => selected.includes(e._id));
  const toggle = (id: string) => setSelected((x) => (x.includes(id) ? x.filter((i) => i !== id) : [...x, id]));

  const call = async (kind: 'approve' | 'hold' | 'release') => {
    const ids = (kind === 'approve' ? selStatus('pending') : kind === 'hold' ? selRows.filter((e: any) => !['paid', 'on_hold'].includes(e.payment?.status)) : selStatus('on_hold')).map((e: any) => e._id);
    if (!ids.length) return toast.error('No selected salary can be changed this way');
    if (kind === 'approve' && !confirm(`Approve ${ids.length} salary payment(s)?`)) return;
    setBusy(kind);
    try {
      const res: any =
        kind === 'approve'
          ? await hrApi.post('/payroll/payments/approve', { entryIds: ids })
          : await hrApi.post('/payroll/payments/hold', { entryIds: ids, hold: kind === 'hold' });
      toast.success(`${res.updated} salary payment(s) ${kind === 'approve' ? 'approved' : kind === 'hold' ? 'put on hold' : 'released'}`);
      load();
    } catch (e: any) {
      toast.error(errMsg(e, 'Action failed'));
    } finally {
      setBusy(null);
    }
  };

  const exportCsv = () =>
    downloadCsv(
      `salary_payments_${month}.csv`,
      ['Employee', 'Emp ID', 'Bank', 'Account', 'IFSC', 'Paid days', 'Gross', 'Deductions', 'Net pay', 'Status', 'Paid on', 'Reference'],
      rows.map((e: any) => [
        e.employee?.name,
        e.employee?.code,
        e.employee?.bankName,
        e.employee?.accountMasked,
        e.employee?.ifsc,
        e.payableDays,
        e.grossEarnings,
        e.totalDeductions,
        e.payment?.amount ?? e.netPay,
        e.payment?.status || 'pending',
        e.payment?.paidAt ? fmtDate(e.payment.paidAt) : '',
        e.payment?.reference || '',
      ]),
    );

  return (
    <div className="space-y-6 p-1">
      <PageHeader
        icon={Wallet}
        title="Salary Payments"
        subtitle="Calculated salaries of the approved payroll. Approve (or change and approve), then mark paid. Add manual incentives here."
        actions={
          <>
            <MonthSelect value={month} onChange={setMonth} />
            {data.run && <StatusPill status={data.run.status} />}
            <Button variant="outline" size="sm" onClick={load} disabled={loading} className="h-9 rounded-xl">
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            </Button>
          </>
        }
      />

      {loading && !data.run ? (
        <Spinner />
      ) : !data.run ? (
        <Empty text={`Payroll for ${monthLabel(month)} has not been calculated yet (Payroll → Monthly calculation).`} icon={Wallet} />
      ) : (
        <>
          {!data.ready && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              The payroll for {monthLabel(month)} is <b>{data.run.status.replace('_', ' ')}</b>. Salaries can be approved and paid after the payroll is approved (Payroll → Payroll approvals). You can still add manual incentives now.
            </div>
          )}
          <KpiGrid cols={4}>
            <KpiCard icon={Clock} tone="amber" label="Pending approval" value={t.pending || 0} sub={inr(t.pendingAmount)} />
            <KpiCard icon={CheckCircle2} tone="blue" label="Approved – to pay" value={t.approved || 0} sub={inr(t.approvedAmount)} />
            <KpiCard icon={Banknote} tone="green" label="Paid" value={t.paid || 0} sub={inr(t.paidAmount)} />
            <KpiCard icon={PauseCircle} tone="rose" label="On hold" value={t.on_hold || 0} />
          </KpiGrid>

          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
              {['all', 'pending', 'approved', 'paid', 'on_hold'].map((s) => (
                <button key={s} onClick={() => setFilter(s)} className={cn('rounded-md px-3 py-1.5 text-xs font-semibold capitalize', filter === s ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-600')}>
                  {s.replace('_', ' ')}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-52">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search employee…" className="h-9 rounded-xl pl-8" />
            </div>
            <div className="ml-auto flex flex-wrap gap-2">
              <Button variant="outline" size="sm" className="h-9 rounded-xl" onClick={() => setAdjust({ type: 'incentive', employee: '', title: 'Add manual incentive' })} disabled={data.run.status === 'pending_approval'}>
                <Gift className="mr-1 h-4 w-4" /> Manual incentive
              </Button>
              <Button variant="outline" size="sm" className="h-9 rounded-xl" onClick={exportCsv} disabled={!rows.length}>Export</Button>
            </div>
          </div>

          {selected.length > 0 && data.ready && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-orange-200 bg-orange-50/60 px-3 py-2">
              <span className="text-sm font-medium text-orange-800">{selected.length} selected</span>
              <Button size="sm" className="h-8 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700" disabled={!!busy || !selStatus('pending').length} onClick={() => call('approve')}>
                {busy === 'approve' ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="mr-1 h-4 w-4" />} Approve ({selStatus('pending').length})
              </Button>
              <Button size="sm" className="h-8 rounded-lg bg-teal-600 text-white hover:bg-teal-700" disabled={!!busy || !selStatus('approved').length} onClick={() => setPayOpen(true)}>
                <Banknote className="mr-1 h-4 w-4" /> Mark paid ({selStatus('approved').length})
              </Button>
              <Button size="sm" variant="outline" className="h-8 rounded-lg" disabled={!!busy} onClick={() => call('hold')}><PauseCircle className="mr-1 h-4 w-4" /> Hold</Button>
              <Button size="sm" variant="outline" className="h-8 rounded-lg" disabled={!!busy || !selStatus('on_hold').length} onClick={() => call('release')}><PlayCircle className="mr-1 h-4 w-4" /> Release</Button>
              <Button size="sm" variant="ghost" className="h-8 rounded-lg" onClick={() => setSelected([])}>Clear</Button>
            </div>
          )}

          <TableWrap minWidth={1060}>
            <thead className="border-b border-slate-200 bg-slate-50">
              <tr>
                <Th className="w-8">{data.ready && <Checkbox checked={allSelected} onCheckedChange={() => setSelected(allSelected ? [] : rows.map((e: any) => e._id))} />}</Th>
                <Th className="w-6" />
                <Th>Employee</Th>
                <Th>Bank</Th>
                <Th right>Paid days</Th>
                <Th right>Gross</Th>
                <Th right>Deductions</Th>
                <Th right>Net pay</Th>
                <Th>Payment</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr><Td colSpan={10}><Empty text="No salaries" icon={Wallet} /></Td></tr>
              ) : (
                rows.map((e: any) => {
                  const st = e.payment?.status || 'pending';
                  return (
                    <Fragment key={e._id}>
                      <tr className={cn('border-b border-slate-100', selected.includes(e._id) && 'bg-orange-50/40')}>
                        <Td>{data.ready && <Checkbox checked={selected.includes(e._id)} onCheckedChange={() => toggle(e._id)} />}</Td>
                        <Td>
                          <button onClick={() => setOpen(open === e._id ? null : e._id)} className="text-slate-400 hover:text-slate-700">
                            {open === e._id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                          </button>
                        </Td>
                        <Td>
                          <p className="font-medium text-slate-900">{e.employee?.name}</p>
                          <p className="text-xs text-slate-500">{[e.employee?.code, e.employee?.department].filter(Boolean).join(' · ')}{e.reviewStatus === 'on_hold' ? ' · held in review' : ''}</p>
                        </Td>
                        <Td>
                          <p className="text-xs text-slate-700">{e.employee?.bankName || <span className="text-amber-600">No bank details</span>}</p>
                          <p className="text-xs text-slate-400">{e.employee?.accountMasked}</p>
                        </Td>
                        <Td right>{e.payableDays}/{e.daysInMonth}</Td>
                        <Td right>{inr(e.grossEarnings)}</Td>
                        <Td right className="text-red-600">{inr(e.totalDeductions)}</Td>
                        <Td right className="font-semibold text-emerald-700">{inr(e.payment?.amount ?? e.netPay)}</Td>
                        <Td>
                          <StatusPill status={st} />
                          {st === 'approved' && e.payment?.approvedBy?.name && <p className="mt-0.5 text-[11px] text-slate-500">by {e.payment.approvedBy.name}</p>}
                          {st === 'paid' && <p className="mt-0.5 text-[11px] text-slate-500">{fmtDate(e.payment.paidAt)} · {e.payment.mode}{e.payment.reference ? ` · ${e.payment.reference}` : ''}</p>}
                        </Td>
                        <Td right>
                          {st !== 'paid' && data.run.status !== 'pending_approval' && (
                            <Button size="sm" variant="ghost" className="h-8 rounded-lg text-orange-600" onClick={() => setAdjust({ type: 'incentive', employee: String(e.employeeId), title: `Change salary – ${e.employee?.name}` })}>
                              <PencilLine className="mr-1 h-4 w-4" /> Change
                            </Button>
                          )}
                        </Td>
                      </tr>
                      {open === e._id && (
                        <tr className="border-b border-slate-100"><td colSpan={10}><EntryBreakup entry={e} /></td></tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </TableWrap>
          <p className="text-xs text-slate-500">“Change” adds an incentive, bonus, arrear or a deduction to this month and recalculates the salary; an approved salary goes back to pending so it is approved again with the new amount.</p>
        </>
      )}

      <MarkPaidDialog open={payOpen} count={selStatus('approved').length} amount={selStatus('approved').reduce((s: number, e: any) => s + (e.payment?.amount ?? e.netPay), 0)} onClose={() => setPayOpen(false)} onSave={async (body) => {
        try {
          const res: any = await hrApi.post('/payroll/payments/paid', { entryIds: selStatus('approved').map((e: any) => e._id), ...body });
          toast.success(`${res.updated} salary payment(s) marked paid`);
          setPayOpen(false);
          load();
        } catch (e: any) {
          toast.error(errMsg(e, 'Could not mark paid'));
        }
      }} />
      {adjust && (
        <AdjustmentDialog
          open={!!adjust}
          month={month}
          defaultType={adjust.type}
          defaultEmployee={adjust.employee}
          title={adjust.title}
          endpoint="/payroll/payments/manual-incentive"
          onClose={() => setAdjust(null)}
          onDone={() => { setAdjust(null); load(); }}
        />
      )}
    </div>
  );
}

export default SalaryPaymentsPage;

function MarkPaidDialog({ open, count, amount, onClose, onSave }: { open: boolean; count: number; amount: number; onClose: () => void; onSave: (b: any) => Promise<void> }) {
  const [form, setForm] = useState({ mode: 'Bank transfer', reference: '', paidOn: todayKey() });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setForm({ mode: 'Bank transfer', reference: '', paidOn: todayKey() });
  }, [open]);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle>Mark {count} salaries as paid</DialogTitle>
          <DialogDescription>Total {inr(amount)}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Mode</Label>
              <Select value={form.mode} onValueChange={(v) => setForm({ ...form, mode: v })}>
                <SelectTrigger className="h-10"><SelectValue /></SelectTrigger>
                <SelectContent>{['Bank transfer', 'NEFT', 'IMPS', 'UPI', 'Cheque', 'Cash'].map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Paid on</Label>
              <Input type="date" className="h-10" value={form.paidOn} onChange={(e) => setForm({ ...form, paidOn: e.target.value })} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Batch reference / UTR</Label>
            <Input className="h-10" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} className="rounded-lg">Cancel</Button>
          <Button
            disabled={busy}
            className="rounded-lg bg-teal-600 text-white hover:bg-teal-700"
            onClick={async () => {
              setBusy(true);
              await onSave({ mode: form.mode, paidOn: form.paidOn, ...(form.reference.trim() ? { reference: form.reference.trim() } : {}) });
              setBusy(false);
            }}
          >
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Mark paid
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
