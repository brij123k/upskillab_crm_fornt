import { useEffect, useState } from 'react';
import { GraduationCap, Loader2, RefreshCw, Send, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getDataHandlerWithToken, patchTokenDataHandler, postDataHandlerWithToken } from '@/config/services';
import ApiConfig from '@/config/apiConfig';
import { toast } from '@/hooks/use-toast';
import { extractApiError } from '@/lib/orderPayments';
import { cn } from '@/lib/utils';

/** Link of a CRM order with the Upskillab LMS (order.lms on the API). */
export interface OrderLmsInfo {
  status?: 'sent' | 'failed';
  lmsOrderId?: string;
  lmsStatus?: string; // PENDING | APPROVED | REJECTED on Upskillab
  existingUser?: boolean;
  batchCode?: string;
  sentAt?: string;
  lastSyncedAt?: string;
  lastSyncedReceived?: number;
  lastSyncedFinalFee?: number;
  error?: string;
  errorAt?: string;
}

interface OrderLike {
  _id: string;
  studentName?: string;
  email?: string;
  courseName?: string;
  managerApproved?: boolean;
  lms?: OrderLmsInfo;
}

interface BatchOption {
  upskillabId: string;
  batchCode?: string;
  courseName?: string;
  status?: string;
  startDate?: string;
}

const fmtDate = (v?: string) => (v ? new Date(v).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '');

/* ------------------------------------------------------------------ */
/* Batch picker (Upskillab batches synced into the CRM)                */
/* ------------------------------------------------------------------ */

function BatchPicker({ courseName, value, onChange }: { courseName?: string; value: string; onChange: (v: string) => void }) {
  const [search, setSearch] = useState(courseName || '');
  const [batches, setBatches] = useState<BatchOption[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const t = setTimeout(async () => {
      try {
        setLoading(true);
        const params: Record<string, any> = { page: 1, limit: 50 };
        if (search.trim()) params.search = search.trim();
        const res = await getDataHandlerWithToken(ApiConfig.enrolledBatches, params, null, true);
        setBatches(res?.data || []);
      } catch {
        setBatches([]);
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  return (
    <div className="space-y-2">
      <Label className="text-xs font-semibold text-slate-600">Batch on Upskillab (optional)</Label>
      <Input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search batch code or course"
        className="h-9"
      />
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm"
      >
        <option value="">{loading ? 'Loading…' : 'No batch – the Upskillab admin picks it'}</option>
        {batches.map((b) => (
          <option key={b.upskillabId} value={b.upskillabId}>
            {b.batchCode || b.upskillabId}
            {b.courseName ? ` · ${b.courseName}` : ''}
            {b.status ? ` · ${b.status}` : ''}
          </option>
        ))}
      </select>
      <p className="text-[11px] text-slate-500">
        The Upskillab admin confirms the batch when approving the student. Batches come from the enrolled leads sync.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Final approval dialog with the "create LMS user" question           */
/* ------------------------------------------------------------------ */

export function ApproveOrderDialog({
  order,
  onClose,
  onApproved,
}: {
  order: OrderLike | null;
  onClose: () => void;
  onApproved: () => void;
}) {
  const [createLms, setCreateLms] = useState<boolean | null>(null);
  const [batchId, setBatchId] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setCreateLms(null);
    setBatchId('');
  }, [order?._id]);

  const approve = async () => {
    if (!order || createLms === null) return;
    try {
      setSaving(true);
      const res: any = await patchTokenDataHandler(
        ApiConfig.toggleOrder(order._id),
        createLms ? { createLmsUser: true, lmsBatchId: batchId || undefined } : {},
        true,
      );
      toast({ title: 'Order approved', description: 'The invoice is being emailed to the student and the counsellor.' });
      const lms = res?.lmsResult ?? res?.data?.lmsResult;
      if (createLms && lms) {
        toast({
          title: lms.ok ? 'Sent to Upskillab' : 'Upskillab LMS user not created',
          description: lms.ok ? lms.message : `${lms.error || lms.message}. You can retry from the order (LMS button).`,
          variant: lms.ok ? undefined : 'destructive',
        });
      }
      const rzp = res?.razorpayResult ?? res?.data?.razorpayResult;
      const created = (rzp?.results || []).filter((r: any) => r.status === 'created');
      const failed = (rzp?.results || []).filter((r: any) => r.status === 'failed');
      if (created.length || failed.length || (rzp && rzp.ok === false && rzp.message)) {
        toast({
          title: failed.length || rzp?.ok === false ? 'Razorpay subscription not created' : 'Razorpay autopay created',
          description: failed.length || rzp?.ok === false
            ? `${failed.map((r: any) => r.message).join('; ') || rzp?.message}. Retry from the order's subscription button.`
            : 'The mandate link was sent to the student by Razorpay. It is also on the order subscription button.',
          variant: failed.length || rzp?.ok === false ? 'destructive' : undefined,
        });
      }
      onApproved();
      onClose();
    } catch (error: any) {
      const { message, errors } = extractApiError(error, 'Failed to approve the order');
      toast({ title: 'Cannot approve', description: errors.length ? `${message}: ${errors.join('; ')}` : message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!order} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-600" /> Final approval
          </DialogTitle>
          <DialogDescription>
            {order?.studentName} · {order?.courseName || 'Course'}
            <br />
            The invoice will be emailed to the student and the counsellor.
            {!order?.managerApproved && ' This also marks the manager step.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <p className="text-sm font-semibold text-slate-800">Create this student on Upskillab LMS?</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setCreateLms(true)}
              className={cn(
                'rounded-xl border p-3 text-left text-sm transition',
                createLms === true ? 'border-emerald-500 bg-emerald-50 ring-1 ring-emerald-500' : 'border-slate-200 hover:bg-slate-50',
              )}
            >
              <span className="flex items-center gap-1.5 font-semibold text-slate-800">
                <GraduationCap className="h-4 w-4 text-emerald-600" /> Yes, create LMS user
              </span>
              <span className="mt-1 block text-xs text-slate-500">
                Sent to Upskillab for its admin's approval; the login is emailed after that.
              </span>
            </button>
            <button
              type="button"
              onClick={() => setCreateLms(false)}
              className={cn(
                'rounded-xl border p-3 text-left text-sm transition',
                createLms === false ? 'border-slate-500 bg-slate-50 ring-1 ring-slate-500' : 'border-slate-200 hover:bg-slate-50',
              )}
            >
              <span className="font-semibold text-slate-800">No, only approve</span>
              <span className="mt-1 block text-xs text-slate-500">You can create the LMS user later from the order.</span>
            </button>
          </div>
          {createLms && (
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="mb-2 text-xs text-slate-600">
                Student email: <span className="font-medium text-slate-800">{order?.email || '—'}</span>
              </p>
              <BatchPicker courseName={order?.courseName} value={batchId} onChange={setBatchId} />
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={approve} disabled={saving || createLms === null} className="bg-emerald-600 hover:bg-emerald-700">
            {saving && <Loader2 className="mr-1 h-4 w-4 animate-spin" />} Approve
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Status badge                                                        */
/* ------------------------------------------------------------------ */

export function LmsBadge({ lms, className }: { lms?: OrderLmsInfo; className?: string }) {
  if (!lms) return null;
  if (!lms.lmsOrderId) {
    return (
      <Badge variant="outline" className={cn('border-rose-200 bg-rose-50 text-[10px] text-rose-700', className)} title={lms.error}>
        LMS failed
      </Badge>
    );
  }
  const s = String(lms.lmsStatus || 'PENDING').toUpperCase();
  const style =
    s === 'APPROVED'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
      : s === 'REJECTED'
        ? 'border-rose-200 bg-rose-50 text-rose-700'
        : 'border-amber-200 bg-amber-50 text-amber-700';
  const label = s === 'APPROVED' ? 'LMS active' : s === 'REJECTED' ? 'LMS rejected' : 'LMS pending';
  return (
    <Badge
      variant="outline"
      className={cn('text-[10px]', style, lms.error && 'ring-1 ring-rose-300', className)}
      title={lms.error ? `Last sync failed: ${lms.error}` : `Upskillab: ${s}`}
    >
      {label}
    </Badge>
  );
}

/* ------------------------------------------------------------------ */
/* Panel for the order view (send / retry / sync / status)             */
/* ------------------------------------------------------------------ */

export function OrderLmsPanel({
  order,
  approved,
  canManage,
  onChanged,
}: {
  order: OrderLike;
  approved: boolean;
  canManage: boolean;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState<'' | 'send' | 'sync' | 'status'>('');
  const [showSend, setShowSend] = useState(false);
  const [batchId, setBatchId] = useState('');
  const lms = order.lms;
  const linked = !!lms?.lmsOrderId;

  const run = async (kind: 'send' | 'sync' | 'status') => {
    try {
      setBusy(kind);
      let res: any;
      if (kind === 'send') res = await postDataHandlerWithToken(ApiConfig.orderLmsSend(order._id), { lmsBatchId: batchId || undefined }, true);
      if (kind === 'sync') res = await postDataHandlerWithToken(ApiConfig.orderLmsSync(order._id), {}, true);
      if (kind === 'status') res = await getDataHandlerWithToken(ApiConfig.orderLmsStatus(order._id), null, null, true);
      const r = res?.data && res?.ok === undefined ? res.data : res;
      if (kind === 'status') {
        toast({ title: 'Upskillab status', description: `${r?.status || 'Unknown'}${r?.credentialsSentAt ? ' · login emailed' : ''}` });
      } else {
        toast({
          title: r?.ok ? (kind === 'send' ? 'Sent to Upskillab' : 'Amounts updated on Upskillab') : 'Upskillab request failed',
          description: r?.ok ? r?.message : r?.error || r?.message,
          variant: r?.ok ? undefined : 'destructive',
        });
      }
      if (kind === 'send' && r?.ok) setShowSend(false);
      onChanged();
    } catch (error: any) {
      toast({ title: 'Upskillab', description: extractApiError(error, 'Request failed').message, variant: 'destructive' });
    } finally {
      setBusy('');
    }
  };

  if (!approved && !lms) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <GraduationCap className="h-4 w-4 text-indigo-600" />
          <span className="text-sm font-semibold text-slate-800">Upskillab LMS</span>
          {lms ? <LmsBadge lms={lms} /> : <span className="text-xs text-slate-500">Not created</span>}
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-1.5">
            {linked && (
              <>
                <Button size="sm" variant="outline" className="h-7 gap-1 px-2 text-xs" disabled={!!busy} onClick={() => run('status')}>
                  {busy === 'status' ? <Loader2 className="h-3 w-3 animate-spin" /> : <ShieldCheck className="h-3 w-3" />} Status
                </Button>
                <Button size="sm" variant="outline" className="h-7 gap-1 px-2 text-xs" disabled={!!busy} onClick={() => run('sync')}>
                  {busy === 'sync' ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />} Sync amounts
                </Button>
              </>
            )}
            {!linked && approved && (
              <Button size="sm" variant="outline" className="h-7 gap-1 px-2 text-xs" disabled={!!busy} onClick={() => setShowSend((v) => !v)}>
                <Send className="h-3 w-3" /> {lms ? 'Retry' : 'Create LMS user'}
              </Button>
            )}
          </div>
        )}
      </div>

      {lms && (
        <div className="mt-2 grid grid-cols-1 gap-1 text-xs text-slate-600 sm:grid-cols-2">
          {lms.sentAt && <span>Sent: {fmtDate(lms.sentAt)}{lms.existingUser ? ' (existing student)' : ''}</span>}
          {lms.batchCode && <span>Batch: {lms.batchCode}</span>}
          {lms.lastSyncedAt && (
            <span>
              Last sync: {fmtDate(lms.lastSyncedAt)} · ₹{Number(lms.lastSyncedReceived || 0).toLocaleString('en-IN')} of ₹
              {Number(lms.lastSyncedFinalFee || 0).toLocaleString('en-IN')}
            </span>
          )}
          {lms.error && <span className="text-rose-600 sm:col-span-2">Error: {lms.error}</span>}
        </div>
      )}

      {showSend && !linked && (
        <div className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-white p-3">
          <BatchPicker courseName={order.courseName} value={batchId} onChange={setBatchId} />
          <Button size="sm" className="h-8 gap-1" disabled={!!busy} onClick={() => run('send')}>
            {busy === 'send' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />} Send to Upskillab
          </Button>
        </div>
      )}
      {linked && (
        <p className="mt-2 text-[11px] text-slate-500">
          Payments added here (payment links, dues, loans) update the amount on Upskillab automatically.
        </p>
      )}
    </div>
  );
}
