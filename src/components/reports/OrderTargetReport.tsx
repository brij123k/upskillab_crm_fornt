import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Calendar,
  CalendarClock,
  Download,
  GraduationCap,
  IndianRupee,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  Search,
  Target,
  TrendingUp,
  UserCog,
  UserPlus,
} from 'lucide-react';
import { getDataHandlerWithToken } from '@/config/services';
import ApiConfig from '@/config/apiConfig';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { ChartCard, Gauge, KpiCard, KpiGrid, PersonCell, TargetProgressList } from './ReportUI';
import {
  defaultLevelForUser,
  fetchLevelsForUser,
  ReportTableHeader,
  RT,
  useReportColumns,
  useReportScope,
} from './ReportTable';

/* -------------------------------------------------------------------------- */
/* Types                                                                       */
/* -------------------------------------------------------------------------- */

interface Metrics {
  registrations: number;
  admissions: number;
  target: number;
  booked: number;
  lastMonthRealised: number;
  realised: number;
  unrealised: number;
  achievementPct: number | null;
  perDayNeeded: number;
}

interface Row extends Metrics {
  userId: string;
  name: string;
  email?: string;
  employeeId?: number;
  status?: string;
  roleName?: string;
  level?: number | null;
  /** direct reports (team mode) */
  teamSize: number;
  /** people combined in this row (team mode: self + everyone under) */
  members: number;
  teamId: string;
  teamName: string;
}

interface Totals extends Metrics {
  people: number;
}

interface ReportData {
  month: string;
  monthLabel: string;
  previousMonthLabel: string;
  today: string;
  totalDays: number;
  remainingDays: number;
  level: number;
  team: boolean;
  rows: Row[];
  totals: Totals;
}

interface LevelType {
  _id: string;
  name: string;
}

type MetricKey = keyof Metrics;

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

const money = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const fmt = (v: number) => money.format(Math.round(v || 0));
const pct = (v: number | null) => (v === null || v === undefined ? '–' : `${Number(v).toFixed(2)}%`);

const monthOptions = (count = 24) => {
  const out: { value: string; label: string }[] = [];
  const now = new Date();
  for (let i = 0; i < count; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push({
      value: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      label: d.toLocaleString('en-US', { month: 'short' }) + `'${String(d.getFullYear()).slice(2)}`,
    });
  }
  return out;
};

const currentMonthKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const extractLevelNumber = (name: string): number => {
  const match = String(name || '').match(/\d+/);
  return match ? parseInt(match[0], 10) : 1;
};

/** dd-MMM-yyyy, like the sheet header. */
const sheetDate = (key: string) => {
  const d = new Date(`${key}T00:00:00`);
  return Number.isNaN(d.getTime())
    ? key
    : `${d.getDate()}-${d.toLocaleString('en-US', { month: 'short' })}-${d.getFullYear()}`;
};

const perDay = (target: number, realised: number, days: number) =>
  days > 0 && target > 0 ? Math.round(Math.max(0, target - realised) / days) : 0;

const achievementTone = (value: number | null) =>
  value === null
    ? 'bg-slate-50 text-slate-400 ring-slate-200'
    : value >= 80
      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
      : value >= 50
        ? 'bg-amber-50 text-amber-700 ring-amber-200'
        : 'bg-rose-50 text-rose-700 ring-rose-200';

function sumRows(rows: Row[], days: number): Totals {
  const sum = (k: keyof Row) => rows.reduce((s, r) => s + (Number(r[k]) || 0), 0);
  const target = sum('target');
  const realised = sum('realised');
  return {
    people: rows.length,
    registrations: sum('registrations'),
    admissions: sum('admissions'),
    target,
    booked: sum('booked'),
    lastMonthRealised: sum('lastMonthRealised'),
    realised,
    unrealised: sum('unrealised'),
    achievementPct: target > 0 ? Math.round((realised / target) * 10000) / 100 : null,
    perDayNeeded: rows.reduce((s, r) => s + perDay(r.target, r.realised, days), 0),
  };
}

/* -------------------------------------------------------------------------- */

export function OrderTargetReport() {
  const { filterRows } = useReportScope();
  const months = useMemo(() => monthOptions(24), []);

  const [levels, setLevels] = useState<LevelType[]>([]);
  const [selectedLevel, setSelectedLevel] = useState<string>('');
  const [showTeam, setShowTeam] = useState(false);
  const [month, setMonth] = useState(currentMonthKey());
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<ReportData | null>(null);
  // Remaining days is editable (holidays / Sundays), like the sheet.
  const [remainingDays, setRemainingDays] = useState<number>(0);

  // Team members of an expanded row (same columns), keyed by the row's user.
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [teamRows, setTeamRows] = useState<Record<string, Row[]>>({});
  const [loadingTeam, setLoadingTeam] = useState<Set<string>>(new Set());

  /* ---------------- levels ---------------- */
  useEffect(() => {
    (async () => {
      try {
        const res: LevelType[] = await fetchLevelsForUser();
        if (res?.length) {
          setLevels(res);
          const preferred = defaultLevelForUser('1');
          const hasPreferred = res.some((l) => String(extractLevelNumber(l.name)) === preferred);
          setSelectedLevel(hasPreferred ? preferred : String(extractLevelNumber(res[0].name)));
        } else {
          setSelectedLevel('1');
        }
      } catch {
        toast({ title: 'Error', description: 'Failed to load levels', variant: 'destructive' });
        setSelectedLevel('1');
      }
    })();
  }, []);

  /* ---------------- data ---------------- */
  const load = useCallback(async () => {
    if (!selectedLevel) return;
    setLoading(true);
    try {
      const res: ReportData = await getDataHandlerWithToken(
        ApiConfig.orderTargetReport,
        { month, level: Number(selectedLevel) || 1, ...(showTeam ? { team: true } : {}) },
        null,
        true,
      );
      setData(res);
      setRemainingDays(res?.remainingDays ?? 0);
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error?.response?.data?.message || error?.message || 'Failed to load the order report',
        variant: 'destructive',
      });
      setData(null);
    } finally {
      setExpanded(new Set());
      setTeamRows({});
      setLoading(false);
    }
  }, [month, selectedLevel, showTeam]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleTeam = async (userId: string) => {
    if (expanded.has(userId)) {
      setExpanded((prev) => {
        const next = new Set(prev);
        next.delete(userId);
        return next;
      });
      return;
    }
    if (!teamRows[userId]) {
      setLoadingTeam((prev) => new Set(prev).add(userId));
      try {
        const res: ReportData = await getDataHandlerWithToken(
          ApiConfig.orderTargetReport,
          { month, level: Number(selectedLevel) || 1, team: true, parentId: userId },
          null,
          true,
        );
        setTeamRows((prev) => ({ ...prev, [userId]: res?.rows || [] }));
      } catch (error: any) {
        toast({
          title: 'Error',
          description: error?.response?.data?.message || error?.message || 'Failed to load the team',
          variant: 'destructive',
        });
        return;
      } finally {
        setLoadingTeam((prev) => {
          const next = new Set(prev);
          next.delete(userId);
          return next;
        });
      }
    }
    setExpanded((prev) => new Set(prev).add(userId));
  };

  /* ---------------- rows / teams ---------------- */
  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    const scoped = filterRows(data?.rows || [], (r: Row) => r.userId); // BD: self + own team
    return (term
      ? scoped.filter((r) =>
          [r.name, r.employeeId, r.email, r.roleName].some((v) => String(v ?? '').toLowerCase().includes(term)),
        )
      : scoped
    )
      .map((r) => ({ ...r, perDayNeeded: perDay(r.target, r.realised, remainingDays) }))
      .sort((a, b) => b.realised - a.realised || b.booked - a.booked || a.name.localeCompare(b.name));
  }, [data, search, remainingDays, filterRows]);

  const grand = useMemo(() => sumRows(rows, remainingDays), [rows, remainingDays]);
  const dateLabel = data ? sheetDate(data.today) : '';
  const levelName =
    levels.find((l) => String(extractLevelNumber(l.name)) === selectedLevel)?.name || `Level ${selectedLevel}`;
  const isTeamMode = !!data?.team;

  /* ---------------- columns (chooser) ---------------- */
  const columnsUi = useReportColumns('order-target-report', [
    { key: 'employee', label: 'Wellness Consultant', locked: true },
    { key: 'registrations', label: 'Registration' },
    { key: 'admissions', label: 'Adm Done' },
    { key: 'target', label: 'Monthly Revenue Target' },
    { key: 'booked', label: 'Booked Revenue' },
    { key: 'lastMonthRealised', label: 'Till Date Realised In Last Month' },
    { key: 'realised', label: 'Realised Revenue' },
    { key: 'unrealised', label: 'Unrealised Revenue' },
    { key: 'achievementPct', label: 'Achievement %' },
    { key: 'perDayNeeded', label: 'Per Day Needed' },
  ]);
  const metricColumns = columnsUi.visibleColumns.filter((c) => !c.locked) as { key: MetricKey; label: string }[];

  const headerLabel = (key: MetricKey, label: string) => {
    if (key === 'lastMonthRealised')
      return (
        <span title={`Money received this month (till today) on admissions booked in ${data?.previousMonthLabel}`}>
          Till Date Realised
          <br />
          In Last Month
        </span>
      );
    if (key === 'perDayNeeded')
      return (
        <span title="Revenue still needed per remaining day to reach the target">
          {dateLabel}
          <br />
          <span className="normal-case tracking-normal text-slate-400">per day needed</span>
        </span>
      );
    if (key === 'target')
      return (
        <span>
          Monthly Revenue
          <br />
          Target
        </span>
      );
    return label;
  };

  const metricCell = (key: MetricKey, m: Metrics) => {
    switch (key) {
      case 'registrations':
      case 'admissions':
        return m[key] ? <span className="font-semibold text-slate-900">{m[key]}</span> : <span className="font-normal text-slate-400">0</span>;
      case 'realised':
        return (
          <span className={cn('inline-flex justify-center rounded-full px-2.5 py-1 text-[12.5px] font-semibold tabular-nums ring-1 ring-inset', m.realised > 0 ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-slate-50 text-slate-400 ring-slate-200')}>
            {fmt(m.realised)}
          </span>
        );
      case 'unrealised':
        return <span className={m.unrealised > 0 ? 'font-semibold text-amber-700' : 'font-normal text-slate-400'}>{fmt(m.unrealised)}</span>;
      case 'achievementPct':
        return (
          <span className={cn('inline-flex min-w-[4.5rem] justify-center rounded-full px-2.5 py-1 text-[12.5px] font-semibold ring-1 ring-inset', achievementTone(m.achievementPct))}>
            {pct(m.achievementPct)}
          </span>
        );
      default: {
        const v = Number(m[key]) || 0;
        return v ? <span className="font-medium text-slate-900">{fmt(v)}</span> : <span className="font-normal text-slate-400">0</span>;
      }
    }
  };

  /* ---------------- rows (with expandable team) ---------------- */
  const renderRows = (list: Row[], depth: number): JSX.Element[] =>
    list.flatMap((raw) => {
      const r = { ...raw, perDayNeeded: perDay(raw.target, raw.realised, remainingDays) };
      const canExpand = isTeamMode && r.teamSize > 0;
      const open = expanded.has(r.userId);
      const busy = loadingTeam.has(r.userId);
      const idle = !r.registrations && !r.admissions && !r.realised;
      const out: JSX.Element[] = [
        <TableRow key={`${depth}-${r.userId}`} className={cn(RT.row, depth > 0 && 'bg-orange-50/30')}>
          <TableCell className={cn(RT.tdLeft, RT.tdSticky, depth > 0 && 'bg-orange-50/60')}>
            <div className="flex min-w-[230px] items-center gap-2" style={{ paddingLeft: depth * 20 }}>
              {depth > 0 && <span className="h-6 w-0.5 shrink-0 rounded bg-orange-300" />}
              <PersonCell
                name={r.name}
                sub={[r.employeeId ? `ID: ${r.employeeId}` : '', r.roleName].filter(Boolean).join(' | ') || r.email}
              >
                {canExpand && (
                  <button
                    type="button"
                    onClick={() => toggleTeam(r.userId)}
                    disabled={busy}
                    title={open ? 'Hide team' : 'Show team members'}
                    className={cn(
                      'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-orange-200 text-orange-500 transition-all hover:bg-orange-100',
                      open && 'border-orange-300 bg-orange-100',
                      busy && 'cursor-not-allowed opacity-50',
                    )}
                  >
                    {busy ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : open ? <Minus className="h-2.5 w-2.5" /> : <Plus className="h-2.5 w-2.5" />}
                  </button>
                )}
                {isTeamMode && r.teamSize > 0 && (
                  <span className="rounded-full bg-orange-100 px-1.5 py-0.5 text-[10px] font-medium text-orange-700">Team: {r.members}</span>
                )}
                {idle && <span className="rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-600">No orders</span>}
              </PersonCell>
            </div>
          </TableCell>
          {metricColumns.map((c) => (
            <TableCell key={c.key} className={RT.td}>
              {metricCell(c.key, r)}
            </TableCell>
          ))}
        </TableRow>,
      ];
      if (open) {
        const kids = teamRows[r.userId] || [];
        if (kids.length) out.push(...renderRows(kids, depth + 1));
        else
          out.push(
            <TableRow key={`${depth}-${r.userId}-empty`}>
              <TableCell colSpan={metricColumns.length + 1} className="py-3 text-center text-xs text-slate-400">
                No team members found
              </TableCell>
            </TableRow>,
          );
      }
      return out;
    });

  const totalRow = (key: string, label: string, totals: Totals, strong?: boolean) => (
    <TableRow key={key} className={cn(RT.totalRow, strong && 'bg-slate-100 hover:bg-slate-100')}>
      <TableCell className={cn(RT.tdLeft, RT.tdSticky, strong ? 'bg-slate-100' : 'bg-slate-50', 'font-bold')}>{label}</TableCell>
      {metricColumns.map((c) => (
        <TableCell key={c.key} className={RT.tdTotal}>
          {c.key === 'registrations' || c.key === 'admissions'
            ? totals[c.key]
            : c.key === 'achievementPct'
              ? pct(totals.achievementPct)
              : fmt(Number(totals[c.key]) || 0)}
        </TableCell>
      ))}
    </TableRow>
  );

  /* ---------------- export ---------------- */
  const exportCsv = () => {
    if (!rows.length) {
      toast({ title: 'No data to export' });
      return;
    }
    const header = [
      'Wellness Consultant',
      'Employee ID',
      'Role',
      ...(isTeamMode ? ['People combined'] : []),
      ...metricColumns.map((c) =>
        c.key === 'lastMonthRealised'
          ? `Till Date Realised In Last Month (${data?.previousMonthLabel || ''} orders)`
          : c.key === 'perDayNeeded'
            ? `Per day needed (${dateLabel})`
            : c.label,
      ),
    ];
    const metricValues = (m: Metrics) =>
      metricColumns.map((c) => (c.key === 'achievementPct' ? (m.achievementPct === null ? '' : `${m.achievementPct}%`) : m[c.key]));
    const lines: any[][] = [];
    rows.forEach((r) =>
      lines.push([r.name, r.employeeId ?? '', r.roleName ?? '', ...(isTeamMode ? [r.members] : []), ...metricValues(r)]),
    );
    lines.push([`Total (${grand.people})`, '', '', ...(isTeamMode ? [''] : []), ...metricValues(grand)]);
    const csv = [header, ...lines]
      .map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `order_report_${month}_${levelName}${isTeamMode ? '_team' : ''}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: 'Export successful' });
  };

  const hasActiveFilters = showTeam || month !== currentMonthKey() || search !== '';

  /* ---------------- render ---------------- */
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-800">Order Report</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Registrations, admissions and revenue against the monthly target (Targets section)
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={load} disabled={loading} className="h-9 rounded-xl border-slate-200 px-4 text-sm hover:bg-slate-50">
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Refresh
          </Button>
          <Button
            size="sm"
            onClick={exportCsv}
            disabled={!data || loading}
            className="h-9 rounded-xl bg-orange-500 px-4 text-sm text-white shadow-sm shadow-orange-200 hover:bg-orange-600"
          >
            <Download className="mr-2 h-4 w-4" />
            Export
          </Button>
        </div>
      </div>

      {/* Filter Section */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-4">
          {/* Level */}
          <div className="flex flex-wrap items-center gap-3">
            <Label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Level</Label>
            <div className="flex flex-wrap gap-1.5">
              {levels.map((lvl) => {
                const num = String(extractLevelNumber(lvl.name));
                const isActive = selectedLevel === num;
                return (
                  <button
                    key={lvl._id}
                    type="button"
                    onClick={() => setSelectedLevel(num)}
                    className={cn(
                      'rounded-lg px-3.5 py-1.5 text-xs font-medium transition-all duration-200',
                      isActive
                        ? 'bg-orange-500 text-white shadow-md shadow-orange-200'
                        : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100',
                    )}
                  >
                    {lvl.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="hidden h-7 w-px bg-slate-200 sm:block" />

          {/* Team */}
          <div className="flex items-center space-x-2">
            <Checkbox
              id="team-filter-order-report"
              checked={showTeam}
              onCheckedChange={(checked) => setShowTeam(checked === true)}
              className="h-4 w-4 rounded border-slate-300 data-[state=checked]:border-orange-500 data-[state=checked]:bg-orange-500"
            />
            <Label htmlFor="team-filter-order-report" className="cursor-pointer text-xs font-medium text-slate-600">
              Team
            </Label>
          </div>

          <div className="hidden h-7 w-px bg-slate-200 sm:block" />

          {/* Month */}
          <div className="flex items-center gap-3">
            <Calendar className="h-4 w-4 text-slate-400" />
            <Select value={month} onValueChange={setMonth}>
              <SelectTrigger className="h-9 w-32 rounded-xl border-slate-200 bg-slate-50 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {months.map((m) => (
                  <SelectItem key={m.value} value={m.value} className="text-sm">
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Remaining days (editable, like the sheet) */}
          <div className="flex items-center gap-2" title="Working days left this month – used for the per day needed column">
            <CalendarClock className="h-4 w-4 text-slate-400" />
            <span className="text-xs font-medium text-slate-500">Remaining days</span>
            <Input
              type="number"
              min={0}
              max={31}
              value={remainingDays}
              onChange={(e) => setRemainingDays(Math.max(0, Math.min(31, Number(e.target.value) || 0)))}
              className="h-9 w-20 rounded-xl border-slate-200 bg-slate-50 text-sm"
            />
          </div>

          <div className="hidden h-7 w-px bg-slate-200 sm:block" />

          {/* Search */}
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Search employee..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 rounded-xl border-slate-200 bg-slate-50 pl-9 text-sm"
            />
          </div>

          {hasActiveFilters && (
            <div className="flex items-center gap-1.5 rounded-full bg-orange-50 px-2.5 py-1 text-xs font-medium text-orange-600">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-orange-500" />
              Filters active
            </div>
          )}
        </div>
      </div>

      {/* Filter Summary */}
      {!loading && data && rows.length > 0 && (
        <div className="flex flex-wrap items-center gap-4 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-500">
          <span>
            Level: <span className="font-medium text-slate-700">{levelName}</span>
          </span>
          <span className="h-1 w-1 rounded-full bg-slate-300" />
          <span className="flex items-center gap-1">
            Team:{' '}
            {isTeamMode ? (
              <span className="flex items-center gap-1 font-medium text-orange-600">
                <UserCog className="h-3 w-3" />
                Combined (self + team)
              </span>
            ) : (
              <span className="font-medium text-slate-700">Own numbers</span>
            )}
          </span>
          <span className="h-1 w-1 rounded-full bg-slate-300" />
          <span>
            Month: <span className="font-medium text-slate-700">{data.monthLabel}</span>
          </span>
          <span className="h-1 w-1 rounded-full bg-slate-300" />
          <span>
            Remaining days: <span className="font-medium text-slate-700">{remainingDays}</span> of {data.totalDays}
          </span>
          {search && (
            <>
              <span className="h-1 w-1 rounded-full bg-slate-300" />
              <span>
                Search: <span className="font-medium text-slate-700">"{search}"</span>
              </span>
            </>
          )}
        </div>
      )}

      {/* Content */}
      {loading ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-20">
          <Loader2 className="h-8 w-8 animate-spin text-orange-400" />
          <p className="mt-3 text-sm text-slate-500">Loading order report...</p>
        </div>
      ) : !rows.length ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-16">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-slate-50">
            <Target className="h-7 w-7 text-slate-300" />
          </div>
          <p className="text-base font-medium text-slate-600">No employees found</p>
          <p className="mt-1 text-sm text-slate-400">Try another level or month</p>
        </div>
      ) : (
        <div className="space-y-5">
          <KpiGrid cols={5}>
            <KpiCard icon={UserPlus} tone="violet" label="Registrations" value={grand.registrations} sub={`${grand.people} employees`} />
            <KpiCard icon={GraduationCap} tone="blue" label="Admissions" value={grand.admissions} sub={`Booked ₹ ${fmt(grand.booked)}`} />
            <KpiCard icon={Target} tone="orange" label="Monthly Target" value={`₹ ${fmt(grand.target)}`} />
            <KpiCard
              icon={IndianRupee}
              tone="green"
              label="Realised"
              value={`₹ ${fmt(grand.realised)}`}
              sub={grand.target > grand.realised ? `₹ ${fmt(grand.target - grand.realised)} to go` : grand.target ? 'Target met' : undefined}
            />
            <KpiCard
              icon={TrendingUp}
              tone="teal"
              label="Achievement"
              value={pct(grand.achievementPct)}
              progress={Math.min(100, grand.achievementPct || 0)}
            />
          </KpiGrid>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <ChartCard title="Overall Achievement" subtitle={`Realised vs target · ${data?.monthLabel || ''}`}>
              <div className="py-2">
                <Gauge
                  value={Math.min(100, grand.achievementPct || 0)}
                  label="Target achieved"
                  sub={`₹ ${fmt(grand.realised)} of ₹ ${fmt(grand.target)}`}
                />
              </div>
            </ChartCard>
            <ChartCard title="Target vs Realised" subtitle="Employees with the largest targets" className="xl:col-span-2">
              <TargetProgressList
                data={rows.map((r) => ({ name: r.name, target: Number(r.target || 0), achieved: Number(r.realised || 0) }))}
                formatValue={(v) => `₹${fmt(v)}`}
              />
            </ChartCard>
          </div>

          <ReportTableHeader
            title="Target vs Orders"
            subtitle={`${levelName} · ${rows.length} employees${isTeamMode ? ' · each row = self + team (click + to see the team)' : ''}`}
            chooser={columnsUi.chooser}
          />
          <div className={RT.wrap}>
            <Table style={{ minWidth: `${280 + metricColumns.length * 130}px` }}>
              <TableHeader>
                <TableRow className={RT.headRow}>
                  <TableHead className={cn(RT.thLeft, RT.thSticky, 'min-w-[250px]')}>Wellness Consultant</TableHead>
                  {metricColumns.map((c) => (
                    <TableHead key={c.key} className={cn(RT.th, 'h-auto py-2 leading-tight')}>
                      {headerLabel(c.key, c.label)}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {renderRows(rows, 0)}
                {totalRow('grand-total', `Total · ${grand.people} employees`, grand, true)}
              </TableBody>
            </Table>
          </div>
          <p className="text-xs text-slate-500">
            Registration = registrations taken this month (direct admissions count too). Booked / Realised / Unrealised are for admissions
            done this month; realised uses received money (loans when disbursed). “Till Date Realised In Last Month” is money collected
            this month on {data?.previousMonthLabel} admissions. The date column is (target − realised) ÷ remaining days.
            {isTeamMode && ' With Team on, a row adds up the person and everyone under them, targets included.'}
          </p>
        </div>
      )}
    </div>
  );
}
