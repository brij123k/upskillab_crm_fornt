import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Banknote, CheckCircle2, Clock, Loader2, Paperclip, Plus, Receipt, RefreshCw, Search, Trash2, Wallet, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { KpiCard, KpiGrid } from '@/components/reports/ReportUI';
import { Empty, EmployeePicker, FileUploadField, PageHeader, Spinner, StatusPill, TableWrap, Td, Th } from '@/components/hr/HrUI';
import { downloadCsv, errMsg, fmtDate, hrApi, inr, todayKey, useEmployeeOptions, useHrAccess } from '@/lib/hrApi';
import { cn } from '@/lib/utils';

type Cat = { value: string; label: string };

export function ExpensesPage() {
  const access = useHrAccess();
  const [tab, setTab] = useState('mine');
  const [cats, setCats] = useState<Cat[]>([]);
  useEffect(() => {
    if (access.hr.manageExpenses) setTab('manage');
  }, [access.hr.manageExpenses]);
  useEffect(() => {
    hrApi.get('/hr/expenses/categories').then((c: any) => setCats(Array.isArray(c) ? c : [])).catch(() => setCats([]));
  }, []);

  return (
    <div className="space-y-6 p-1">
      <PageHeader icon={Receipt} title="Expenses" subtitle="Employees upload expenses; HR / Admin approve or reject, then mark them paid" />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="h-auto gap-1 rounded-xl bg-slate-100 p-1 text-black">
          {access.hr.manageExpenses && (
            <TabsTrigger value="manage" className="rounded-lg px-4 py-2 data-[state=active]:bg-white data-[state=active]:text-white">
              <CheckCircle2 className="mr-2 h-4 w-4" /> Approvals &amp; payments
            </TabsTrigger>
          )}
          <TabsTrigger value="mine" className="rounded-lg px-4 py-2 data-[state=active]:bg-white data-[state=active]:text-white">
            <Receipt className="mr-2 h-4 w-4" /> My expenses
          </TabsTrigger>
        </TabsList>
        {access.hr.manageExpenses && (
          <TabsContent value="manage" className="pt-4">
            <ExpenseList cats={cats} manage />
          </TabsContent>
        )}
        <TabsContent value="mine" className="pt-4">
          <ExpenseList cats={cats} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default ExpensesPage;

function ExpenseList({ cats, manage }: { cats: Cat[]; manage?: boolean }) {
  const employees = useEmployeeOptions(!!manage);
  const [rows, setRows] = useState<any[]>([]);
  const [totals, setTotals] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState(manage ? 'submitted' : 'all');
  const [employee, setEmployee] = useState('all');
  const [q, setQ] = useState('');
  const [openNew, setOpenNew] = useState(false);
  const [decide, setDecide] = useState<any>(null);
  const [pay, setPay] = useState<any>(null);
  const catLabel = useMemo(() => new Map(cats.map((c) => [c.value, c.label])), [cats]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res: any = await hrApi.get('/hr/expenses', manage ? { status, employeeId: employee } : { mine: 'true', status });
      setRows(res?.data || []);
      setTotals(res?.totals || {});
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not load expenses'));
    } finally {
      setLoading(false);
    }
  }, [manage, status, employee]);
  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? rows.filter((r) => `${r.title} ${r.employeeId?.name} ${r.description || ''}`.toLowerCase().includes(s)) : rows;
  }, [rows, q]);

  const remove = async (id: string) => {
    if (!confirm('Delete this expense claim?')) return;
    try {
      await hrApi.del(`/hr/expenses/${id}`);
      toast.success('Expense deleted');
      load();
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not delete'));
    }
  };

  const exportCsv = () =>
    downloadCsv(
      `expenses_${todayKey()}.csv`,
      ['Employee', 'Emp ID', 'Title', 'Category', 'Expense date', 'Claimed', 'Approved', 'Status', 'Decided by', 'Paid on', 'Payment ref', 'Submitted'],
      filtered.map((r) => [
        r.employeeId?.name,
        r.employeeId?.employeeId,
        r.title,
        r.otherCategory || catLabel.get(r.category) || r.category,
        fmtDate(r.expenseDate),
        r.amount,
        r.approvedAmount ?? '',
        r.status,
        r.decisionBy?.name || '',
        r.paidAt ? fmtDate(r.paidAt) : '',
        r.paymentReference || '',
        fmtDate(r.createdAt),
      ]),
    );

  return (
    <div className="space-y-4">
      <KpiGrid cols={4}>
        <KpiCard icon={Clock} tone="amber" label="Waiting approval" value={totals.submitted || 0} sub={inr(totals.submittedAmount)} />
        <KpiCard icon={CheckCircle2} tone="blue" label="Approved – to pay" value={totals.approved || 0} sub={inr(totals.approvedAmount)} />
        <KpiCard icon={Banknote} tone="green" label="Paid" value={totals.paid || 0} sub={inr(totals.paidAmount)} />
        <KpiCard icon={XCircle} tone="rose" label="Rejected" value={totals.rejected || 0} />
      </KpiGrid>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
          {['submitted', 'approved', 'paid', 'rejected', 'all'].map((s) => (
            <button key={s} onClick={() => setStatus(s)} className={cn('rounded-md px-3 py-1.5 text-xs font-semibold capitalize', status === s ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-600')}>
              {s === 'submitted' ? 'Pending' : s}
            </button>
          ))}
        </div>
        {manage && <EmployeePicker employees={employees} value={employee} onChange={(v) => setEmployee(v || 'all')} allowAll className="w-60" />}
        <div className="relative w-full sm:w-52">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" className="h-9 rounded-xl pl-8" />
        </div>
        <div className="ml-auto flex gap-2">
          <Button variant="outline" size="sm" onClick={load} disabled={loading} className="h-9 rounded-xl">
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          </Button>
          {manage && (
            <Button variant="outline" size="sm" onClick={exportCsv} disabled={!filtered.length} className="h-9 rounded-xl">Export</Button>
          )}
          {!manage && (
            <Button size="sm" onClick={() => setOpenNew(true)} className="h-9 rounded-xl bg-orange-500 text-white hover:bg-orange-600">
              <Plus className="mr-1 h-4 w-4" /> Add expense
            </Button>
          )}
        </div>
      </div>

      <TableWrap minWidth={900}>
        <thead className="border-b border-slate-200 bg-slate-50">
          <tr>
            {manage && <Th>Employee</Th>}
            <Th>Expense</Th>
            <Th>Date</Th>
            <Th right>Claimed</Th>
            <Th right>Approved</Th>
            <Th>Receipts</Th>
            <Th>Status</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {loading && !rows.length ? (
            <tr><Td colSpan={8}><Spinner /></Td></tr>
          ) : filtered.length === 0 ? (
            <tr><Td colSpan={8}><Empty text="No expenses" icon={Receipt} /></Td></tr>
          ) : (
            filtered.map((r) => (
              <tr key={r._id} className="border-b border-slate-100 hover:bg-orange-50/30">
                {manage && (
                  <Td>
                    <p className="font-medium text-slate-900">{r.employeeId?.name}</p>
                    <p className="text-xs text-slate-500">{r.employeeId?.employeeId}</p>
                  </Td>
                )}
                <Td className="max-w-[280px]">
                  <p className="font-medium text-slate-800">{r.title}</p>
                  <p className="truncate text-xs text-slate-500">{r.otherCategory || catLabel.get(r.category) || r.category}{r.description ? ` · ${r.description}` : ''}</p>
                </Td>
                <Td>{fmtDate(r.expenseDate)}</Td>
                <Td right className="font-semibold">{inr(r.amount)}</Td>
                <Td right>{r.approvedAmount !== undefined && r.approvedAmount !== null ? inr(r.approvedAmount) : '—'}</Td>
                <Td>
                  {(r.receipts || []).length ? (
                    <div className="flex flex-wrap gap-1">
                      {r.receipts.map((u: string, i: number) => (
                        <a key={u} href={u} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] text-blue-600 hover:underline">
                          <Paperclip className="h-3 w-3" /> {i + 1}
                        </a>
                      ))}
                    </div>
                  ) : <span className="text-xs text-slate-400">None</span>}
                </Td>
                <Td>
                  <StatusPill status={r.status} label={r.status === 'submitted' ? 'Pending' : undefined} />
                  {r.status === 'paid' && <p className="mt-0.5 text-[11px] text-slate-500">{fmtDate(r.paidAt)}{r.paymentReference ? ` · ${r.paymentReference}` : ''}</p>}
                  {r.decisionRemarks && <p className="mt-0.5 max-w-[180px] truncate text-[11px] text-slate-500" title={r.decisionRemarks}>{r.decisionRemarks}</p>}
                </Td>
                <Td right>
                  {manage ? (
                    r.status === 'submitted' ? (
                      <Button size="sm" className="h-8 rounded-lg bg-orange-500 text-white hover:bg-orange-600" onClick={() => setDecide(r)}>Review</Button>
                    ) : r.status === 'approved' ? (
                      <Button size="sm" className="h-8 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => setPay(r)}><Wallet className="mr-1 h-4 w-4" /> Mark paid</Button>
                    ) : null
                  ) : r.status === 'submitted' ? (
                    <Button size="sm" variant="ghost" className="h-8 w-8 rounded-lg p-0 text-slate-400 hover:text-red-600" onClick={() => remove(r._id)}><Trash2 className="h-4 w-4" /></Button>
                  ) : null}
                </Td>
              </tr>
            ))
          )}
        </tbody>
      </TableWrap>

      {!manage && <NewExpenseDialog open={openNew} cats={cats} onClose={() => setOpenNew(false)} onDone={() => { setOpenNew(false); load(); }} />}
      {manage && <DecideExpenseDialog expense={decide} onClose={() => setDecide(null)} onDone={() => { setDecide(null); load(); }} />}
      {manage && <PayExpenseDialog expense={pay} onClose={() => setPay(null)} onDone={() => { setPay(null); load(); }} />}
    </div>
  );
}

function NewExpenseDialog({ open, cats, onClose, onDone }: { open: boolean; cats: Cat[]; onClose: () => void; onDone: () => void }) {
  const [form, setForm] = useState({ title: '', category: 'travel', otherCategory: '', amount: '', expenseDate: todayKey(), description: '' });
  const [files, setFiles] = useState<{ url: string; name: string }[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setForm({ title: '', category: 'travel', otherCategory: '', amount: '', expenseDate: todayKey(), description: '' });
      setFiles([]);
    }
  }, [open]);
  const save = async () => {
    if (!form.title.trim()) return toast.error('Add a title');
    if (form.category === 'other' && !form.otherCategory.trim()) return toast.error('Specify the expense category');
    if (!(Number(form.amount) > 0)) return toast.error('Enter the amount');
    setBusy(true);
    try {
      await hrApi.post('/hr/expenses', {
        title: form.title.trim(),
        category: form.category,
        ...(form.category === 'other' ? { otherCategory: form.otherCategory.trim() } : {}),
        amount: Number(form.amount),
        expenseDate: form.expenseDate,
        ...(form.description.trim() ? { description: form.description.trim() } : {}),
        receipts: files.map((f) => f.url),
      });
      toast.success('Expense submitted for approval');
      onDone();
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not submit'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>Add expense</DialogTitle>
          <DialogDescription>Attach bills / receipts so HR can approve faster.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Title *</Label>
            <Input className="h-10" value={form.title} maxLength={150} placeholder="e.g. Cab to client office" onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-1">
              <Label>Category *</Label>
              <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                <SelectTrigger className="h-10"><SelectValue /></SelectTrigger>
                <SelectContent>{cats.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Amount (₹) *</Label>
              <Input type="number" min={0} className="h-10" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Date *</Label>
              <Input type="date" max={todayKey()} className="h-10" value={form.expenseDate} onChange={(e) => setForm({ ...form, expenseDate: e.target.value })} />
            </div>
          </div>
          {form.category === 'other' && (
            <div className="space-y-1.5">
              <Label>Specify category *</Label>
              <Input className="h-10" value={form.otherCategory} maxLength={80} placeholder="e.g. Courier charges" onChange={(e) => setForm({ ...form, otherCategory: e.target.value })} />
            </div>
          )}
          <div className="space-y-1.5">
            <Label>Details</Label>
            <Textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Receipts</Label>
            <FileUploadField folder="expenses" files={files} onChange={setFiles} multiple label="Attach receipt" accept=".pdf,.jpg,.jpeg,.png,.webp" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} className="rounded-lg">Cancel</Button>
          <Button onClick={save} disabled={busy} className="rounded-lg bg-orange-500 text-white hover:bg-orange-600">
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Submit
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DecideExpenseDialog({ expense, onClose, onDone }: { expense: any; onClose: () => void; onDone: () => void }) {
  const [amount, setAmount] = useState('');
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    if (expense) {
      setAmount(String(expense.amount));
      setRemarks('');
    }
  }, [expense]);
  const decide = async (decision: 'approve' | 'reject') => {
    if (decision === 'reject' && !remarks.trim()) return toast.error('Add a reason for rejecting');
    setBusy(decision);
    try {
      await hrApi.post(`/hr/expenses/${expense._id}/decision`, {
        decision,
        ...(decision === 'approve' ? { approvedAmount: Number(amount) } : {}),
        ...(remarks.trim() ? { remarks: remarks.trim() } : {}),
      });
      toast.success(decision === 'approve' ? 'Expense approved' : 'Expense rejected');
      onDone();
    } catch (e: any) {
      toast.error(errMsg(e, 'Action failed'));
    } finally {
      setBusy(null);
    }
  };
  return (
    <Dialog open={!!expense} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{expense?.title}</DialogTitle>
          <DialogDescription>{expense?.employeeId?.name} · {fmtDate(expense?.expenseDate)} · claimed {inr(expense?.amount)}</DialogDescription>
        </DialogHeader>
        {expense && (
          <div className="space-y-3">
            {expense.description && <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{expense.description}</p>}
            {(expense.receipts || []).length > 0 && (
              <div className="flex flex-wrap gap-2">
                {expense.receipts.map((u: string, i: number) => (
                  <a key={u} href={u} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs text-blue-600 hover:bg-slate-50">
                    <Paperclip className="h-3.5 w-3.5" /> Receipt {i + 1}
                  </a>
                ))}
              </div>
            )}
            <div className="space-y-1.5">
              <Label>Approved amount (₹)</Label>
              <Input type="number" min={0} max={expense.amount} className="h-10" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Remarks (required to reject)</Label>
              <Textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
            </div>
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button variant="outline" disabled={!!busy} onClick={() => decide('reject')} className="rounded-lg border-red-200 text-red-600 hover:bg-red-50">
            {busy === 'reject' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Reject
          </Button>
          <Button disabled={!!busy} onClick={() => decide('approve')} className="rounded-lg bg-emerald-600 text-white hover:bg-emerald-700">
            {busy === 'approve' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Approve
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PayExpenseDialog({ expense, onClose, onDone }: { expense: any; onClose: () => void; onDone: () => void }) {
  const [form, setForm] = useState({ paymentMode: 'Bank transfer', paymentReference: '', paidOn: todayKey() });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (expense) setForm({ paymentMode: 'Bank transfer', paymentReference: '', paidOn: todayKey() });
  }, [expense]);
  const save = async () => {
    setBusy(true);
    try {
      await hrApi.post(`/hr/expenses/${expense._id}/pay`, form);
      toast.success('Expense marked as paid');
      onDone();
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not mark paid'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={!!expense} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle>Mark expense as paid</DialogTitle>
          <DialogDescription>{expense?.employeeId?.name} · {inr(expense?.approvedAmount ?? expense?.amount)}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Mode</Label>
              <Select value={form.paymentMode} onValueChange={(v) => setForm({ ...form, paymentMode: v })}>
                <SelectTrigger className="h-10"><SelectValue /></SelectTrigger>
                <SelectContent>{['Bank transfer', 'UPI', 'Cash', 'Cheque', 'With salary'].map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Paid on</Label>
              <Input type="date" className="h-10" value={form.paidOn} onChange={(e) => setForm({ ...form, paidOn: e.target.value })} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Reference / UTR</Label>
            <Input className="h-10" value={form.paymentReference} onChange={(e) => setForm({ ...form, paymentReference: e.target.value })} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} className="rounded-lg">Cancel</Button>
          <Button onClick={save} disabled={busy} className="rounded-lg bg-emerald-600 text-white hover:bg-emerald-700">
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Mark paid
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
