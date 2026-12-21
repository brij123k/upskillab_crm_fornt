import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { useLocation, useNavigate } from 'react-router-dom';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { AlertTriangle, CheckCircle2, Eye, Loader2, RotateCcw, ShoppingCart, XCircle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import ApiConfig from '@/config/apiConfig';
import { getDataHandlerWithToken, patchTokenDataHandler } from '@/config/services';
import { extractApiError } from '@/lib/orderPayments';
import { WORKFLOW_REFRESH_EVENT, ageLabel, fmtDate, inr, refreshOrderWorkflow } from '@/lib/orderWorkflow';
import { OrderDetailsDialog } from './OrderDetailsDialog';
import { OrderDecisionDialog, DecisionAction } from './OrderDecisionDialog';

const POLL_MS = 60_000;

/** Approval reminders closed in this login (keyed by the token, so a new login shows them again). */
const dismissKey = () => `order-approvals-dismissed:${String(localStorage.getItem('access_token') || '').slice(-24)}`;
const readDismissed = (): string[] => {
  try {
    return JSON.parse(sessionStorage.getItem(dismissKey()) || '[]');
  } catch {
    return [];
  }
};

/**
 * Mandatory actions (MOM 2026-12-19):
 *  - BDA: a lead moved to Registration / Admission Done without an order.
 *    The pop-up cannot be closed; it comes back on every login until the order
 *    is punched, and disappears by itself once it is.
 *  - Manager: orders waiting for their approval. This part can be closed
 *    ("Remind me later"); it comes back when a new order is waiting or at the
 *    next login. With a punch task pending, the pop-up stays locked.
 * Mounted once in the panel layout.
 */
export function MandatoryActionsGate({ panel }: { panel: 'admin' | 'bd' }) {
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [tasks, setTasks] = useState<any[]>([]);
  const [approvals, setApprovals] = useState<any[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [viewId, setViewId] = useState<string | null>(null);
  const [decision, setDecision] = useState<{ order: any; action: DecisionAction } | null>(null);
  const loadingRef = useRef(false);
  const [dismissed, setDismissed] = useState<string[]>(readDismissed);

  const load = useCallback(async () => {
    if (loadingRef.current || !localStorage.getItem('access_token')) return;
    loadingRef.current = true;
    try {
      const [t, a] = await Promise.allSettled([
        getDataHandlerWithToken(ApiConfig.myPendingOrderTasks, {}, null, true),
        getDataHandlerWithToken(ApiConfig.myOrderApprovals, {}, null, true),
      ]);
      if (t.status === 'fulfilled') setTasks((t.value as any)?.tasks || []);
      if (a.status === 'fulfilled') {
        const v: any = a.value;
        setApprovals(v?.blocking ? v.orders || [] : []);
      }
    } finally {
      loadingRef.current = false;
    }
  }, []);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, POLL_MS);
    const onFocus = () => load();
    window.addEventListener(WORKFLOW_REFRESH_EVENT, load);
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(WORKFLOW_REFRESH_EVENT, load);
      window.removeEventListener('focus', onFocus);
    };
  }, [load]);

  // A lead stage change anywhere (single, bulk, lead edit) -> check at once, so the
  // order form pops up right after a lead is marked Registration / Admission Done.
  useEffect(() => {
    const id = axios.interceptors.response.use((res) => {
      const method = String(res?.config?.method || '').toLowerCase();
      const url = String(res?.config?.url || '');
      if (method !== 'get' && /\/leads?\b|\/lead\//.test(url) && !/enrolled/.test(url)) {
        window.setTimeout(() => window.dispatchEvent(new Event(WORKFLOW_REFRESH_EVENT)), 300);
      }
      return res;
    });
    return () => axios.interceptors.response.eject(id);
  }, []);

  // Re-check when moving between pages (e.g. back from the order form).
  useEffect(() => {
    load();
  }, [location.pathname, load]);

  // While the order form for a pending task is open, the reminder steps aside.
  const params = new URLSearchParams(location.search);
  const onOrderForm = location.pathname.endsWith('/orders') && !!params.get('pendingTask');

  const showTasks = tasks.length > 0 && !onOrderForm;
  // closed by the manager and nothing new since then
  const approvalsDismissed = approvals.length > 0 && approvals.every((o) => dismissed.includes(String(o._id)));
  const showApprovals =
    approvals.length > 0 && !onOrderForm && !viewId && !decision && (!approvalsDismissed || showTasks);
  const open = showTasks || showApprovals;
  // Only the approvals reminder can be closed; a pending "punch the order" task keeps it locked.
  const closable = !showTasks;

  const dismissApprovals = () => {
    const ids = approvals.map((o) => String(o._id));
    sessionStorage.setItem(dismissKey(), JSON.stringify(ids));
    setDismissed(ids);
  };

  const punch = (task: any) => {
    const q = new URLSearchParams({
      pendingTask: task._id,
      leadId: String(task.leadId),
      stage: task.stage,
    });
    navigate(`/${panel}/orders?${q.toString()}`);
  };

  const managerApprove = async (order: any) => {
    try {
      setBusyId(order._id);
      await patchTokenDataHandler(ApiConfig.managerApproveOrder(order._id), null, true);
      toast({ title: 'Approved', description: `${order.studentName}'s order now waits for admin approval.` });
      refreshOrderWorkflow();
    } catch (e: any) {
      const { message, errors } = extractApiError(e, 'Could not approve the order');
      toast({ title: 'Cannot approve', description: errors.length ? `${message}: ${errors.join('; ')}` : message, variant: 'destructive' });
    } finally {
      setBusyId(null);
      load();
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={(v) => !v && closable && dismissApprovals()}>
        <DialogContent
          hideClose={!closable}
          className="max-w-2xl max-h-[88vh] overflow-y-auto"
          onEscapeKeyDown={(e) => !closable && e.preventDefault()}
          onPointerDownOutside={(e) => !closable && e.preventDefault()}
          onInteractOutside={(e) => !closable && e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-orange-500" />
              Action required
            </DialogTitle>
            <DialogDescription>
              {closable
                ? 'Approve, send back or reject these orders. You can close this and decide later from Order Approvals – you will be reminded when a new order is waiting or at your next login.'
                : 'These items must be completed before you continue working in the CRM. This window closes automatically once everything is done.'}
            </DialogDescription>
          </DialogHeader>

          {showTasks && (
            <section className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-800">
                Orders to punch ({tasks.length})
                <span className="ml-1 font-normal text-slate-500">– leads marked Registration / Admission Done without an order</span>
              </h3>
              {tasks.map((t) => (
                <div key={t._id} className="flex items-center justify-between gap-3 rounded-xl border border-orange-200 bg-orange-50/60 p-3">
                  <div className="min-w-0">
                    <div className="truncate font-medium text-slate-900">
                      {t.leadName} <span className="text-xs font-normal text-slate-500">#{t.leadId}</span>
                    </div>
                    <div className="text-xs text-slate-600">
                      {t.stage} Done · {t.leadPhone} · marked {fmtDate(t.createdAt, true)}
                    </div>
                  </div>
                  <Button size="sm" className="shrink-0 bg-orange-600 hover:bg-orange-700" onClick={() => punch(t)}>
                    <ShoppingCart className="mr-1.5 h-4 w-4" />
                    Punch {t.stage === 'Registration' ? 'registration' : 'admission'} order
                  </Button>
                </div>
              ))}
            </section>
          )}

          {showApprovals && (
            <section className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-800">Orders waiting for your approval ({approvals.length})</h3>
              {approvals.map((o) => (
                <div key={o._id} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900">
                        {o.studentName}
                        <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">{o.orderType || 'Admission'}</span>
                        {o.approvalHistory?.some((h: any) => h.action === 'resubmitted') && (
                          <span className="ml-1 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700">Corrected</span>
                        )}
                      </div>
                      <div className="text-xs text-slate-600">
                        {o.courseName} · Fee {inr(o.finalFee)} · Received {inr(o.paymentSummary?.actualReceivedRevenue)}
                      </div>
                      <div className="text-xs text-slate-500">
                        By {o.createdByName || o.counsellorName}
                        {o.createdByName && o.counsellorName && o.createdByName !== o.counsellorName ? ` for ${o.counsellorName}` : ''} ·{' '}
                        {ageLabel(Math.round((Date.now() - new Date(o.createdAt).getTime()) / 36e5))}
                      </div>
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => setViewId(o._id)}>
                      <Eye className="mr-1 h-4 w-4" /> Details
                    </Button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700" disabled={busyId === o._id} onClick={() => managerApprove(o)}>
                      {busyId === o._id ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-1.5 h-4 w-4" />}
                      Approve
                    </Button>
                    <Button size="sm" variant="outline" className="border-orange-300 text-orange-700" onClick={() => setDecision({ order: o, action: 'send_back' })}>
                      <RotateCcw className="mr-1.5 h-4 w-4" /> Send back
                    </Button>
                    <Button size="sm" variant="outline" className="border-rose-300 text-rose-700" onClick={() => setDecision({ order: o, action: 'reject' })}>
                      <XCircle className="mr-1.5 h-4 w-4" /> Reject
                    </Button>
                  </div>
                </div>
              ))}
            </section>
          )}

          {closable && showApprovals && (
            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  dismissApprovals();
                  navigate(`/${panel}/order-approvals`);
                }}
              >
                Open Order Approvals
              </Button>
              <Button variant="ghost" size="sm" onClick={dismissApprovals}>
                Remind me later
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <OrderDetailsDialog orderId={viewId} open={!!viewId} onOpenChange={(v) => !v && setViewId(null)} />
      <OrderDecisionDialog
        order={decision?.order || null}
        action={decision?.action || 'send_back'}
        open={!!decision}
        onOpenChange={(v) => !v && setDecision(null)}
        onDone={load}
      />
    </>
  );
}

export default MandatoryActionsGate;
