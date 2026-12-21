import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { CheckCircle2, ClipboardList, Eye, Loader2, RefreshCw, RotateCcw, Search, ShoppingCart, XCircle, Ban } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import ApiConfig from '@/config/apiConfig';
import { getDataHandlerWithToken, patchTokenDataHandler, postDataHandlerWithToken } from '@/config/services';
import { extractApiError } from '@/lib/orderPayments';
import { APPROVAL_TONE, ApprovalStatus, ageLabel, currentUserInfo, fmtDate, inr, refreshOrderWorkflow } from '@/lib/orderWorkflow';
import { OrderDetailsDialog } from '@/components/orders/OrderDetailsDialog';
import { OrderDecisionDialog, DecisionAction } from '@/components/orders/OrderDecisionDialog';
import { cn } from '@/lib/utils';

/**
 * Order Approvals (MOM 2026-12-19):
 *  - Pending approvals across teams (admin: everyone; managers: their team) with
 *    Approve / Send back / Reject.
 *  - Orders not punched: leads at Registration / Admission Done with no order yet.
 */
export function OrderApprovalsPage({ panel }: { panel: 'admin' | 'bd' }) {
  const { toast } = useToast();
  const navigate = useNavigate();
  const me = currentUserInfo();

  /* ---------------- approvals ---------------- */
  const [aFilters, setAFilters] = useState({ approvalStatus: 'pending', orderType: 'all', search: '', from: '', to: '' });
  const [approvals, setApprovals] = useState<any[]>([]);
  const [aSummary, setASummary] = useState<any>({});
  const [aLoading, setALoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [viewId, setViewId] = useState<string | null>(null);
  const [decision, setDecision] = useState<{ order: any; action: DecisionAction } | null>(null);

  const loadApprovals = useCallback(async () => {
    try {
      setALoading(true);
      const q: any = { approvalStatus: aFilters.approvalStatus };
      if (aFilters.orderType !== 'all') q.orderType = aFilters.orderType;
      if (aFilters.search.trim()) q.search = aFilters.search.trim();
      if (aFilters.from) q.from = aFilters.from;
      if (aFilters.to) q.to = aFilters.to;
      const res: any = await getDataHandlerWithToken(ApiConfig.orderApprovals, q, null, true);
      setApprovals(res?.orders || []);
      setASummary(res?.summary || {});
    } catch (e: any) {
      toast({ title: 'Error', description: extractApiError(e, 'Could not load approvals').message, variant: 'destructive' });
    } finally {
      setALoading(false);
    }
  }, [aFilters, toast]);

  /* ---------------- not punched ---------------- */
  const [tFilters, setTFilters] = useState({ status: 'open', stage: 'all', search: '', from: '', to: '' });
  const [tasks, setTasks] = useState<any[]>([]);
  const [tSummary, setTSummary] = useState<any>({});
  const [tLoading, setTLoading] = useState(false);

  const loadTasks = useCallback(async () => {
    try {
      setTLoading(true);
      const q: any = { status: tFilters.status };
      if (tFilters.stage !== 'all') q.stage = tFilters.stage;
      if (tFilters.search.trim()) q.search = tFilters.search.trim();
      if (tFilters.from) q.from = tFilters.from;
      if (tFilters.to) q.to = tFilters.to;
      const res: any = await getDataHandlerWithToken(ApiConfig.pendingOrderTasks, q, null, true);
      setTasks(res?.tasks || []);
      setTSummary(res?.summary || {});
    } catch (e: any) {
      toast({ title: 'Error', description: extractApiError(e, 'Could not load pending orders').message, variant: 'destructive' });
    } finally {
      setTLoading(false);
    }
  }, [tFilters, toast]);

  useEffect(() => {
    loadApprovals();
  }, [loadApprovals]);
  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const approve = async (o: any) => {
    const finalStep = o.approvalStatus === 'Pending Admin Approval' || me.isAdmin;
    if (finalStep && !me.isAdmin) return;
    if (finalStep && !window.confirm(`Give final approval to ${o.studentName}'s order?\n\nThe fee receipt is emailed to the student and the counsellor. The LMS user can be created later from the Orders page.`)) return;
    try {
      setBusyId(o._id);
      if (finalStep) await patchTokenDataHandler(ApiConfig.toggleOrder(o._id), { createLmsUser: false }, true);
      else await patchTokenDataHandler(ApiConfig.managerApproveOrder(o._id), null, true);
      toast({ title: 'Approved', description: finalStep ? 'Final approval given.' : 'Now waiting for admin approval.' });
      refreshOrderWorkflow();
      loadApprovals();
    } catch (e: any) {
      const { message, errors } = extractApiError(e, 'Could not approve');
      toast({ title: 'Cannot approve', description: errors.length ? `${message}: ${errors.join('; ')}` : message, variant: 'destructive' });
    } finally {
      setBusyId(null);
    }
  };

  const cancelTask = async (t: any) => {
    const reason = window.prompt(`Close the "punch order" task for ${t.leadName}? Enter the reason (e.g. stage set by mistake):`);
    if (!reason?.trim()) return;
    try {
      await postDataHandlerWithToken(ApiConfig.cancelPendingOrderTask(t._id), { reason: reason.trim() }, true);
      toast({ title: 'Task closed' });
      refreshOrderWorkflow();
      loadTasks();
    } catch (e: any) {
      toast({ title: 'Error', description: extractApiError(e, 'Could not close the task').message, variant: 'destructive' });
    }
  };

  const summaryCards = useMemo(
    () => [
      { label: 'Pending manager', value: aSummary.pendingManager || 0, tone: 'text-amber-700' },
      { label: 'Pending admin', value: aSummary.pendingAdmin || 0, tone: 'text-sky-700' },
      { label: 'Sent back', value: aSummary.sentBack || 0, tone: 'text-orange-700' },
      { label: 'Rejected', value: aSummary.rejected || 0, tone: 'text-rose-700' },
      { label: 'Orders not punched', value: tSummary.open || 0, tone: 'text-violet-700' },
    ],
    [aSummary, tSummary],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <ClipboardList className="h-6 w-6 text-orange-500" /> Order Approvals
          </h1>
          <p className="text-sm text-slate-500">
            {me.isAdmin ? 'Every pending approval across all teams' : 'Pending approvals of your team'} and leads still waiting for their order.
          </p>
        </div>
        <Button variant="outline" onClick={() => { loadApprovals(); loadTasks(); }}>
          <RefreshCw className="mr-2 h-4 w-4" /> Refresh
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {summaryCards.map((c) => (
          <div key={c.label} className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{c.label}</div>
            <div className={cn('mt-1 text-2xl font-bold', c.tone)}>{c.value}</div>
          </div>
        ))}
      </div>

      <Tabs defaultValue="approvals">
        <TabsList>
          <TabsTrigger value="approvals">Approvals</TabsTrigger>
          <TabsTrigger value="not-punched">Orders not punched {tSummary.open ? `(${tSummary.open})` : ''}</TabsTrigger>
        </TabsList>

        <TabsContent value="approvals" className="space-y-3">
          <div className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-white p-3">
            <Field label="Status">
              <Select value={aFilters.approvalStatus} onValueChange={(v) => setAFilters({ ...aFilters, approvalStatus: v })}>
                <SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">All pending</SelectItem>
                  <SelectItem value="Pending Manager Approval">Pending manager approval</SelectItem>
                  <SelectItem value="Pending Admin Approval">Pending admin approval</SelectItem>
                  <SelectItem value="Sent Back">Sent back</SelectItem>
                  <SelectItem value="Rejected">Rejected</SelectItem>
                  <SelectItem value="Approved">Approved</SelectItem>
                  <SelectItem value="all">All orders</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Order type">
              <Select value={aFilters.orderType} onValueChange={(v) => setAFilters({ ...aFilters, orderType: v })}>
                <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="Registration">Registration</SelectItem>
                  <SelectItem value="Admission">Admission</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Punched from">
              <Input type="date" className="w-40" value={aFilters.from} onChange={(e) => setAFilters({ ...aFilters, from: e.target.value })} />
            </Field>
            <Field label="to">
              <Input type="date" className="w-40" value={aFilters.to} onChange={(e) => setAFilters({ ...aFilters, to: e.target.value })} />
            </Field>
            <Field label="Search">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                <Input className="w-64 pl-8" placeholder="Student, email, mobile, counsellor…" value={aFilters.search} onChange={(e) => setAFilters({ ...aFilters, search: e.target.value })} />
              </div>
            </Field>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full min-w-[1100px] text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Student</th>
                  <th className="px-3 py-2.5">Course</th>
                  <th className="px-3 py-2.5 text-right">Fee</th>
                  <th className="px-3 py-2.5 text-right">Received</th>
                  <th className="px-3 py-2.5">Counsellor</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Waiting for</th>
                  <th className="px-3 py-2.5">Punched</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {aLoading && (
                  <tr><td colSpan={9} className="py-10 text-center text-slate-500"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Loading…</td></tr>
                )}
                {!aLoading && approvals.length === 0 && (
                  <tr><td colSpan={9} className="py-10 text-center text-slate-500">Nothing here – all caught up.</td></tr>
                )}
                {!aLoading && approvals.map((o) => {
                  const st = o.approvalStatus as ApprovalStatus;
                  const pending = st === 'Pending Manager Approval' || st === 'Pending Admin Approval';
                  const canAct = pending && (me.isAdmin || st === 'Pending Manager Approval') && String(o.createdBy || '') !== me.id && String(o.counsellorId) !== me.id;
                  return (
                    <tr key={o._id} className="hover:bg-slate-50/60">
                      <td className="px-3 py-2.5">
                        <button className="text-left font-medium text-slate-900 hover:text-orange-600 hover:underline" onClick={() => setViewId(o._id)}>{o.studentName}</button>
                        <div className="text-xs text-slate-500">{o.mobile} · {o.orderType || 'Admission'}</div>
                      </td>
                      <td className="px-3 py-2.5 text-slate-700">{o.courseName}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{inr(o.finalFee)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-emerald-700">{inr(o.paymentSummary?.actualReceivedRevenue)}</td>
                      <td className="px-3 py-2.5">
                        <div className="text-slate-800">{o.counsellorName}</div>
                        {o.createdByName && o.createdByName !== o.counsellorName && <div className="text-xs text-slate-500">by {o.createdByName}</div>}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className={cn('whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset', APPROVAL_TONE[st])}>{st}</span>
                        {o.approvalRemarks && (st === 'Sent Back' || st === 'Rejected') && (
                          <div className="mt-1 max-w-[220px] truncate text-xs text-slate-500" title={o.approvalRemarks}>“{o.approvalRemarks}”</div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-slate-700">{o.waitingFor}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-xs text-slate-500">{fmtDate(o.createdAt)}<div>{ageLabel(o.ageHours)}</div></td>
                      <td className="px-3 py-2.5">
                        <div className="flex justify-end gap-1">
                          <Button size="icon" variant="ghost" title="View details" onClick={() => setViewId(o._id)}><Eye className="h-4 w-4" /></Button>
                          {canAct && (
                            <>
                              <Button size="icon" variant="ghost" title={st === 'Pending Admin Approval' || me.isAdmin ? 'Final approve' : 'Approve'} className="text-emerald-600" disabled={busyId === o._id} onClick={() => approve(o)}>
                                {busyId === o._id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                              </Button>
                              <Button size="icon" variant="ghost" title="Send back for correction" className="text-orange-600" onClick={() => setDecision({ order: o, action: 'send_back' })}><RotateCcw className="h-4 w-4" /></Button>
                              <Button size="icon" variant="ghost" title="Reject" className="text-rose-600" onClick={() => setDecision({ order: o, action: 'reject' })}><XCircle className="h-4 w-4" /></Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </TabsContent>

        <TabsContent value="not-punched" className="space-y-3">
          <div className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-white p-3">
            <Field label="Status">
              <Select value={tFilters.status} onValueChange={(v) => setTFilters({ ...tFilters, status: v })}>
                <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="open">Open</SelectItem>
                  <SelectItem value="done">Order created</SelectItem>
                  <SelectItem value="cancelled">Closed</SelectItem>
                  <SelectItem value="all">All</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Stage">
              <Select value={tFilters.stage} onValueChange={(v) => setTFilters({ ...tFilters, stage: v })}>
                <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="Registration">Registration Done</SelectItem>
                  <SelectItem value="Admission">Admission Done</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Marked from">
              <Input type="date" className="w-40" value={tFilters.from} onChange={(e) => setTFilters({ ...tFilters, from: e.target.value })} />
            </Field>
            <Field label="to">
              <Input type="date" className="w-40" value={tFilters.to} onChange={(e) => setTFilters({ ...tFilters, to: e.target.value })} />
            </Field>
            <Field label="Search">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                <Input className="w-64 pl-8" placeholder="Lead, phone, email, counsellor…" value={tFilters.search} onChange={(e) => setTFilters({ ...tFilters, search: e.target.value })} />
              </div>
            </Field>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full min-w-[900px] text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Lead</th>
                  <th className="px-3 py-2.5">Stage</th>
                  <th className="px-3 py-2.5">Counsellor</th>
                  <th className="px-3 py-2.5">Marked</th>
                  <th className="px-3 py-2.5">Pending for</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tLoading && (
                  <tr><td colSpan={7} className="py-10 text-center text-slate-500"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Loading…</td></tr>
                )}
                {!tLoading && tasks.length === 0 && (
                  <tr><td colSpan={7} className="py-10 text-center text-slate-500">No leads waiting for an order.</td></tr>
                )}
                {!tLoading && tasks.map((t) => (
                  <tr key={t._id} className="hover:bg-slate-50/60">
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-slate-900">{t.leadName} <span className="text-xs font-normal text-slate-500">#{t.leadId}</span></div>
                      <div className="text-xs text-slate-500">{t.leadPhone}{t.leadEmail ? ` · ${t.leadEmail}` : ''}</div>
                    </td>
                    <td className="px-3 py-2.5">{t.stage} Done</td>
                    <td className="px-3 py-2.5">{t.userName}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-xs text-slate-600">{fmtDate(t.createdAt, true)}<div className="text-slate-400">{t.via === 'payment_link' ? 'via payment link' : t.via === 'bulk' ? 'bulk change' : 'manual'}</div></td>
                    <td className={cn('px-3 py-2.5 font-medium', t.status === 'open' && t.ageHours >= 24 ? 'text-rose-600' : 'text-slate-700')}>{t.status === 'open' ? ageLabel(t.ageHours) : '—'}</td>
                    <td className="px-3 py-2.5">
                      <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset',
                        t.status === 'open' ? 'bg-violet-50 text-violet-700 ring-violet-200' : t.status === 'done' ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-slate-50 text-slate-600 ring-slate-200')}>
                        {t.status === 'open' ? 'Order pending' : t.status === 'done' ? 'Order created' : 'Closed'}
                      </span>
                      {t.resolvedNote && t.status !== 'open' && <div className="mt-1 max-w-[220px] truncate text-xs text-slate-500" title={t.resolvedNote}>{t.resolvedNote}</div>}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex justify-end gap-1">
                        {t.status === 'open' && String(t.userId) === me.id && (
                          <Button size="sm" className="bg-orange-600 hover:bg-orange-700" onClick={() => navigate(`/${panel}/orders?${new URLSearchParams({ pendingTask: t._id, leadId: String(t.leadId), stage: t.stage })}`)}>
                            <ShoppingCart className="mr-1 h-4 w-4" /> Punch order
                          </Button>
                        )}
                        {t.status === 'open' && String(t.userId) !== me.id && (
                          <Button size="icon" variant="ghost" title="Close task (no order needed)" className="text-slate-500" onClick={() => cancelTask(t)}><Ban className="h-4 w-4" /></Button>
                        )}
                        {t.orderId && <Button size="icon" variant="ghost" title="View order" onClick={() => setViewId(String(t.orderId))}><Eye className="h-4 w-4" /></Button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>
      </Tabs>

      <OrderDetailsDialog orderId={viewId} open={!!viewId} onOpenChange={(v) => !v && setViewId(null)} />
      <OrderDecisionDialog
        order={decision?.order || null}
        action={decision?.action || 'send_back'}
        open={!!decision}
        onOpenChange={(v) => !v && setDecision(null)}
        onDone={loadApprovals}
      />
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-xs font-medium text-slate-500">
      {label}
      {children}
    </label>
  );
}

export default OrderApprovalsPage;
