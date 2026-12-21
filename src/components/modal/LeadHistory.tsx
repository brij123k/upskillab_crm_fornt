import React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Loader2, FileText, Calendar, Phone, User, RefreshCw, Clock, MessageSquare, Users, TrendingUp, Mail, Video, ClipboardList, ShoppingCart } from 'lucide-react';
import { cn } from '@/lib/utils';
import { OrderDetailsDialog } from '@/components/orders/OrderDetailsDialog';

interface HistoryActionBy {
  _id: string;
  name: string;
  email: string;
}

interface HistoryUser {
  _id: string;
  name: string;
  email: string;
}

interface LeadHistoryType {
  _id: string;
  leadId: string;
  actionType: string;
  meet_log?: any;
  actionBy: HistoryActionBy | null;
  fromUser?: HistoryUser;
  toUser?: HistoryUser;
  changes: any;
  reason?: string;
  createdAt: string;
  updatedAt: string;
  __v: number;
}

interface LeadHistoryModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  leadHistory: LeadHistoryType[];
  loadingHistory: boolean;
  selectedLeadName?: string;
  onRefresh: () => void;
  /** Optional lead summary shown above the timeline (e.g. from a report drill-down). */
  details?: React.ReactNode;
  title?: string;
}

export function LeadHistoryTimeline({
  leadHistory,
  loadingHistory,
}: {
  leadHistory: LeadHistoryType[];
  loadingHistory: boolean;
}) {
  // Order entries open the complete order (MOM 2026-12-19)
  const [orderDetailsId, setOrderDetailsId] = React.useState<string | null>(null);
  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getActionIcon = (actionType: string) => {
    switch (actionType) {
      case 'created':
        return <FileText className="w-4 h-4 text-orange-600" />;
      case 'updated':
        return <RefreshCw className="w-4 h-4 text-orange-600" />;
      case 'call_log':
        return <Phone className="w-4 h-4 text-orange-600" />;
      case 'stage changed by calls':
      case 'stage_changed_by_calls':
      case 'stage_changed':
      case 'pool_added':
      case 'pool_changed':
        return <TrendingUp className="w-4 h-4 text-orange-600" />;
      case 'intraction Log':
        return <MessageSquare className="w-4 h-4 text-orange-600" />;
      case 'payment Log':
        return <ShoppingCart className="w-4 h-4 text-orange-600" />;
      case 'assigned':
      case 'reassigned':
      case 'pulled_back':
        return <Users className="w-4 h-4 text-orange-600" />;
      case 'lead_schedule':
        return <Calendar className="w-4 h-4 text-orange-600" />;
      case 'status_changed':
        return <TrendingUp className="w-4 h-4 text-orange-600" />;
      case 'meet_log':
        return <Video className="w-4 h-4 text-orange-600" />;
      case 'meet_log_feedback':
        return <ClipboardList className="w-4 h-4 text-orange-600" />;
      case 'order_log':
        return <ShoppingCart className="w-4 h-4 text-orange-600" />;
      default:
        return <FileText className="w-4 h-4 text-orange-600" />;
    }
  };

  const formatActionLabel = (actionType: string) => {
    switch (actionType) {
      case 'created':
        return 'Lead Created';
      case 'updated':
        return 'Lead Updated';
      case 'call_log':
        return 'Call Logged';
      case 'stage changed by calls':
      case 'stage_changed_by_calls':
        return 'Stage Changed (from call)';
      case 'stage_changed':
        return 'Stage Changed';
      case 'pool_added':
        return 'Added to Pool';
      case 'pool_changed':
        return 'Pool Changed';
      case 'intraction Log':
        return 'Interaction Logged';
      case 'payment Log':
        return 'Payment Link';
      case 'assigned':
        return 'Lead Assigned';
      case 'reassigned':
        return 'Lead Reassigned';
      case 'pulled_back':
        return 'Lead Pulled Back';
      case 'lead_schedule':
        return 'Meeting Scheduled';
      case 'status_changed':
        return 'Status Changed';
      case 'meet_log':
        return 'Meeting Conducted';
      case 'meet_log_feedback':
        return 'Meeting Feedback';
      case 'order_log':
        return 'Order';
      default:
        return actionType.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
    }
  };

  const formatDuration = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainingSeconds = seconds % 60;

    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    }
    if (minutes > 0) {
      return `${minutes}m ${remainingSeconds}s`;
    }
    return `${remainingSeconds}s`;
  };

  /** Small label / value cell used by every entry. */
  const Field = ({ label, value, wide }: { label: string; value: React.ReactNode; wide?: boolean }) =>
    value === undefined || value === null || value === '' ? null : (
      <div className={wide ? 'col-span-2' : undefined}>
        <div className="text-xs text-slate-400 uppercase tracking-wide">{label}</div>
        <div className="text-sm font-medium text-slate-800 mt-0.5 break-words">{value}</div>
      </div>
    );
  const Note = ({ label, text }: { label: string; text?: string }) =>
    text ? (
      <div className="pt-2 border-t border-slate-100">
        <div className="text-xs text-slate-400 uppercase tracking-wide">{label}</div>
        <div className="text-sm text-slate-600 mt-0.5 whitespace-pre-wrap">{text}</div>
      </div>
    ) : null;
  const StagePill = ({ name }: { name?: string }) =>
    name ? (
      <span className="inline-flex rounded-full bg-orange-50 px-2 py-0.5 text-xs font-medium text-orange-700 ring-1 ring-inset ring-orange-200">
        {name}
      </span>
    ) : null;
  /** Lead fields worth showing in an "updated" diff. */
  const LEAD_FIELDS: [string, string][] = [
    ['name', 'Name'],
    ['phone', 'Phone'],
    ['alternatePhone', 'Alternate phone'],
    ['email', 'Email'],
    ['city', 'City'],
    ['state', 'State'],
    ['source', 'Source'],
    ['status', 'Status'],
    ['stageName', 'Stage'],
    ['assignedToName', 'Assigned to'],
    ['courseInterested', 'Course'],
    ['qualification', 'Qualification'],
    ['remarks', 'Remarks'],
  ];
  const show = (v: any) => {
    if (v === undefined || v === null || v === '') return '—';
    if (typeof v === 'object') return Array.isArray(v) ? v.join(', ') : JSON.stringify(v);
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return formatDate(v);
    return String(v);
  };

  const renderChanges = (history: LeadHistoryType) => {
    const { actionType, reason, meet_log } = history;
    const changes: any = history.changes || {};

    switch (actionType) {
      case 'created':
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-4">
              {changes.name && (
                <div>
                  <div className="text-xs text-slate-400 uppercase tracking-wide">Name</div>
                  <div className="text-sm font-medium text-slate-800 mt-0.5">{changes.name}</div>
                </div>
              )}
              {changes.phone && (
                <div>
                  <div className="text-xs text-slate-400 uppercase tracking-wide">Phone</div>
                  <div className="text-sm font-medium text-slate-800 mt-0.5">{changes.phone}</div>
                </div>
              )}
              {changes.email && (
                <div>
                  <div className="text-xs text-slate-400 uppercase tracking-wide">Email</div>
                  <div className="text-sm font-medium text-slate-800 mt-0.5">{changes.email}</div>
                </div>
              )}
              {changes.source && (
                <div>
                  <div className="text-xs text-slate-400 uppercase tracking-wide">Source</div>
                  <div className="text-sm font-medium text-slate-800 mt-0.5">{changes.source}</div>
                </div>
              )}
              <Field label="City / State" value={[changes.city, changes.state].filter(Boolean).join(', ')} />
              <Field label="Stage" value={changes.stageName} />
              <Field label="Assigned to" value={changes.assignedToName} />
            </div>
            {reason && (
              <div className="pt-2 border-t border-slate-100">
                <div className="text-xs text-slate-400 uppercase tracking-wide">Reason</div>
                <div className="text-sm text-slate-600 mt-0.5">{reason}</div>
              </div>
            )}
          </div>
        );

      case 'call_log':
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-4">
              {changes.duration !== undefined && (
                <div>
                  <div className="text-xs text-slate-400 uppercase tracking-wide">Duration</div>
                  <div className="text-sm font-medium text-slate-800 mt-0.5">{formatDuration(changes.duration)}</div>
                </div>
              )}
              {changes.startedAt && (
                <div>
                  <div className="text-xs text-slate-400 uppercase tracking-wide">Started At</div>
                  <div className="text-sm font-medium text-slate-800 mt-0.5">{formatDate(changes.startedAt)}</div>
                </div>
              )}
              <Field label="Stage set" value={changes.stageName && <StagePill name={changes.stageName} />} />
              <Field label="Call status" value={changes.status || changes.callStatus} />
              <Field label="Direction" value={changes.direction || changes.callType} />
              <Field label="Number" value={changes.customerNumber || changes.phone} />
            </div>
            {changes.outcome && (
              <div className="pt-2 border-t border-slate-100">
                <div className="text-xs text-slate-400 uppercase tracking-wide">Outcome</div>
                <div className="text-sm text-slate-600 mt-0.5">{changes.outcome}</div>
              </div>
            )}
            {reason && reason !== changes.outcome && (
              <div className="pt-2 border-t border-slate-100">
                <div className="text-xs text-slate-400 uppercase tracking-wide">Notes</div>
                <div className="text-sm text-slate-600 mt-0.5">{reason}</div>
              </div>
            )}
          </div>
        );

      case 'intraction Log':
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Interaction at" value={changes.interactionAt ? formatDate(changes.interactionAt) : undefined} />
              <Field label="Via" value={changes.source ? String(changes.source).replace(/_/g, ' ') : undefined} />
              <Field
                label="Stage set"
                value={changes.stageName ? <StagePill name={changes.stageName} /> : changes.stageId ? 'Stage updated' : undefined}
              />
              <Field label="Logged for" value={changes.userName} />
            </div>
            <Note label="Outcome" text={changes.outcome || reason} />
          </div>
        );

      case 'payment Log':
        return (
          <div className="space-y-3">
            <div className="text-sm text-slate-700">{reason || 'Payment link generated'}</div>
          </div>
        );

      case 'reassigned':
      case 'pulled_back':
        return (
          <div className="space-y-3">
            <div className="flex items-center flex-wrap gap-1 text-sm">
              <span className="text-slate-600">{actionType === 'pulled_back' ? 'Pulled back from' : 'Reassigned from'}</span>
              <span className="font-medium text-orange-700">
                {history.fromUser?.name || changes.assignedTo?.fromName || 'Unassigned'}
              </span>
              <span className="text-slate-600">to</span>
              <span className="font-medium text-orange-700">{history.toUser?.name || changes.assignedTo?.toName || 'Unassigned'}</span>
            </div>
            <Note label="Reason" text={reason || changes.reason} />
          </div>
        );

      case 'stage changed by calls':
      case 'stage_changed_by_calls':
      case 'stage_changed':
      case 'status_changed':
      case 'pool_added':
      case 'pool_changed':
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 p-3 bg-orange-50 rounded-lg">
        <span className="text-sm font-medium text-slate-700">{changes.status?.from || changes.stage?.from || 'Unknown'}</span>
        <TrendingUp className="w-4 h-4 text-orange-500" />
        <span className="text-sm font-medium text-slate-700">{changes.status?.to || changes.stage?.to || 'Unknown'}</span>
      </div>
      {reason && (
        <div className="pt-2 border-t border-slate-100">
          <div className="text-xs text-slate-400 uppercase tracking-wide">Reason</div>
          <div className="text-sm text-slate-600 mt-0.5">{reason}</div>
        </div>
      )}
    </div>
  );

      case 'assigned':
        return (
          <div className="space-y-3">
            <div className="flex items-center flex-wrap gap-1 text-sm">
              {history.fromUser ? (
                <>
                  <span className="text-slate-600">Reassigned from</span>
                  <span className="font-medium text-orange-700">{history.fromUser.name}</span>
                  <span className="text-slate-600">to</span>
                  <span className="font-medium text-orange-700">{history.toUser?.name}</span>
                </>
              ) : (
                <>
                  <span className="text-slate-600">Assigned to</span>
                  <span className="font-medium text-orange-700">{history.toUser?.name}</span>
                </>
              )}
            </div>
            {reason && (
              <div className="pt-2 border-t border-slate-100">
                <div className="text-xs text-slate-400 uppercase tracking-wide">Reason</div>
                <div className="text-sm text-slate-600 mt-0.5">{reason}</div>
              </div>
            )}
            <div className="text-xs text-slate-400">
              Modified by: {history.actionBy?.name || 'System'}
            </div>
          </div>
        );

      case 'lead_schedule':
        return (
          <div className="space-y-3">
            <div className="text-sm text-slate-700">{changes.message || 'Meeting Scheduled'}</div>
            {changes.scheduler && (
              <div>
                <div className="text-xs text-slate-400 uppercase tracking-wide">Scheduled On</div>
                <div className="text-sm font-medium text-slate-800 mt-0.5">{formatDate(changes.scheduler)}</div>
              </div>
            )}
          </div>
        );

      case 'updated':
        return (
          <div className="space-y-3">
            {changes.scheduler ? (
              <>
                <div className="text-sm text-slate-700">{changes.message || 'Meeting Scheduled'}</div>
                <div>
                  <div className="text-xs text-slate-400 uppercase tracking-wide">Scheduled on</div>
                  <div className="text-sm font-medium text-slate-800 mt-0.5">{formatDate(changes.scheduler)}</div>
                </div>
              </>
            ) : changes.from && changes.to ? (
              (() => {
                const diffs = LEAD_FIELDS.filter(([k]) => show(changes.from?.[k]) !== show(changes.to?.[k]));
                return diffs.length ? (
                  <div className="overflow-hidden rounded-lg border border-slate-200">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-400">
                        <tr>
                          <th className="px-3 py-1.5 text-left font-medium">Field</th>
                          <th className="px-3 py-1.5 text-left font-medium">Before</th>
                          <th className="px-3 py-1.5 text-left font-medium">After</th>
                        </tr>
                      </thead>
                      <tbody>
                        {diffs.map(([k, label]) => (
                          <tr key={k} className="border-t border-slate-100">
                            <td className="px-3 py-1.5 text-slate-500">{label}</td>
                            <td className="px-3 py-1.5 text-slate-500 line-through decoration-slate-300">{show(changes.from?.[k])}</td>
                            <td className="px-3 py-1.5 font-medium text-slate-800">{show(changes.to?.[k])}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="text-sm text-slate-600">Lead details were saved (no visible field changed)</div>
                );
              })()
            ) : (
              <div className="text-sm text-slate-600">Lead information was updated</div>
            )}
          </div>
        );

      case 'meet_log':
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-4">
              {changes.meetingType && (
                <div>
                  <div className="text-xs text-slate-400 uppercase tracking-wide">Meeting Type</div>
                  <div className="text-sm font-medium text-slate-800 mt-0.5">{changes.meetingType}</div>
                </div>
              )}
              {changes.duration !== undefined && (
                <div>
                  <div className="text-xs text-slate-400 uppercase tracking-wide">Duration</div>
                  <div className="text-sm font-medium text-slate-800 mt-0.5">{formatDuration(changes.duration)}</div>
                </div>
              )}
              {changes.startedAt && (
                <div className="col-span-2">
                  <div className="text-xs text-slate-400 uppercase tracking-wide">Started At</div>
                  <div className="text-sm font-medium text-slate-800 mt-0.5">{formatDate(changes.startedAt)}</div>
                </div>
              )}
            </div>
            {changes.outcome && (
              <div className="pt-2 border-t border-slate-100">
                <div className="text-xs text-slate-400 uppercase tracking-wide">Outcome</div>
                <div className="text-sm text-slate-600 mt-0.5">{changes.outcome}</div>
              </div>
            )}
            {changes.notes && (
              <div className="pt-2 border-t border-slate-100">
                <div className="text-xs text-slate-400 uppercase tracking-wide">Notes</div>
                <div className="text-sm text-slate-600 mt-0.5">{changes.notes}</div>
              </div>
            )}
          </div>
        );

      case 'meet_log_feedback':
        return (
          <div className="space-y-3">
            <div className="bg-orange-50 p-3 rounded-lg">
              <div className="text-xs text-orange-600 uppercase tracking-wide mb-1">Feedback</div>
              <div className="text-sm text-slate-700">{changes.feedback || reason}</div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              {meet_log?.meetingType && (
                <div>
                  <div className="text-xs text-slate-400 uppercase tracking-wide">Meeting Type</div>
                  <div className="text-sm font-medium text-slate-800 mt-0.5">{meet_log.meetingType}</div>
                </div>
              )}
              {meet_log?.duration !== undefined && (
                <div>
                  <div className="text-xs text-slate-400 uppercase tracking-wide">Duration</div>
                  <div className="text-sm font-medium text-slate-800 mt-0.5">{formatDuration(meet_log.duration)}</div>
                </div>
              )}
              {meet_log?.outcome && (
                <div className="col-span-2">
                  <div className="text-xs text-slate-400 uppercase tracking-wide">Outcome</div>
                  <div className="text-sm font-medium text-slate-800 mt-0.5">{meet_log.outcome}</div>
                </div>
              )}
              {meet_log?.startedAt && (
                <div className="col-span-2">
                  <div className="text-xs text-slate-400 uppercase tracking-wide">Started At</div>
                  <div className="text-sm font-medium text-slate-800 mt-0.5">{formatDate(meet_log.startedAt)}</div>
                </div>
              )}
            </div>
          </div>
        );

      case 'order_log': {
        const money = (n: any) =>
          new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(n) || 0);
        const day = (d: any) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
        const title: Record<string, string> = {
          registration: 'Order punched – Registration Done',
          admission: 'Order punched – Admission Done',
          converted: 'Order punched – Admission Done (registration completed)',
          updated: 'Order payments updated',
          manager_approved: 'Order approved by manager',
          approved: 'Order approved (final)',
          rejected: 'Order rejected',
          sent_back: 'Order sent back for correction',
        };
        const tone =
          changes?.event === 'rejected' ? 'text-rose-700' : changes?.event === 'sent_back' ? 'text-orange-700' : changes?.event?.includes('approved') ? 'text-emerald-700' : 'text-slate-800';
        return (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className={cn('text-sm font-medium', tone)}>{title[changes?.event] || changes?.title || 'Order'}</div>
              {changes?.orderId && (
                <Button size="sm" variant="outline" className="h-7 rounded-lg text-xs" onClick={() => setOrderDetailsId(String(changes.orderId))}>
                  <ShoppingCart className="mr-1 h-3.5 w-3.5" /> View full order
                </Button>
              )}
            </div>
            {changes?.remarks && (changes?.event === 'rejected' || changes?.event === 'sent_back') && (
              <div className="rounded-lg bg-orange-50 px-3 py-2 text-sm text-orange-800">Remarks: {changes.remarks}</div>
            )}
            <div className="grid grid-cols-2 gap-4">
              {changes?.courseName && (
                <div>
                  <div className="text-xs text-slate-400 uppercase tracking-wide">Course</div>
                  <div className="text-sm font-medium text-slate-800 mt-0.5">{changes.courseName}</div>
                </div>
              )}
              <div>
                <div className="text-xs text-slate-400 uppercase tracking-wide">Final fee</div>
                <div className="text-sm font-medium text-slate-800 mt-0.5">{money(changes?.finalFee)}</div>
              </div>
              {!!changes?.registrationAmount && (
                <div>
                  <div className="text-xs text-slate-400 uppercase tracking-wide">Registration payment</div>
                  <div className="text-sm font-medium text-slate-800 mt-0.5">
                    {money(changes.registrationAmount)}
                    {changes.registrationDate ? ` · ${day(changes.registrationDate)}` : ''}
                    {changes.registrationPaymentMode ? ` · ${changes.registrationPaymentMode}` : ''}
                  </div>
                </div>
              )}
              {(changes?.admissionPaymentDate || changes?.admissionPaymentMode) && (
                <div>
                  <div className="text-xs text-slate-400 uppercase tracking-wide">Admission payment</div>
                  <div className="text-sm font-medium text-slate-800 mt-0.5">
                    {[day(changes.admissionPaymentDate), changes.admissionPaymentMode].filter(Boolean).join(' · ')}
                  </div>
                </div>
              )}
              {changes?.punchedBy && (
                <div>
                  <div className="text-xs text-slate-400 uppercase tracking-wide">Punched by</div>
                  <div className="text-sm font-medium text-slate-800 mt-0.5">{changes.punchedBy}</div>
                </div>
              )}
              <div>
                <div className="text-xs text-slate-400 uppercase tracking-wide">Received so far</div>
                <div className="text-sm font-medium text-slate-800 mt-0.5">{money(changes?.amountReceived)}</div>
              </div>
              {Array.isArray(changes?.paymentModes) && changes.paymentModes.length > 0 && (
                <div className="col-span-2">
                  <div className="text-xs text-slate-400 uppercase tracking-wide">Payment sources</div>
                  <div className="text-sm text-slate-700 mt-0.5">{changes.paymentModes.join(', ')}</div>
                </div>
              )}
            </div>
            {reason && (
              <div className="pt-2 border-t border-slate-100">
                <div className="text-xs text-slate-400 uppercase tracking-wide">Order remark</div>
                <div className="text-sm text-slate-600 mt-0.5">{reason}</div>
              </div>
            )}
            <div className="text-xs text-slate-400">By: {history.actionBy?.name || 'System'}</div>
          </div>
        );
      }

      default: {
        // Unknown type: still show what was stored, never just the type name.
        const entries = Object.entries(changes).filter(
          ([k, v]) => v !== null && v !== undefined && v !== '' && !/^(_id|__v|leadId|userId|stageId|createdAt|updatedAt)$/.test(k),
        );
        return (
          <div className="space-y-3">
            {changes.status?.from !== undefined || changes.status?.to !== undefined ? (
              <div className="flex items-center gap-3 p-3 bg-orange-50 rounded-lg">
                <span className="text-sm font-medium text-slate-700">{show(changes.status?.from)}</span>
                <TrendingUp className="w-4 h-4 text-orange-500" />
                <span className="text-sm font-medium text-slate-700">{show(changes.status?.to)}</span>
              </div>
            ) : entries.length ? (
              <div className="grid grid-cols-2 gap-4">
                {entries.slice(0, 12).map(([k, v]) => (
                  <Field
                    key={k}
                    label={k.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ')}
                    value={k === 'stageName' ? <StagePill name={String(v)} /> : show(v)}
                  />
                ))}
              </div>
            ) : null}
            <Note label="Reason" text={reason} />
          </div>
        );
      }
    }
  };

  return (
    <>
          {loadingHistory ? (
            <div className="flex items-center justify-center py-16">
              <div className="text-center">
                <Loader2 className="w-8 h-8 animate-spin mx-auto text-orange-400" />
                <p className="mt-3 text-sm text-slate-500">Loading history...</p>
              </div>
            </div>
          ) : leadHistory.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16">
              <FileText className="w-12 h-12 text-slate-300 mb-4" />
              <h3 className="text-base font-medium text-slate-700 mb-1">No history found</h3>
              <p className="text-sm text-slate-400 text-center">No activity recorded for this lead yet.</p>
            </div>
          ) : (
            <div className="relative">
              {/* Timeline vertical line */}
              <div className="absolute left-[21px] top-0 bottom-0 w-px bg-slate-200" />

              {leadHistory.map((history, idx) => (
                <div key={history._id} className="relative pl-12 pb-6 last:pb-0">
                  {/* Timeline dot with orange accent */}
                  <div className="absolute left-[13px] top-1.5 w-3 h-3 rounded-full bg-orange-500 ring-4 ring-white z-10" />

                  {/* Card */}
                  <div className="bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow overflow-hidden">
                    <div className="p-4">
                      {/* Header with icon and action */}
                      <div className="flex items-start gap-3 mb-3">
                        <div className="p-2 bg-orange-50 rounded-lg">
                          {getActionIcon(history.actionType)}
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center flex-wrap gap-2">
                            <span className="text-sm font-semibold text-orange-700">
                              {formatActionLabel(history.actionType)}
                            </span>
                            <span className="text-xs text-slate-400">•</span>
                            <span className="text-sm text-slate-600">
                              by <span className="font-medium text-slate-800">{history.actionBy?.name || 'System'}</span>
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 mt-1">
                            <Clock className="w-3 h-3 text-slate-400" />
                            <span className="text-xs text-slate-500">{formatDate(history.createdAt)}</span>
                          </div>
                        </div>
                      </div>

                      {/* Changes content */}
                      {renderChanges(history)}

                      {/* Footer with user info */}
                      <div className="mt-4 pt-3 border-t border-slate-100">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 text-xs">
                          <div className="flex items-center gap-1.5">
                            <User className="w-3 h-3 text-slate-400" />
                            <span className="text-slate-500">{history.actionBy?.name || 'System'}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Mail className="w-3 h-3 text-slate-400" />
                            <span className="text-slate-500 truncate">{history.actionBy?.email || ''}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
      <OrderDetailsDialog orderId={orderDetailsId} open={!!orderDetailsId} onOpenChange={(v) => !v && setOrderDetailsId(null)} />
    </>
  );
}

/** History as a dialog (Leads table "History" action, orders). */
export function LeadHistoryModal({
  open,
  onOpenChange,
  leadHistory,
  loadingHistory,
  selectedLeadName,
  onRefresh,
  details,
  title = 'Lead History',
}: LeadHistoryModalProps) {
  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[100dvh] max-h-[100dvh] w-screen max-w-none flex-col gap-0 overflow-hidden rounded-none p-0 shadow-xl sm:h-auto sm:max-h-[90vh] sm:w-[95vw] sm:max-w-4xl sm:rounded-2xl">
        {/* Header */}
        <div className="shrink-0 border-b border-slate-100 bg-white px-4 py-3 pr-12 sm:rounded-t-2xl sm:px-6 sm:py-5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <DialogTitle className="flex items-center gap-2 text-lg font-bold text-slate-800 sm:text-xl">
                <FileText className="w-5 h-5 text-orange-500" />
                {title}
              </DialogTitle>
              <DialogDescription className="mt-1 break-words text-xs text-slate-500 sm:text-sm">
                {selectedLeadName ? `Activity timeline for ${selectedLeadName}` : 'Lead activity timeline'}
              </DialogDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={onRefresh}
              disabled={loadingHistory}
              className="shrink-0 rounded-xl border-slate-200 hover:bg-slate-50 hover:border-orange-200 transition-colors"
            >
              {loadingHistory ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
            </Button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50/30 px-3 py-4 sm:px-6 sm:py-6">
          {details && <div className="mb-4 sm:mb-6">{details}</div>}
          <LeadHistoryTimeline leadHistory={leadHistory} loadingHistory={loadingHistory} />
        </div>

        {/* Footer */}
        <div className="shrink-0 border-t border-slate-100 bg-white px-4 py-3 sm:rounded-b-2xl sm:px-6 sm:py-4">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="w-full rounded-xl border-slate-200 hover:bg-slate-50 hover:border-orange-200 transition-colors"
          >
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
    </>
  );
}
