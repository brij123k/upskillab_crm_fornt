import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Download, History, Loader2, Percent, RefreshCw, Search, TrendingUp, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { KpiCard, KpiGrid } from '@/components/reports/ReportUI';
import { Card, Empty, Spinner, StatusPill, TableWrap, Td, Th } from '@/components/hr/HrUI';
import { downloadCsv, errMsg, fmtDate, hrApi, inr, todayKey } from '@/lib/hrApi';
import { cn } from '@/lib/utils';

/**
 * Salary revision: every employee's salary as on a date, % increments (one or
 * many employees) and the full history of revisions (old → new, %, when).
 */
export function SalaryRevisionTab({ canManage, canApprove }: { canManage: boolean; canApprove: boolean }) {
  const [asOf, setAsOf] = useState(todayKey());
  const [status, setStatus] = useState('active');
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [incOpen, setIncOpen] = useState(false);
  const [historyKey, setHistoryKey] = useState(0);
  const [historyEmployee, setHistoryEmployee] = useState<{ id: string; name: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res: any = await hrApi.get('/payroll/employees', { status, asOf });
      setRows(Array.isArray(res) ? res : []);
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not load salaries'));
    } finally {
      setLoading(false);
    }
  }, [status, asOf]);
  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? rows.filter((r) => `${r.name} ${r.employeeId ?? ''} ${r.department ?? ''} ${r.role ?? ''}`.toLowerCase().includes(s)) : rows;
  }, [rows, q]);
  const withCtc = filtered.filter((r) => r.annualCtc);
  const allSel = withCtc.length > 0 && withCtc.every((r) => selected.includes(r._id));
  const selRows = rows.filter((r) => selected.includes(r._id));

  return (
    <div className="space-y-5">
      <KpiGrid cols={4}>
        <KpiCard icon={Users} tone="blue" label="Employees" value={filtered.length} sub={`as on ${fmtDate(asOf)}`} />
        <KpiCard icon={TrendingUp} tone="orange" label="Total annual CTC" value={inr(withCtc.reduce((s, r) => s + (r.annualCtc || 0), 0))} />
        <KpiCard icon={TrendingUp} tone="green" label="Monthly gross" value={inr(withCtc.reduce((s, r) => s + (r.grossMonthly || 0), 0))} />
        <KpiCard icon={Percent} tone="violet" label="Average CTC" value={inr(withCtc.length ? withCtc.reduce((s, r) => s + r.annualCtc, 0) / withCtc.length : 0)} />
      </KpiGrid>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="flex items-center gap-1.5">
          <Label className="text-xs text-slate-500">Salary as on</Label>
          <Input type="date" value={asOf} onChange={(e) => setAsOf(e.target.value || todayKey())} className="h-9 w-40 rounded-xl" />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="h-9 w-32 rounded-xl"><SelectValue /></SelectTrigger>
          <SelectContent>{['active', 'probation', 'inactive', 'all'].map((s) => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}</SelectContent>
        </Select>
        <div className="relative w-full sm:w-56">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" className="h-9 rounded-xl pl-8" />
        </div>
        <div className="ml-auto flex gap-2">
          <Button variant="outline" size="sm" onClick={load} disabled={loading} className="h-9 rounded-xl">{loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}</Button>
          {canManage && (
            <Button size="sm" disabled={!selected.length} onClick={() => setIncOpen(true)} className="h-9 rounded-xl bg-orange-500 text-white hover:bg-orange-600">
              <Percent className="mr-1 h-4 w-4" /> Increment {selected.length ? `(${selected.length})` : ''}
            </Button>
          )}
        </div>
      </div>

      <TableWrap minWidth={900}>
        <thead className="border-b border-slate-200 bg-slate-50">
          <tr>
            {canManage && <Th className="w-8"><Checkbox checked={allSel} onCheckedChange={() => setSelected(allSel ? [] : withCtc.map((r) => r._id))} /></Th>}
            <Th>Employee</Th>
            <Th>Department</Th>
            <Th right>Annual CTC</Th>
            <Th right>Monthly gross</Th>
            <Th right>Take-home</Th>
            <Th>Effective from</Th>
            <Th>Structure</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {loading && !rows.length ? (
            <tr><Td colSpan={9}><Spinner /></Td></tr>
          ) : filtered.length === 0 ? (
            <tr><Td colSpan={9}><Empty text="No employees" icon={Users} /></Td></tr>
          ) : (
            filtered.map((r) => (
              <tr key={r._id} className={cn('border-b border-slate-100', selected.includes(r._id) && 'bg-orange-50/40')}>
                {canManage && <Td><Checkbox disabled={!r.annualCtc} checked={selected.includes(r._id)} onCheckedChange={() => setSelected((x) => (x.includes(r._id) ? x.filter((i) => i !== r._id) : [...x, r._id]))} /></Td>}
                <Td><p className="font-medium text-slate-900">{r.name}</p><p className="text-xs text-slate-500">{[r.employeeId, r.role].filter(Boolean).join(' · ')}</p></Td>
                <Td>{r.department || '—'}</Td>
                <Td right className="font-semibold">{r.annualCtc ? inr(r.annualCtc) : <span className="text-xs font-normal text-amber-600">Not set</span>}</Td>
                <Td right>{r.grossMonthly ? inr(r.grossMonthly) : '—'}</Td>
                <Td right className="text-emerald-700">{r.netMonthly ? inr(r.netMonthly) : '—'}</Td>
                <Td>{fmtDate(r.effectiveFrom)}{r.pendingDrafts > 0 && <span className="ml-1.5 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">{r.pendingDrafts} draft</span>}</Td>
                <Td className="text-xs text-slate-500">{r.templateName || '—'}</Td>
                <Td right><Button size="sm" variant="ghost" className="h-8 rounded-lg text-orange-600" onClick={() => setHistoryEmployee({ id: r._id, name: r.name })}><History className="mr-1 h-4 w-4" /> History</Button></Td>
              </tr>
            ))
          )}
        </tbody>
      </TableWrap>

      <RevisionHistory key={historyKey} employee={historyEmployee} onClearEmployee={() => setHistoryEmployee(null)} />

      <IncrementDialog
        open={incOpen}
        employees={selRows}
        canApprove={canApprove}
        onClose={() => setIncOpen(false)}
        onDone={() => { setIncOpen(false); setSelected([]); load(); setHistoryKey((k) => k + 1); }}
      />
    </div>
  );
}

function IncrementDialog({ open, employees, canApprove, onClose, onDone }: { open: boolean; employees: any[]; canApprove: boolean; onClose: () => void; onDone: () => void }) {
  const [percent, setPercent] = useState('10');
  const [effectiveFrom, setEffectiveFrom] = useState(todayKey());
  const [reason, setReason] = useState('');
  const [approveNow, setApproveNow] = useState(canApprove);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setPercent('10');
      setEffectiveFrom(todayKey());
      setReason('');
      setApproveNow(canApprove);
    }
  }, [open, canApprove]);
  const pct = Number(percent);
  const totalOld = employees.reduce((s, e) => s + (e.annualCtc || 0), 0);
  const totalNew = employees.reduce((s, e) => s + Math.round((e.annualCtc || 0) * (1 + (pct || 0) / 100)), 0);

  const save = async () => {
    if (!Number.isFinite(pct) || pct === 0) return toast.error('Enter the increment %');
    setBusy(true);
    try {
      const res: any = await hrApi.post('/payroll/revisions/increment', {
        employeeIds: employees.map((e) => e._id),
        percent: pct,
        effectiveFrom,
        reason: reason.trim() || undefined,
        approveNow,
      });
      if (res.failed) {
        const first = res.results.find((r: any) => !r.ok);
        toast.warning(`${res.done} done, ${res.failed} failed${first ? ` – ${first.error}` : ''}`);
      } else {
        toast.success(`${res.done} salary revision(s) ${res.approved ? 'approved' : 'saved as draft – approve them in Employees & CTC'}`);
      }
      onDone();
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not create the increment'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[640px]">
        <DialogHeader>
          <DialogTitle>Salary increment – {employees.length} employee(s)</DialogTitle>
          <DialogDescription>The new CTC is the current CTC + the %, from the effective date. Each change is kept in the salary history.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1"><Label className="text-xs">Increment % *</Label><Input type="number" step="0.1" className="h-10" value={percent} onChange={(e) => setPercent(e.target.value)} /></div>
          <div className="space-y-1"><Label className="text-xs">Effective from *</Label><Input type="date" className="h-10" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} /></div>
          <div className="space-y-1"><Label className="text-xs">Reason</Label><Input className="h-10" value={reason} placeholder="Annual appraisal" onChange={(e) => setReason(e.target.value)} /></div>
        </div>
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50"><tr><Th>Employee</Th><Th right>Current CTC</Th><Th right>New CTC</Th><Th right>Change</Th></tr></thead>
            <tbody>
              {employees.map((e) => {
                const n = Math.round((e.annualCtc || 0) * (1 + (pct || 0) / 100));
                return (
                  <tr key={e._id} className="border-t border-slate-100">
                    <Td>{e.name}</Td>
                    <Td right>{inr(e.annualCtc)}</Td>
                    <Td right className="font-semibold">{inr(n)}</Td>
                    <Td right className={cn(n >= e.annualCtc ? 'text-emerald-600' : 'text-red-600')}>{n >= e.annualCtc ? '+' : ''}{inr(n - e.annualCtc)}</Td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="bg-orange-50/60 font-semibold"><tr className="border-t border-slate-200"><Td>Total (annual)</Td><Td right>{inr(totalOld)}</Td><Td right>{inr(totalNew)}</Td><Td right>{inr(totalNew - totalOld)}</Td></tr></tfoot>
          </table>
        </div>
        {canApprove ? (
          <label className="flex items-center gap-2 text-sm"><Checkbox checked={approveNow} onCheckedChange={(v) => setApproveNow(v === true)} /> Approve now (otherwise saved as drafts to approve later)</label>
        ) : (
          <p className="text-xs text-slate-500">Saved as drafts – a person with “Approve salary structures” permission approves them.</p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} className="rounded-lg">Cancel</Button>
          <Button onClick={save} disabled={busy} className="rounded-lg bg-orange-500 text-white hover:bg-orange-600">{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Apply increment</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RevisionHistory({ employee, onClearEmployee }: { employee: { id: string; name: string } | null; onClearEmployee: () => void }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('all');
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res: any = await hrApi.get('/payroll/revisions', { from, to, status, employeeId: employee?.id });
      setRows(Array.isArray(res) ? res : []);
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not load salary history'));
    } finally {
      setLoading(false);
    }
  }, [from, to, status, employee?.id]);
  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? rows.filter((r) => `${r.employeeId?.name} ${r.employeeId?.employeeId} ${r.reason || ''}`.toLowerCase().includes(s)) : rows;
  }, [rows, q]);

  const exportCsv = () =>
    downloadCsv(
      `salary_history_${todayKey()}.csv`,
      ['Employee', 'Emp ID', 'Effective from', 'Old annual CTC', 'New annual CTC', 'Change (₹)', 'Change %', 'New monthly gross', 'Reason', 'Status', 'Created by', 'Approved by', 'Approved on'],
      filtered.map((r) => [
        r.employeeId?.name, r.employeeId?.employeeId, fmtDate(r.effectiveFrom), r.oldAnnualCtc, r.newAnnualCtc, r.changeAmount, r.changePercent ?? '', r.newGrossMonthly ?? '',
        r.reason || '', r.status, r.createdBy?.name || '', r.approvedBy?.name || '', r.approvedAt ? fmtDate(r.approvedAt) : '',
      ]),
    );

  return (
    <Card
      title={<span className="flex items-center gap-1.5"><History className="h-4 w-4" /> Salary history {employee && <span className="font-normal text-slate-500">– {employee.name}</span>}</span>}
      subtitle="Every salary change with its effective date and increment %"
      actions={
        <>
          {employee && <Button size="sm" variant="ghost" className="h-8 rounded-lg" onClick={onClearEmployee}>Show all employees</Button>}
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-8 w-36 rounded-lg text-xs" title="Effective from" />
          <span className="text-xs text-slate-400">to</span>
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-8 w-36 rounded-lg text-xs" title="Effective to" />
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="h-8 w-32 rounded-lg text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>{['all', 'approved', 'pending', 'cancelled'].map((s) => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}</SelectContent>
          </Select>
          <div className="relative w-44"><Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" className="h-8 rounded-lg pl-8 text-xs" /></div>
          <Button size="sm" variant="outline" className="h-8 rounded-lg" onClick={exportCsv} disabled={!filtered.length}><Download className="mr-1 h-3.5 w-3.5" /> Export</Button>
        </>
      }
      bodyClassName="p-0"
    >
      {loading && !rows.length ? (
        <Spinner />
      ) : filtered.length === 0 ? (
        <Empty text="No salary changes in this period" icon={History} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-sm">
            <thead className="border-b border-slate-200 bg-slate-50">
              <tr><Th>Employee</Th><Th>Effective from</Th><Th right>Old CTC</Th><Th right>New CTC</Th><Th right>Change</Th><Th right>Increment</Th><Th right>New monthly gross</Th><Th>Reason</Th><Th>Status</Th><Th>By</Th></tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r._id} className="border-b border-slate-100">
                  <Td><p className="font-medium text-slate-900">{r.employeeId?.name}</p><p className="text-xs text-slate-500">{r.employeeId?.employeeId}</p></Td>
                  <Td>{fmtDate(r.effectiveFrom)}</Td>
                  <Td right>{r.oldAnnualCtc ? inr(r.oldAnnualCtc) : '—'}</Td>
                  <Td right className="font-semibold">{inr(r.newAnnualCtc)}</Td>
                  <Td right className={cn(r.changeAmount >= 0 ? 'text-emerald-600' : 'text-red-600')}>{r.oldAnnualCtc ? `${r.changeAmount >= 0 ? '+' : ''}${inr(r.changeAmount)}` : '—'}</Td>
                  <Td right>
                    {r.changePercent === null || r.changePercent === undefined ? (
                      <span className="text-xs text-slate-400">First salary</span>
                    ) : (
                      <span className={cn('rounded-full px-2 py-0.5 text-xs font-bold', r.changePercent >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700')}>{r.changePercent > 0 ? '+' : ''}{r.changePercent}%</span>
                    )}
                  </Td>
                  <Td right>{r.newGrossMonthly ? inr(r.newGrossMonthly) : '—'}</Td>
                  <Td className="max-w-[200px] truncate text-xs text-slate-600">{r.reason || '—'}</Td>
                  <Td><StatusPill status={r.status} /></Td>
                  <Td className="text-xs"><p>{r.approvedBy?.name || r.createdBy?.name || '—'}</p><p className="text-slate-400">{fmtDate(r.approvedAt || r.createdAt)}</p></Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
