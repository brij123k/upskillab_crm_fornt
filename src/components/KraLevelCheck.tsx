import { CheckCircle2, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface KraLevelResult {
  name: string;
  status: string;
  match?: 'all' | 'any';
  met: boolean;
  criteria: { metric: string; short?: string; label?: string; min: number; actual: number; met: boolean }[];
}

const STATUS_LABEL: Record<string, string> = {
  present: 'Present',
  half_day: 'Half Day',
  late: 'Late',
  other: 'Other',
  absent: 'Absent',
};

/** How a day was checked against the role's KRA levels (top to bottom). */
export function KraLevelCheck({ levels }: { levels?: KraLevelResult[] | null }) {
  if (!Array.isArray(levels) || !levels.length) return null;
  const firstMet = levels.findIndex((l) => l.met);
  return (
    <div className="border-t border-slate-200 pt-3">
      <p className="mb-2 text-xs font-semibold text-slate-500">KRA levels (checked in order)</p>
      <div className="space-y-1.5">
        {levels.map((l, i) => {
          const applied = i === firstMet;
          return (
            <div
              key={i}
              className={cn(
                'flex flex-wrap items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs',
                applied ? 'bg-emerald-50 ring-1 ring-emerald-200' : 'bg-slate-50',
              )}
            >
              {l.met ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : <XCircle className="h-3.5 w-3.5 text-slate-400" />}
              <span className="font-semibold text-slate-700">{l.name}</span>
              <span className="text-slate-400">→ {STATUS_LABEL[l.status] || l.status}</span>
              {applied && <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">Applied</span>}
              <span className="text-slate-300">|</span>
              {l.criteria.map((c, j) => (
                <span key={j} className={cn('tabular-nums', c.met ? 'text-emerald-700' : 'text-rose-600')}>
                  {j > 0 && <span className="mr-1 text-slate-400">{l.match === 'any' ? 'or' : '·'}</span>}
                  {c.short || c.label || c.metric} {c.actual}/{c.min}
                </span>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
