import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, ClipboardList, DoorOpen, Loader2, RefreshCw, Search, Send, UserX, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { KpiCard, KpiGrid } from '@/components/reports/ReportUI';
import { Card, Empty, PageHeader, Spinner, StatusPill, TableWrap, Td, Th } from '@/components/hr/HrUI';
import { errMsg, fmtDate, hrApi, todayKey, useHrAccess } from '@/lib/hrApi';
import { cn } from '@/lib/utils';
import { canHrAction } from '@/utils/permissions';
import { RelievingLetterModal } from '@/components/letters/PromotionLetterModal';
import { PdfLink } from '@/components/letters/LetterParts';

const addDays = (key: string, days: number) => {
  const d = new Date(`${key}T00:00:00`);
  d.setDate(d.getDate() + days);
  return d.toLocaleDateString('en-CA');
};

export function ExitManagementPage() {
  const access = useHrAccess();
  const [tab, setTab] = useState('mine');
  useEffect(() => {
    if (access.hr.approveExit) setTab('requests');
  }, [access.hr.approveExit]);

  return (
    <div className="space-y-6 p-1">
      <PageHeader icon={DoorOpen} title="Exit Management" subtitle="Raise a resignation request; HR / senior managers approve it and the account is deactivated" />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="h-auto text-black gap-1 rounded-xl bg-slate-100 p-1">
          {access.hr.approveExit && (
            <TabsTrigger value="requests" className="rounded-lg px-4 py-2 data-[state=active]:bg-white data-[state=active]:text-white ">
              <ClipboardList className="mr-2 h-4 w-4" /> Exit requests
            </TabsTrigger>
          )}
          <TabsTrigger value="mine" className="rounded-lg px-4 py-2 data-[state=active]:bg-white data-[state=active]:text-white">
            <DoorOpen className="mr-2 h-4 w-4" /> My exit request
          </TabsTrigger>
        </TabsList>
        {access.hr.approveExit && (
          <TabsContent value="requests" className="pt-4">
            <ExitRequestsTab />
          </TabsContent>
        )}
        <TabsContent value="mine" className="pt-4">
          <MyExitTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default ExitManagementPage;

/* ------------------------------------------------------------------ */
/* employee                                                            */
/* ------------------------------------------------------------------ */

function MyExitTab() {
  const [rows, setRows] = useState<any[]>([]);
  const [reasons, setReasons] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ reasonCategory: '', otherReason: '', reason: '', lastWorkingDay: addDays(todayKey(), 30) });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [mine, opts]: any[] = await Promise.all([hrApi.get('/hr/exits/my'), hrApi.get('/hr/exits/options')]);
      setRows(Array.isArray(mine) ? mine : []);
      setReasons(opts?.reasons || []);
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not load your exit requests'));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const open = rows.find((r) => r.status === 'pending' || r.status === 'approved');

  const submit = async () => {
    if (!form.reasonCategory) return toast.error('Choose a reason');
    const isOther = form.reasonCategory === 'Other';
    if (isOther && !form.otherReason.trim()) return toast.error('Specify your reason');
    if (!form.reason.trim()) return toast.error('Tell us why you want to exit');
    if (!confirm('Submit your exit request? HR will review it.')) return;
    setBusy(true);
    try {
      await hrApi.post('/hr/exits', {
        reasonCategory: isOther ? `Other – ${form.otherReason.trim()}` : form.reasonCategory,
        reason: form.reason,
        lastWorkingDay: form.lastWorkingDay,
      });
      toast.success('Exit request submitted');
      setForm({ reasonCategory: '', otherReason: '', reason: '', lastWorkingDay: addDays(todayKey(), 30) });
      load();
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not submit'));
    } finally {
      setBusy(false);
    }
  };

  const withdraw = async (id: string) => {
    if (!confirm('Withdraw this exit request?')) return;
    try {
      await hrApi.post(`/hr/exits/${id}/withdraw`);
      toast.success('Request withdrawn');
      load();
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not withdraw'));
    }
  };

  if (loading) return <Spinner />;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,420px)_1fr]">
      <Card title="Request exit" subtitle={open ? 'You already have a request in progress' : 'Your reporting senior and HR will be able to see this'}>
        {open ? (
          <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50/60 p-3 text-sm text-amber-800">
            <p className="font-semibold">Request {open.status === 'approved' ? 'approved' : 'pending review'}</p>
            <p>Last working day: {fmtDate(open.lastWorkingDay || open.requestedLastWorkingDay)}</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Reason *</Label>
              <Select value={form.reasonCategory} onValueChange={(v) => setForm({ ...form, reasonCategory: v })}>
                <SelectTrigger className="h-10 rounded-lg"><SelectValue placeholder="Choose a reason" /></SelectTrigger>
                <SelectContent>
                  {reasons.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {form.reasonCategory === 'Other' && (
              <div className="space-y-1.5">
                <Label>Specify your reason *</Label>
                <Input className="h-10 rounded-lg" value={form.otherReason} maxLength={80} placeholder="e.g. Starting my own business" onChange={(e) => setForm({ ...form, otherReason: e.target.value })} />
              </div>
            )}
            <div className="space-y-1.5">
              <Label>Why do you want to exit? *</Label>
              <Textarea rows={5} value={form.reason} maxLength={2000} placeholder="Share the details…" onChange={(e) => setForm({ ...form, reason: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Preferred last working day *</Label>
              <Input type="date" min={todayKey()} className="h-10 rounded-lg" value={form.lastWorkingDay} onChange={(e) => setForm({ ...form, lastWorkingDay: e.target.value })} />
            </div>
            <Button onClick={submit} disabled={busy} className="w-full rounded-lg bg-orange-500 text-white hover:bg-orange-600">
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />} Submit exit request
            </Button>
          </div>
        )}
      </Card>

      <Card title="My requests">
        {rows.length === 0 ? (
          <Empty text="You have not raised an exit request" icon={DoorOpen} />
        ) : (
          <div className="space-y-3">
            {rows.map((r) => (
              <div key={r._id} className="rounded-lg border border-slate-200 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-slate-800">{r.reasonCategory}</p>
                  <StatusPill status={r.status} />
                </div>
                <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{r.reason}</p>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span>Submitted {fmtDate(r.createdAt)}</span>
                  <span>Requested last day {fmtDate(r.requestedLastWorkingDay)}</span>
                  {r.lastWorkingDay && <span className="font-medium text-slate-700">Approved last day {fmtDate(r.lastWorkingDay)}</span>}
                  {r.decisionBy?.name && <span>By {r.decisionBy.name}</span>}
                </div>
                {r.decisionRemarks && <p className="mt-2 rounded-md bg-slate-50 px-2 py-1.5 text-xs text-slate-600">HR: {r.decisionRemarks}</p>}
                {r.status === 'pending' && (
                  <Button size="sm" variant="outline" className="mt-2 h-8 rounded-lg" onClick={() => withdraw(r._id)}>
                    Withdraw
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* approvers                                                           */
/* ------------------------------------------------------------------ */

function ExitRequestsTab() {
  const [rows, setRows] = useState<any[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [status, setStatus] = useState('pending');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [review, setReview] = useState<any>(null);
  const [relieving, setRelieving] = useState<any>(null);
  const [resending, setResending] = useState<string | null>(null);
  const canRelieve = canHrAction('relieving_letters');

  const resend = async (r: any) => {
    setResending(r._id);
    try {
      const res: any = await hrApi.post(`/letters/relieving/${r._id}/send`);
      if (res?.emailSent) toast.success('Relieving letter emailed again');
      else toast.error('The email could not be sent');
      load();
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not send the relieving letter'));
    } finally {
      setResending(null);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res: any = await hrApi.get('/hr/exits', { status });
      setRows(res?.data || []);
      setCounts(res?.counts || {});
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not load exit requests'));
    } finally {
      setLoading(false);
    }
  }, [status]);
  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? rows.filter((r) => `${r.employeeId?.name} ${r.employeeId?.employeeId} ${r.reasonCategory}`.toLowerCase().includes(s)) : rows;
  }, [rows, q]);

  return (
    <div className="space-y-4">
      <KpiGrid cols={4}>
        <KpiCard icon={ClipboardList} tone="amber" label="Pending" value={counts.pending || 0} />
        <KpiCard icon={CheckCircle2} tone="green" label="Approved" value={counts.approved || 0} />
        <KpiCard icon={XCircle} tone="rose" label="Rejected" value={counts.rejected || 0} />
        <KpiCard icon={UserX} tone="blue" label="Withdrawn" value={counts.withdrawn || 0} />
      </KpiGrid>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
          {['pending', 'approved', 'rejected', 'withdrawn', 'all'].map((s) => (
            <button key={s} onClick={() => setStatus(s)} className={cn('rounded-md px-3 py-1.5 text-xs font-semibold capitalize', status === s ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-600')}>
              {s}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search employee…" className="h-9 rounded-xl pl-8" />
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading} className="ml-auto h-9 rounded-xl">
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
        </Button>
      </div>

      <TableWrap>
        <thead className="border-b border-slate-200 bg-slate-50">
          <tr>
            <Th>Employee</Th>
            <Th>Reason</Th>
            <Th>Requested last day</Th>
            <Th>Submitted</Th>
            <Th>Status</Th>
            <Th>Relieving letter</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {loading && !rows.length ? (
            <tr><Td colSpan={7}><Spinner /></Td></tr>
          ) : filtered.length === 0 ? (
            <tr><Td colSpan={7}><Empty text="No exit requests" icon={DoorOpen} /></Td></tr>
          ) : (
            filtered.map((r) => (
              <tr key={r._id} className="border-b border-slate-100 hover:bg-orange-50/30">
                <Td>
                  <p className="font-medium text-slate-900">{r.employeeId?.name || '—'}</p>
                  <p className="text-xs text-slate-500">{r.employeeId?.employeeId} {r.employeeId?.status && r.employeeId.status !== 'active' ? `· ${r.employeeId.status}` : ''}</p>
                </Td>
                <Td className="max-w-[320px]">
                  <p className="font-medium text-slate-700">{r.reasonCategory}</p>
                  <p className="truncate text-xs text-slate-500" title={r.reason}>{r.reason}</p>
                </Td>
                <Td>{fmtDate(r.requestedLastWorkingDay)}{r.lastWorkingDay && <p className="text-xs text-emerald-700">Approved: {fmtDate(r.lastWorkingDay)}</p>}</Td>
                <Td>{fmtDate(r.createdAt)}</Td>
                <Td>
                  <StatusPill status={r.status} />
                  {r.status === 'approved' && <p className="mt-0.5 text-[11px] text-slate-500">{r.deactivated ? 'Account inactive' : `Deactivates ${fmtDate(r.lastWorkingDay)}`}</p>}
                </Td>
                <Td>
                  {r.status !== 'approved' ? (
                    <span className="text-xs text-slate-400">—</span>
                  ) : r.relievingLetter?.fileUrl ? (
                    <div className="space-y-1">
                      <PdfLink url={r.relievingLetter.fileUrl} label="View" />
                      <p className={cn('text-[11px]', r.relievingLetter.sentAt ? 'text-emerald-700' : 'text-rose-600')}>
                        {r.relievingLetter.sentAt ? `Sent ${fmtDate(r.relievingLetter.sentAt)}` : 'Not sent'}
                      </p>
                      {canRelieve && (
                        <div className="flex gap-2 text-[11px]">
                          <button className="font-medium text-orange-600 hover:underline disabled:opacity-50" disabled={resending === r._id} onClick={() => resend(r)}>
                            {resending === r._id ? 'Sending…' : r.relievingLetter.sentAt ? 'Send again' : 'Send'}
                          </button>
                          <button className="text-slate-500 hover:underline" onClick={() => setRelieving(r)}>Regenerate</button>
                        </div>
                      )}
                    </div>
                  ) : canRelieve ? (
                    <Button size="sm" variant="outline" className="h-8 rounded-lg border-orange-200 text-orange-700 hover:bg-orange-50" onClick={() => setRelieving(r)}>
                      <Send className="mr-1 h-3.5 w-3.5" /> Generate
                    </Button>
                  ) : (
                    <span className="text-xs text-rose-600">Not generated</span>
                  )}
                </Td>
                <Td right>
                  <Button size="sm" variant={r.status === 'pending' ? 'default' : 'ghost'} className={cn('h-8 rounded-lg', r.status === 'pending' && 'bg-orange-500 text-white hover:bg-orange-600')} onClick={() => setReview(r)}>
                    {r.status === 'pending' ? 'Review' : 'View'}
                  </Button>
                </Td>
              </tr>
            ))
          )}
        </tbody>
      </TableWrap>

      <ReviewExitDialog request={review} onClose={() => setReview(null)} onDone={() => { setReview(null); load(); }} />
      <RelievingLetterModal open={!!relieving} onOpenChange={(o) => !o && setRelieving(null)} exit={relieving} onDone={load} />
    </div>
  );
}

function ReviewExitDialog({ request, onClose, onDone }: { request: any; onClose: () => void; onDone: () => void }) {
  const [lwd, setLwd] = useState('');
  const [mode, setMode] = useState<'now' | 'last_day'>('now');
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    if (request) {
      setLwd(new Date(request.requestedLastWorkingDay).toLocaleDateString('en-CA'));
      setMode('now');
      setRemarks('');
    }
  }, [request]);
  const pending = request?.status === 'pending';

  const decide = async (decision: 'approve' | 'reject') => {
    if (decision === 'reject' && !remarks.trim()) return toast.error('Add a reason for rejecting');
    if (decision === 'approve' && !confirm(mode === 'now' ? `Approve and deactivate ${request.employeeId?.name}'s account now?` : `Approve? The account will be deactivated on ${fmtDate(lwd)}.`)) return;
    setBusy(decision);
    try {
      const res: any = await hrApi.post(`/hr/exits/${request._id}/decision`, {
        decision,
        remarks: remarks.trim() || undefined,
        ...(decision === 'approve' ? { lastWorkingDay: lwd, deactivateMode: mode } : {}),
      });
      toast.success(decision === 'reject' ? 'Exit request rejected' : res?.deactivated ? 'Approved – account deactivated' : 'Approved – account will be deactivated on the last working day');
      onDone();
    } catch (e: any) {
      toast.error(errMsg(e, 'Action failed'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open={!!request} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>Exit request – {request?.employeeId?.name}</DialogTitle>
          <DialogDescription>Submitted {fmtDate(request?.createdAt)} · {request?.reasonCategory}</DialogDescription>
        </DialogHeader>
        {request && (
          <div className="space-y-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm whitespace-pre-wrap text-slate-700">{request.reason}</div>
            {pending ? (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Last working day</Label>
                    <Input type="date" value={lwd} onChange={(e) => setLwd(e.target.value)} className="h-10" />
                    <p className="text-[11px] text-slate-500">Requested {fmtDate(request.requestedLastWorkingDay)}</p>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Deactivate account</Label>
                    <div className="space-y-1.5 text-sm">
                      <label className="flex items-center gap-2"><input type="radio" className="accent-orange-500" checked={mode === 'now'} onChange={() => setMode('now')} /> Now (on approval)</label>
                      <label className="flex items-center gap-2"><input type="radio" className="accent-orange-500" checked={mode === 'last_day'} onChange={() => setMode('last_day')} /> On the last working day</label>
                    </div>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Remarks {`(required to reject)`}</Label>
                  <Textarea rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
                </div>
              </>
            ) : (
              <div className="space-y-1 text-sm text-slate-600">
                <p>Status: <StatusPill status={request.status} /></p>
                {request.lastWorkingDay && <p>Last working day: {fmtDate(request.lastWorkingDay)}</p>}
                {request.decisionBy?.name && <p>Decided by {request.decisionBy.name} on {fmtDate(request.decisionAt)}</p>}
                {request.decisionRemarks && <p>Remarks: {request.decisionRemarks}</p>}
                {request.status === 'approved' && <p>{request.deactivated ? `Account deactivated ${fmtDate(request.deactivatedAt)}` : 'Account will be deactivated on the last working day'}</p>}
              </div>
            )}
          </div>
        )}
        {pending && (
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={!!busy} onClick={() => decide('reject')} className="rounded-lg border-red-200 text-red-600 hover:bg-red-50">
              {busy === 'reject' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Reject
            </Button>
            <Button disabled={!!busy} onClick={() => decide('approve')} className="rounded-lg bg-emerald-600 text-white hover:bg-emerald-700">
              {busy === 'approve' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Approve
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
