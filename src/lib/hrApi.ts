import axios from 'axios';
import { useEffect, useState } from 'react';
import ApiConfig from '@/config/apiConfig';

/**
 * Small API client for the HR / payroll screens. Uses the login token from
 * localStorage (the shared putDataHandlerWithToken reads sessionStorage,
 * which is never set, so PUT calls through it fail).
 */
const base = () => ApiConfig.url;

const headers = (json = true) => {
  const token = localStorage.getItem('access_token');
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(json ? { 'Content-Type': 'application/json' } : {}),
  };
};

const unwrap = async <T>(p: Promise<any>): Promise<T> => {
  try {
    const res = await p;
    return res.data as T;
  } catch (e: any) {
    throw e?.response?.data || e;
  }
};

export const hrApi = {
  get: <T = any>(path: string, params?: Record<string, any>) =>
    unwrap<T>(axios.get(`${base()}${path}`, { params: cleanParams(params), headers: headers() })),
  post: <T = any>(path: string, body?: any) => unwrap<T>(axios.post(`${base()}${path}`, body ?? {}, { headers: headers() })),
  put: <T = any>(path: string, body?: any) => unwrap<T>(axios.put(`${base()}${path}`, body ?? {}, { headers: headers() })),
  patch: <T = any>(path: string, body?: any) => unwrap<T>(axios.patch(`${base()}${path}`, body ?? {}, { headers: headers() })),
  del: <T = any>(path: string) => unwrap<T>(axios.delete(`${base()}${path}`, { headers: headers() })),
  /** Upload one file to S3 via the HR upload endpoint; returns { url, originalName }. */
  upload: async (file: File, folder: 'documents' | 'expenses' | 'letters', opts: { timeout?: number; onProgress?: (percent: number) => void } = {}) => {
    const form = new FormData();
    form.append('file', file);
    const res: any = await unwrap(
      axios.post(`${base()}/hr/upload`, form, {
        params: { folder },
        headers: headers(false),
        timeout: opts.timeout ?? 120_000,
        onUploadProgress: opts.onProgress ? (ev) => opts.onProgress!(ev.total ? Math.round((ev.loaded / ev.total) * 100) : 0) : undefined,
      }),
    );
    return res?.data as { url: string; originalName: string; fileName: string };
  },
};

function cleanParams(params?: Record<string, any>) {
  if (!params) return undefined;
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '' || v === 'all') continue;
    out[k] = v;
  }
  return out;
}

export const errMsg = (e: any, fallback: string) => {
  const m = e?.message ?? e?.data?.message;
  return Array.isArray(m) ? m.join(', ') : typeof m === 'string' && m ? m : fallback;
};

export const inr = (n?: number | null) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
export const fmtDate = (d?: string | Date | null) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
export const fmtDateTime = (d?: string | Date | null) =>
  d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
export const todayKey = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
/** 'YYYY-MM' of the previous month (payroll is normally run for last month). */
export const lastMonthKey = () => {
  const [y, m] = todayKey().split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
};
export const thisMonthKey = () => todayKey().slice(0, 7);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthLabel = (key?: string | null) => {
  if (!key || !/^\d{4}-\d{2}$/.test(key)) return key || '—';
  const [y, m] = key.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
};
/** Last `count` months, newest first, as { value, label }. */
export const recentMonths = (count = 18) => {
  const [y, m] = todayKey().split('-').map(Number);
  const out: { value: string; label: string }[] = [];
  for (let i = 0; i < count; i += 1) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    out.push({ value: key, label: monthLabel(key) });
  }
  return out;
};

export function downloadCsv(filename: string, headersRow: string[], rows: (string | number | null | undefined)[][]) {
  const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = `﻿${[headersRow, ...rows].map((r) => r.map(q).join(',')).join('\r\n')}`;
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/* ------------------------------------------------------------------ */
/* access                                                              */
/* ------------------------------------------------------------------ */

export interface HrAccess {
  loaded: boolean;
  isAdmin: boolean;
  hr: { dashboard: boolean; allUsers: boolean; approveExit: boolean; manageDocuments: boolean; manageExpenses: boolean; reports: boolean; hasTeam: boolean };
  payroll: {
    read: boolean;
    manageSettings: boolean;
    manageStructures: boolean;
    approveStructures: boolean;
    runPayroll: boolean;
    approvePayroll: boolean;
    managePayments: boolean;
    payslips: boolean;
    reports: boolean;
  };
}

const EMPTY_ACCESS: HrAccess = {
  loaded: false,
  isAdmin: false,
  hr: { dashboard: false, allUsers: false, approveExit: false, manageDocuments: false, manageExpenses: false, reports: false, hasTeam: false },
  payroll: {
    read: false,
    manageSettings: false,
    manageStructures: false,
    approveStructures: false,
    runPayroll: false,
    approvePayroll: false,
    managePayments: false,
    payslips: false,
    reports: false,
  },
};

let cached: { at: number; value: HrAccess } | null = null;
let inflight: Promise<HrAccess> | null = null;

export async function loadHrAccess(force = false): Promise<HrAccess> {
  if (!force && cached && Date.now() - cached.at < 60_000) return cached.value;
  if (!inflight) {
    inflight = Promise.all([hrApi.get('/hr/access'), hrApi.get('/payroll/access')])
      .then(([h, p]: any[]) => {
        const value: HrAccess = { loaded: true, isAdmin: !!h?.isAdmin, hr: { ...EMPTY_ACCESS.hr, ...h }, payroll: { ...EMPTY_ACCESS.payroll, ...p } };
        cached = { at: Date.now(), value };
        return value;
      })
      .catch(() => ({ ...EMPTY_ACCESS, loaded: true }))
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

export function useHrAccess() {
  const [access, setAccess] = useState<HrAccess>(cached?.value || EMPTY_ACCESS);
  useEffect(() => {
    let alive = true;
    loadHrAccess().then((a) => alive && setAccess(a));
    return () => {
      alive = false;
    };
  }, []);
  return access;
}

/** Employees for pickers (all for HR, own team for managers). */
export function useEmployeeOptions(enabled = true, scope?: 'team') {
  const [list, setList] = useState<{ _id: string; name: string; employeeId?: number; status?: string }[]>([]);
  useEffect(() => {
    if (!enabled) return;
    hrApi.get('/hr/employees', scope ? { scope } : undefined).then((r: any) => setList(Array.isArray(r) ? r : [])).catch(() => setList([]));
  }, [enabled, scope]);
  return list;
}
