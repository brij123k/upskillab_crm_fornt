import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Loader2, FileText, User, BookOpen, History, IndianRupee } from 'lucide-react';
import ApiConfig from '@/config/apiConfig';
import { getDataHandlerWithToken } from '@/config/services';
import { PaymentBalanceSheet } from './PaymentBalanceSheet';
import {
  APPROVAL_ACTION_LABEL,
  APPROVAL_TONE,
  approvalStatusOf,
  fmtDate,
  inr,
  openOrderReceipt,
} from '@/lib/orderWorkflow';
import { cn } from '@/lib/utils';

interface Props {
  orderId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Complete details of one order (student, course, fee, approval trail and the
 * payment balance sheet). Opened from lead history, reports and approval pop-ups.
 */
export function OrderDetailsDialog({ orderId, open, onOpenChange }: Props) {
  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !orderId) return;
    let alive = true;
    setLoading(true);
    setError('');
    setOrder(null);
    getDataHandlerWithToken(ApiConfig.getOrderById(orderId), {}, null, true)
      .then((res: any) => alive && setOrder(res?.data || res))
      .catch((e: any) => alive && setError(e?.message || 'Could not load the order'))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [open, orderId]);

  const status = order ? approvalStatusOf(order) : null;
  const counsellor = order?.counsellorId?.name || order?.counsellorName;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="h-[100dvh] max-h-[100dvh] w-screen max-w-none overflow-y-auto rounded-none p-4 sm:h-auto sm:max-h-[90vh] sm:w-[95vw] sm:max-w-4xl sm:rounded-2xl sm:p-6">
        <DialogHeader className="pr-8 text-left">
          <DialogTitle className="flex flex-wrap items-center gap-2 text-base sm:text-lg">
            Order details
            {status && (
              <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset', APPROVAL_TONE[status])}>{status}</span>
            )}
            {order?.orderType && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">{order.orderType}</span>
            )}
          </DialogTitle>
          <DialogDescription className="break-words text-xs sm:text-sm">
            {order ? `Order #${String(order._id).slice(-8).toUpperCase()} · punched ${fmtDate(order.createdAt, true)}` : 'Loading…'}
          </DialogDescription>
        </DialogHeader>

        {loading && (
          <div className="flex items-center justify-center py-16 text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading order…
          </div>
        )}
        {error && <div className="rounded-lg bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}

        {order && (
          <div className="space-y-5">
            {(status === 'Sent Back' || status === 'Rejected') && order.approvalRemarks && (
              <div className="rounded-lg border border-orange-200 bg-orange-50 p-3 text-sm text-orange-800">
                <b>{status === 'Rejected' ? 'Rejection' : 'Correction'} remarks:</b> {order.approvalRemarks}
              </div>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              <Section icon={User} title="Student">
                <Row k="Name" v={order.studentName} />
                <Row k="Father's name" v={order.fatherName} />
                <Row k="Mobile" v={order.mobile} />
                <Row k="Email" v={order.email} />
                <Row k="Date of birth" v={fmtDate(order.dob)} />
                <Row k="Education" v={order.education} />
                <Row k="Address" v={[order.address, order.city, order.state].filter(Boolean).join(', ')} />
                <Row k="Lead ID" v={order.leadId ? `#${order.leadId}` : '—'} />
              </Section>
              <Section icon={BookOpen} title="Course & ownership">
                <Row k="Course" v={order.courseName} />
                <Row k="Vertical" v={order.courseVertical?.name} />
                <Row k="Duration" v={order.courseDuration} />
                <Row k="Credited to" v={counsellor} />
                <Row k="Punched by" v={order.createdByName || counsellor} />
                <Row k="Punched for" v={order.punchedFor === 'company' ? 'Company' : order.punchedFor === 'subordinate' ? 'Team member' : 'Self'} />
                <Row k="Order date" v={fmtDate(order.orderDate)} />
                {order.registrationAmount > 0 && (
                  <Row
                    k="Registration payment"
                    v={`${inr(order.registrationAmount)} on ${fmtDate(order.registrationDate)}${order.registrationPaymentMode ? ` · ${order.registrationPaymentMode}` : ''}`}
                  />
                )}
                {(order.admissionPaymentDate || order.admissionPaymentMode) && (
                  <Row
                    k="Admission payment"
                    v={[order.admissionPaymentDate ? fmtDate(order.admissionPaymentDate) : '', order.admissionPaymentMode || ''].filter(Boolean).join(' · ')}
                  />
                )}
                {order.admissionDate && <Row k="Admission date" v={fmtDate(order.admissionDate)} />}
              </Section>
            </div>

            <Section icon={IndianRupee} title="Fee">
              <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2 md:grid-cols-4">
                <Row k="Total fee" v={inr(order.totalFee)} />
                <Row k="Discount" v={inr(order.discount)} />
                <Row k="GST" v={order.GSTEnabled ? `${order.GSTPercentage ? `${order.GSTPercentage}% · ` : ''}${inr(order.GSTAmount)}` : 'Not applicable'} />
                <Row k="Final fee" v={<b>{inr(order.finalFee)}</b>} />
              </div>
            </Section>

            <div>
              <h4 className="mb-2 text-sm font-semibold text-slate-800">Payment details</h4>
              <PaymentBalanceSheet order={order} />
            </div>

            <Section icon={History} title="Approval trail">
              {(order.approvalHistory || []).length === 0 ? (
                <p className="text-sm text-slate-500">No approval steps recorded yet.</p>
              ) : (
                <ol className="space-y-2">
                  {[...order.approvalHistory].reverse().map((h: any, i: number) => (
                    <li key={i} className="flex gap-3 text-sm">
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-orange-500" />
                      <div>
                        <div className="font-medium text-slate-800">
                          {APPROVAL_ACTION_LABEL[h.action] || h.action}
                          {h.byName ? <span className="font-normal text-slate-500"> · {h.byName}</span> : null}
                        </div>
                        <div className="text-xs text-slate-500">{fmtDate(h.at, true)}</div>
                        {h.remarks && <div className="mt-0.5 text-slate-700">“{h.remarks}”</div>}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </Section>

            {order.remarks && (
              <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                <b>Order remarks:</b> {order.remarks}
              </div>
            )}

            <div className="flex justify-end">
              <Button variant="outline" className="w-full sm:w-auto" onClick={() => openOrderReceipt(order._id)}>
                <FileText className="mr-2 h-4 w-4" />
                {order.GSTEnabled ? 'Tax invoice (PDF)' : 'Fee receipt (PDF)'}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Section({ icon: Icon, title, children }: { icon: any; title: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl border border-slate-200 p-3 sm:p-4">
      <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-800">
        <Icon className="h-4 w-4 text-orange-500" /> {title}
      </h4>
      {children}
    </div>
  );
}

function Row({ k, v }: { k: string; v: any }) {
  return (
    <div className="flex justify-between gap-3 py-1 text-sm">
      <span className="shrink-0 text-slate-500">{k}</span>
      <span className="min-w-0 break-words text-right text-slate-800">{v === undefined || v === null || v === '' ? '—' : v}</span>
    </div>
  );
}

export default OrderDetailsDialog;
