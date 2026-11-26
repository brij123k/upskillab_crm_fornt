import { useEffect, useRef, useState } from 'react';
import { Loader2, RotateCcw } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import ApiConfig from '@/config/apiConfig';
import { postDataHandlerWithToken } from '@/config/services';

export interface BreakupLine {
  key: string;
  name: string;
  percent?: number;
  monthly: number;
  annual: number;
  note?: string;
}

export interface SalaryBreakup {
  annualCtc: number;
  monthlyCtc: number;
  earnings: BreakupLine[];
  grossMonthly: number;
  grossAnnual: number;
  deductions: BreakupLine[];
  totalDeductionsMonthly: number;
  totalDeductionsAnnual: number;
  netMonthly: number;
  netAnnual: number;
  employerContributions: BreakupLine[];
  pfApplicable: boolean;
  esiApplicable: boolean;
  ptState: string | null;
  rulesVersion: number;
  /** % split used for this preview (template / company / custom). */
  components?: SalaryComponent[];
  componentsCustomized?: boolean;
}

export interface SalaryComponent {
  key: string;
  name: string;
  percent: number;
  pfEligible?: boolean;
  balancing?: boolean;
}

export const splitTotal = (list?: SalaryComponent[] | null) =>
  Math.round((list || []).reduce((s, c) => s + (Number(c.percent) || 0), 0) * 100) / 100;

export interface SalaryInput {
  annualCtc: number;
  ptState?: string;
  pfApplicable?: boolean;
  esiApplicable?: boolean | 'auto';
  tdsMonthly?: number;
  otherDeductions?: { name: string; amount: number }[];
  insuranceAnnual?: number;
  templateId?: string;
  /** Per-employee % split – overrides the template for this employee only. */
  customComponents?: SalaryComponent[];
}

/**
 * Lets HR change the % split for one employee after choosing a template.
 * `value` null = use the template / company split (`base`).
 */
export function ComponentSplitEditor({
  base,
  value,
  onChange,
}: {
  base?: SalaryComponent[] | null;
  value: SalaryComponent[] | null;
  onChange: (v: SalaryComponent[] | null) => void;
}) {
  const lastBase = useRef<SalaryComponent[] | null>(null);
  if (!value && base?.length) lastBase.current = base;
  const source = value || lastBase.current;
  const total = splitTotal(value);
  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
      <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
        <Checkbox
          checked={!!value}
          disabled={!source?.length}
          onCheckedChange={(v) => onChange(v === true && lastBase.current ? lastBase.current.map((c) => ({ ...c })) : null)}
        />
        Change salary split for this employee only
      </label>
      {!value ? (
        <p className="text-[11px] text-slate-500">{source?.length ? 'Using the template / company split. Tick to adjust the % for this employee – the template itself is not changed.' : 'Enter the CTC to load the split.'}</p>
      ) : (
        <>
          <div className="space-y-1.5">
            {value.map((c, i) => (
              <div key={c.key} className="flex items-center gap-2">
                <span className="flex-1 truncate text-xs text-slate-700" title={c.name}>{c.name}</span>
                <div className="relative w-20">
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    className="h-8 pr-5 text-right text-xs"
                    value={c.percent}
                    onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, percent: e.target.value === '' ? 0 : Number(e.target.value) } : x)))}
                  />
                  <span className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400">%</span>
                </div>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
            <span className={cn('font-semibold', total === 100 ? 'text-emerald-700' : 'text-red-600')}>Total {total}%{total !== 100 && ' (must be 100%)'}</span>
            <button type="button" className="flex items-center gap-1 text-slate-500 hover:text-orange-600" onClick={() => onChange(null)}>
              <RotateCcw className="h-3 w-3" /> Use template split
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export const inr = (n?: number | null) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

/** Live breakup from the server rules (debounced). */
export function useCtcPreview(input: SalaryInput | null) {
  const [data, setData] = useState<SalaryBreakup | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const seq = useRef(0);
  const key = JSON.stringify(input);

  useEffect(() => {
    if (!input || !(Number(input.annualCtc) > 0)) {
      setData(null);
      setError('');
      return;
    }
    const id = ++seq.current;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res: any = await postDataHandlerWithToken(ApiConfig.payrollPreview, input, true);
        if (id === seq.current) {
          setData(res);
          setError('');
        }
      } catch (e: any) {
        if (id === seq.current) setError(e?.message || 'Could not calculate the breakup');
      } finally {
        if (id === seq.current) setLoading(false);
      }
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { data, loading, error };
}

function Section({ title, lines, total, totalLabel, tone }: { title: string; lines: BreakupLine[]; total?: [number, number]; totalLabel?: string; tone?: 'red' | 'muted' }) {
  return (
    <>
      <tr className="bg-slate-50">
        <th colSpan={3} className="px-3 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">{title}</th>
      </tr>
      {lines.length === 0 && (
        <tr>
          <td colSpan={3} className="px-3 py-1.5 text-xs text-slate-400">None</td>
        </tr>
      )}
      {lines.map((l) => (
        <tr key={l.key} className="border-b border-slate-100">
          <td className="px-3 py-1.5">
            <span className="text-slate-700">{l.name}</span>
            {l.percent !== undefined && <span className="ml-1.5 text-[11px] text-slate-400">{l.percent}%</span>}
            {l.note && <p className="text-[11px] text-slate-400">{l.note}</p>}
          </td>
          <td className={cn('px-3 py-1.5 text-right tabular-nums', tone === 'red' && 'text-red-600', tone === 'muted' && 'text-slate-500')}>{inr(l.monthly)}</td>
          <td className={cn('px-3 py-1.5 text-right tabular-nums', tone === 'red' && 'text-red-600', tone === 'muted' && 'text-slate-500')}>{inr(l.annual)}</td>
        </tr>
      ))}
      {total && (
        <tr className="border-b border-slate-200 font-semibold">
          <td className="px-3 py-1.5 text-slate-800">{totalLabel}</td>
          <td className={cn('px-3 py-1.5 text-right tabular-nums', tone === 'red' && 'text-red-600')}>{inr(total[0])}</td>
          <td className={cn('px-3 py-1.5 text-right tabular-nums', tone === 'red' && 'text-red-600')}>{inr(total[1])}</td>
        </tr>
      )}
    </>
  );
}

/** CTC breakup table: earnings (% of CTC) → deductions → net pay, plus employer contributions. */
export function CtcBreakdownTable({ breakup, loading, compact }: { breakup: SalaryBreakup | null; loading?: boolean; compact?: boolean }) {
  if (!breakup) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-dashed border-slate-200 py-8 text-sm text-slate-400">
        {loading ? <Loader2 className="h-5 w-5 animate-spin text-orange-500" /> : 'Enter the annual CTC to see the salary breakup'}
      </div>
    );
  }
  return (
    <div className={cn('overflow-hidden rounded-xl border border-slate-200 bg-white', loading && 'opacity-60')}>
      {!compact && (
        <div className="grid grid-cols-3 divide-x divide-slate-100 border-b border-slate-200 bg-gradient-to-r from-orange-50 to-white">
          {[
            ['Annual CTC', breakup.annualCtc, 'text-slate-900'],
            ['Monthly gross', breakup.grossMonthly, 'text-slate-900'],
            ['Monthly take-home', breakup.netMonthly, 'text-emerald-700'],
          ].map(([l, v, c]) => (
            <div key={l as string} className="px-3 py-2.5">
              <p className="text-[11px] uppercase tracking-wide text-slate-500">{l}</p>
              <p className={cn('text-lg font-bold tabular-nums', c as string)}>{inr(v as number)}</p>
            </div>
          ))}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-500">
              <th className="px-3 py-2 text-left font-semibold">Component</th>
              <th className="px-3 py-2 text-right font-semibold">Monthly</th>
              <th className="px-3 py-2 text-right font-semibold">Annual</th>
            </tr>
          </thead>
          <tbody>
            <Section title="Earnings (% of CTC)" lines={breakup.earnings} total={[breakup.grossMonthly, breakup.grossAnnual]} totalLabel="Total gross salary" />
            <Section title="Deductions" lines={breakup.deductions} total={[breakup.totalDeductionsMonthly, breakup.totalDeductionsAnnual]} totalLabel="Total deductions" tone="red" />
            <tr className="bg-emerald-50 font-bold">
              <td className="px-3 py-2 text-emerald-800">Net take-home</td>
              <td className="px-3 py-2 text-right tabular-nums text-emerald-800">{inr(breakup.netMonthly)}</td>
              <td className="px-3 py-2 text-right tabular-nums text-emerald-800">{inr(breakup.netAnnual)}</td>
            </tr>
            {breakup.employerContributions.length > 0 && (
              <Section title="Employer contributions (paid by company, not deducted)" lines={breakup.employerContributions} tone="muted" />
            )}
          </tbody>
        </table>
      </div>
      <p className="border-t border-slate-100 px-3 py-1.5 text-[11px] text-slate-400">
        Rules v{breakup.rulesVersion}
        {/* Professional Tax – hidden for now
        {breakup.ptState ? ` · PT: ${breakup.ptState}` : ' · No PT rule for this state'}
        */}
        {!breakup.pfApplicable && ' · PF not applied'}
        {breakup.esiApplicable ? ' · ESI applies' : ' · ESI not applicable'}
      </p>
    </div>
  );
}
