import axios from 'axios';
import ApiConfig from '@/config/apiConfig';

/** Order approval workflow (MOM 2026-12-19) – shared by the order page, pop-ups and reports. */
export type ApprovalStatus =
  | 'Pending Manager Approval'
  | 'Pending Admin Approval'
  | 'Approved'
  | 'Rejected'
  | 'Sent Back';

export const APPROVAL_STATUSES: ApprovalStatus[] = [
  'Pending Manager Approval',
  'Pending Admin Approval',
  'Approved',
  'Sent Back',
  'Rejected',
];

/** Same rule as the API (older orders have no approvalStatus). */
export function approvalStatusOf(order: any): ApprovalStatus {
  if (order?.Approved) return 'Approved';
  if (order?.approvalStatus === 'Rejected' || order?.approvalStatus === 'Sent Back') return order.approvalStatus;
  if (order?.managerApproved) return 'Pending Admin Approval';
  return 'Pending Manager Approval';
}

export const APPROVAL_TONE: Record<ApprovalStatus, string> = {
  'Pending Manager Approval': 'bg-amber-50 text-amber-700 ring-amber-200',
  'Pending Admin Approval': 'bg-sky-50 text-sky-700 ring-sky-200',
  Approved: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  'Sent Back': 'bg-orange-50 text-orange-700 ring-orange-200',
  Rejected: 'bg-rose-50 text-rose-700 ring-rose-200',
};

export const APPROVAL_ACTION_LABEL: Record<string, string> = {
  submitted: 'Submitted for approval',
  resubmitted: 'Corrected and resubmitted',
  manager_approved: 'Approved by manager',
  approved: 'Final approval (admin)',
  rejected: 'Rejected',
  sent_back: 'Sent back for correction',
};

export const inr = (n: any) => `₹${(Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export const fmtDate = (d: any, withTime = false) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
};

export const ageLabel = (hours?: number) => {
  const h = Number(hours) || 0;
  if (h < 1) return 'just now';
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ${h % 24}h ago`;
};

/** Opens the receipt / tax invoice PDF (auth header needed, so it is fetched as a blob). */
export async function openOrderReceipt(orderId: string) {
  const res = await axios.get(ApiConfig.orderInvoice(orderId), {
    responseType: 'blob',
    headers: { Authorization: `Bearer ${localStorage.getItem('access_token')}` },
  });
  const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Pop-ups listen to this to refresh at once (stage changed, order created, decision made). */
export const WORKFLOW_REFRESH_EVENT = 'crm:order-workflow-refresh';
export const refreshOrderWorkflow = () => window.dispatchEvent(new Event(WORKFLOW_REFRESH_EVENT));

export const REGISTRATION_DONE = 'Registration Done';
export const ADMISSION_DONE = 'Admission Done';
export const isOrderStage = (stageName?: string) => stageName === REGISTRATION_DONE || stageName === ADMISSION_DONE;

export const currentUserInfo = () => {
  try {
    const user = JSON.parse(localStorage.getItem('user') || 'null');
    const roleName = String(user?.role?.name || user?.roleName || '').toLowerCase();
    return {
      id: String(user?.id || user?._id || ''),
      isAdmin: roleName === 'admin' || !!user?.role?.isSuperAdmin,
    };
  } catch {
    return { id: '', isAdmin: false };
  }
};
