import { ReactNode, useRef, useState } from 'react';
import { toast } from 'sonner';
import { FileText, Loader2, Paperclip, Upload, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SearchableDropdown } from '@/components/ui/searchable-dropdown';
import { errMsg, hrApi, recentMonths } from '@/lib/hrApi';

export function PageHeader({ title, subtitle, icon: Icon, actions }: { title: string; subtitle?: string; icon?: any; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-tight text-slate-900">
          {Icon && <Icon className="h-6 w-6 text-orange-500" />} {title}
        </h1>
        {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

const TONE: Record<string, string> = {
  // generic
  pending: 'bg-amber-50 text-amber-700 ring-amber-200',
  submitted: 'bg-amber-50 text-amber-700 ring-amber-200',
  draft: 'bg-slate-100 text-slate-600 ring-slate-200',
  reviewed: 'bg-blue-50 text-blue-700 ring-blue-200',
  pending_approval: 'bg-violet-50 text-violet-700 ring-violet-200',
  approved: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  paid: 'bg-teal-50 text-teal-700 ring-teal-200',
  closed: 'bg-teal-50 text-teal-700 ring-teal-200',
  rejected: 'bg-red-50 text-red-700 ring-red-200',
  withdrawn: 'bg-slate-100 text-slate-500 ring-slate-200',
  cancelled: 'bg-slate-100 text-slate-500 ring-slate-200',
  on_hold: 'bg-orange-50 text-orange-700 ring-orange-200',
  active: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  inactive: 'bg-slate-100 text-slate-500 ring-slate-200',
  probation: 'bg-blue-50 text-blue-700 ring-blue-200',
  resigned: 'bg-red-50 text-red-700 ring-red-200',
};
const LABEL: Record<string, string> = { pending_approval: 'Waiting approval', on_hold: 'On hold', closed: 'Paid / closed' };

export function StatusPill({ status, label }: { status?: string | null; label?: string }) {
  const s = status || 'pending';
  return (
    <span className={cn('inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ring-1 ring-inset', TONE[s] || TONE.draft)}>
      {label || LABEL[s] || s.replace(/_/g, ' ')}
    </span>
  );
}

export function Card({ title, subtitle, actions, children, className, bodyClassName }: { title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <div className={cn('rounded-xl border border-slate-200 bg-white shadow-sm', className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <div>
            {title && <p className="text-sm font-semibold text-slate-800">{title}</p>}
            {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={cn('p-4', bodyClassName)}>{children}</div>
    </div>
  );
}

export function Empty({ text, icon: Icon = FileText }: { text: string; icon?: any }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-sm text-slate-400">
      <Icon className="h-8 w-8 text-slate-300" />
      {text}
    </div>
  );
}

export function Spinner() {
  return (
    <div className="flex justify-center py-12">
      <Loader2 className="h-6 w-6 animate-spin text-orange-500" />
    </div>
  );
}

export function MonthSelect({ value, onChange, className, count = 18 }: { value: string; onChange: (v: string) => void; className?: string; count?: number }) {
  const months = recentMonths(count);
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className={cn('h-9 w-44 rounded-xl bg-white', className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {months.map((m) => (
          <SelectItem key={m.value} value={m.value}>
            {m.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function EmployeePicker({
  employees,
  value,
  onChange,
  placeholder = 'Select employee',
  allowAll,
  className,
}: {
  employees: { _id: string; name: string; employeeId?: number; status?: string }[];
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  allowAll?: boolean;
  className?: string;
}) {
  const options = [
    ...(allowAll ? [{ value: 'all', label: 'All employees' }] : []),
    ...employees.map((e) => ({
      value: e._id,
      label: `${e.name}${e.employeeId ? ` (${e.employeeId})` : ''}${e.status && e.status !== 'active' ? ` · ${e.status}` : ''}`,
      empId: e.employeeId ? String(e.employeeId) : undefined,
    })),
  ];
  return (
    <div className={cn('min-w-[220px]', className)}>
      <SearchableDropdown options={options} value={value} onValueChange={onChange} placeholder={placeholder} searchPlaceholder="Search name or ID…" />
    </div>
  );
}

/** Upload one or more files to the HR store; shows the uploaded list. */
export function FileUploadField({
  folder,
  files,
  onChange,
  multiple,
  accept = '.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx',
  label = 'Upload file',
}: {
  folder: 'documents' | 'expenses';
  files: { url: string; name: string }[];
  onChange: (files: { url: string; name: string }[]) => void;
  multiple?: boolean;
  accept?: string;
  label?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const pick = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true);
    try {
      const uploaded: { url: string; name: string }[] = [];
      for (const f of Array.from(list)) {
        if (f.size > 10 * 1024 * 1024) {
          toast.error(`${f.name} is larger than 10 MB`);
          continue;
        }
        const res = await hrApi.upload(f, folder);
        uploaded.push({ url: res.url, name: res.originalName || f.name });
      }
      onChange(multiple ? [...files, ...uploaded] : uploaded.slice(0, 1));
    } catch (e: any) {
      toast.error(errMsg(e, 'Upload failed'));
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = '';
    }
  };
  return (
    <div className="space-y-2">
      <input ref={ref} type="file" className="hidden" accept={accept} multiple={multiple} onChange={(e) => pick(e.target.files)} />
      <Button type="button" variant="outline" size="sm" className="rounded-lg" disabled={busy} onClick={() => ref.current?.click()}>
        {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
        {busy ? 'Uploading…' : label}
      </Button>
      {files.length > 0 && (
        <ul className="space-y-1">
          {files.map((f, i) => (
            <li key={f.url} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs">
              <Paperclip className="h-3.5 w-3.5 text-slate-400" />
              <a href={f.url} target="_blank" rel="noreferrer" className="flex-1 truncate text-blue-600 hover:underline">
                {f.name}
              </a>
              <button type="button" className="text-slate-400 hover:text-red-600" onClick={() => onChange(files.filter((_, idx) => idx !== i))}>
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Th({ children, right, className }: { children?: ReactNode; right?: boolean; className?: string }) {
  return <th className={cn('whitespace-nowrap px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500', right ? 'text-right' : 'text-left', className)}>{children}</th>;
}

export function Td({ children, right, className, colSpan }: { children?: ReactNode; right?: boolean; className?: string; colSpan?: number }) {
  return (
    <td colSpan={colSpan} className={cn('px-3 py-2.5 align-middle', right && 'text-right tabular-nums', className)}>
      {children}
    </td>
  );
}

export function TableWrap({ children, minWidth = 820 }: { children: ReactNode; minWidth?: number }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
      <table className="w-full text-sm" style={{ minWidth }}>
        {children}
      </table>
    </div>
  );
}
