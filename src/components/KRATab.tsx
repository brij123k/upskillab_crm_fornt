import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Loader2,
  Plus,
  Edit,
  Trash2,
  RefreshCw,
  Target,
  BarChart3,
  ArrowUp,
  ArrowDown,
  X,
  Layers,
  Info,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from '@/hooks/use-toast';
import { RoleType } from '@/types/user';

/* -------------------------------------------------------------------------- */
/* Types & constants                                                           */
/* -------------------------------------------------------------------------- */

export type KraMetric = 'answeredCalls' | 'talkTime' | 'dialCalls' | 'bookings' | 'demoConducts';
export type KraStatus = 'present' | 'half_day' | 'late' | 'other' | 'absent';

export interface KraCriterion {
  metric: KraMetric;
  min: number;
}

export interface KraLevel {
  name: string;
  status: KraStatus;
  match: 'all' | 'any';
  criteria: KraCriterion[];
}

export type KraConfig = {
  _id: string;
  roleId: {
    _id: string;
    name: string;
  };
  /** Admin-defined levels (new format). */
  levels?: KraLevel[];
  fallbackStatus?: KraStatus;
  // Old fixed format (still read for KRAs saved before levels).
  fullDayAnsweredCalls?: number;
  fullDayTalkTime?: number;
  fullDayDialCalls?: number;
  fullDayBookings?: number;
  fullDayDemoConducts?: number;
  halfDayAnsweredCalls?: number;
  halfDayTalkTime?: number;
  halfDayDialCalls?: number;
  halfDayBookings?: number;
  halfDayDemoConducts?: number;
  createdAt?: string;
  updatedAt?: string;
};

export const KRA_METRICS: { key: KraMetric; short: string; label: string; hint?: string }[] = [
  { key: 'answeredCalls', short: 'AC', label: 'Answered Calls' },
  { key: 'talkTime', short: 'TT', label: 'Talk Time', hint: 'seconds' },
  { key: 'dialCalls', short: 'DC', label: 'Dial Calls', hint: 'unique leads dialled' },
  { key: 'bookings', short: 'BK', label: 'Bookings', hint: 'PCAT scheduled' },
  { key: 'demoConducts', short: 'DM', label: 'Demo Conducts', hint: 'PCAT done' },
];
const METRIC_BY_KEY = Object.fromEntries(KRA_METRICS.map((m) => [m.key, m])) as Record<KraMetric, (typeof KRA_METRICS)[number]>;

export const KRA_STATUSES: { value: KraStatus; label: string; tone: string; payroll: string }[] = [
  { value: 'present', label: 'Present', tone: 'bg-emerald-50 text-emerald-700 ring-emerald-200', payroll: 'full day paid' },
  { value: 'half_day', label: 'Half Day', tone: 'bg-amber-50 text-amber-700 ring-amber-200', payroll: '½ day LOP' },
  { value: 'late', label: 'Late', tone: 'bg-sky-50 text-sky-700 ring-sky-200', payroll: 'paid' },
  { value: 'other', label: 'Other', tone: 'bg-violet-50 text-violet-700 ring-violet-200', payroll: 'paid' },
  { value: 'absent', label: 'Absent', tone: 'bg-rose-50 text-rose-700 ring-rose-200', payroll: '1 day LOP' },
];
const STATUS_BY_VALUE = Object.fromEntries(KRA_STATUSES.map((s) => [s.value, s])) as Record<KraStatus, (typeof KRA_STATUSES)[number]>;

/** "5400" seconds -> "1h 30m" */
export const formatSeconds = (value: number) => {
  const s = Math.max(0, Math.round(Number(value) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rest = s % 60;
  return [h ? `${h}h` : '', m ? `${m}m` : '', !h && !m ? `${rest}s` : rest ? `${rest}s` : ''].filter(Boolean).join(' ');
};

/** Levels of a KRA; old KRAs (full / half day fields) shown as two levels. */
export function levelsOf(kra: Partial<KraConfig> | null | undefined): KraLevel[] {
  if (kra?.levels?.length) return kra.levels;
  if (!kra) return [];
  const legacy = (prefix: 'fullDay' | 'halfDay'): KraCriterion[] =>
    (
      [
        ['answeredCalls', 'AnsweredCalls'],
        ['talkTime', 'TalkTime'],
        ['dialCalls', 'DialCalls'],
        ['bookings', 'Bookings'],
        ['demoConducts', 'DemoConducts'],
      ] as [KraMetric, string][]
    )
      .map(([metric, suffix]) => ({ metric, min: Number((kra as any)[`${prefix}${suffix}`] || 0) }))
      .filter((c) => c.min > 0);
  return [
    { name: 'Full Day', status: 'present', match: 'all', criteria: legacy('fullDay') },
    { name: 'Half Day', status: 'half_day', match: 'all', criteria: legacy('halfDay') },
  ];
}

/** "AC ≥ 20 · TT ≥ 5400 (1h 30m)" */
const criterionText = (c: KraCriterion) =>
  `${METRIC_BY_KEY[c.metric]?.short || c.metric} ≥ ${c.min}${c.metric === 'talkTime' && c.min ? ` (${formatSeconds(c.min)})` : ''}`;

/* -------------------------------------------------------------------------- */
/* Form state                                                                  */
/* -------------------------------------------------------------------------- */

type CriterionForm = { metric: KraMetric; min: string };
type LevelForm = { key: string; name: string; status: KraStatus; match: 'all' | 'any'; criteria: CriterionForm[] };

let keySeq = 0;
const newKey = () => `lvl-${++keySeq}`;

const levelToForm = (l: KraLevel): LevelForm => ({
  key: newKey(),
  name: l.name,
  status: l.status,
  match: l.match || 'all',
  criteria: l.criteria.map((c) => ({ metric: c.metric, min: String(c.min) })),
});

const DEFAULT_LEVELS: KraLevel[] = [
  { name: 'Full Day', status: 'present', match: 'all', criteria: [{ metric: 'answeredCalls', min: 20 }, { metric: 'talkTime', min: 5400 }] },
  { name: 'Half Day', status: 'half_day', match: 'all', criteria: [{ metric: 'answeredCalls', min: 10 }, { metric: 'talkTime', min: 2700 }] },
];

type Props = {
  kras: KraConfig[];
  roles: RoleType[];
  loading: boolean;
  fetchingData: boolean;
  onRefresh: () => Promise<void>;
  onAddKra: (payload: any) => Promise<void>;
  onUpdateKra: (kraId: string, payload: any) => Promise<void>;
  onDeleteKra: (kraId: string) => Promise<void>;
};

/* -------------------------------------------------------------------------- */

export function KRATab({ kras, roles, loading, fetchingData, onRefresh, onAddKra, onUpdateKra, onDeleteKra }: Props) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingKra, setEditingKra] = useState<KraConfig | null>(null);
  const [roleId, setRoleId] = useState('');
  const [levels, setLevels] = useState<LevelForm[]>([]);
  const [fallbackStatus, setFallbackStatus] = useState<KraStatus>('absent');

  const resetForm = () => {
    setEditingKra(null);
    setRoleId('');
    setLevels(DEFAULT_LEVELS.map(levelToForm));
    setFallbackStatus('absent');
  };

  const openCreate = () => {
    resetForm();
    setDialogOpen(true);
  };

  const openEdit = (kra: KraConfig) => {
    setEditingKra(kra);
    setRoleId(kra.roleId?._id || '');
    setLevels(levelsOf(kra).map(levelToForm));
    setFallbackStatus(kra.fallbackStatus || 'absent');
    setDialogOpen(true);
  };

  /* ---------------- level editing ---------------- */
  const patchLevel = (key: string, patch: Partial<LevelForm>) =>
    setLevels((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const addLevel = () =>
    setLevels((prev) => [...prev, { key: newKey(), name: '', status: 'present', match: 'all', criteria: [{ metric: 'answeredCalls', min: '0' }] }]);

  const removeLevel = (key: string) => setLevels((prev) => prev.filter((l) => l.key !== key));

  const moveLevel = (index: number, dir: -1 | 1) =>
    setLevels((prev) => {
      const next = [...prev];
      const j = index + dir;
      if (j < 0 || j >= next.length) return prev;
      [next[index], next[j]] = [next[j], next[index]];
      return next;
    });

  const addCriterion = (level: LevelForm) => {
    const used = new Set(level.criteria.map((c) => c.metric));
    const free = KRA_METRICS.find((m) => !used.has(m.key));
    if (!free) return;
    patchLevel(level.key, { criteria: [...level.criteria, { metric: free.key, min: '0' }] });
  };

  const patchCriterion = (level: LevelForm, index: number, patch: Partial<CriterionForm>) =>
    patchLevel(level.key, { criteria: level.criteria.map((c, i) => (i === index ? { ...c, ...patch } : c)) });

  const removeCriterion = (level: LevelForm, index: number) =>
    patchLevel(level.key, { criteria: level.criteria.filter((_, i) => i !== index) });

  /* ---------------- save ---------------- */
  const validate = (): string | null => {
    if (!roleId) return 'Select a role';
    if (!levels.length) return 'Add at least one attendance level';
    for (const [i, l] of levels.entries()) {
      if (!l.criteria.length) return `Level ${i + 1}: add at least one criterion`;
      for (const c of l.criteria) {
        const n = Number(c.min);
        if (c.min === '' || !Number.isFinite(n) || n < 0) return `Level ${i + 1}: ${METRIC_BY_KEY[c.metric].label} needs a value of 0 or more`;
      }
    }
    return null;
  };

  const submit = async () => {
    const error = validate();
    if (error) {
      toast({ title: 'Check the KRA', description: error, variant: 'destructive' });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        roleId,
        fallbackStatus,
        levels: levels.map((l) => ({
          name: l.name.trim() || STATUS_BY_VALUE[l.status].label,
          status: l.status,
          match: l.match,
          criteria: l.criteria.map((c) => ({ metric: c.metric, min: Number(c.min) })),
        })),
      };
      if (editingKra?._id) {
        await onUpdateKra(editingKra._id, payload);
      } else {
        await onAddKra(payload);
      }
      setDialogOpen(false);
      resetForm();
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const remove = async (kraId: string) => {
    setDeletingId(kraId);
    try {
      await onDeleteKra(kraId);
      await onRefresh();
    } finally {
      setDeletingId(null);
    }
  };

  const roleOptions = useMemo(() => roles.filter((role) => !role.isSuperAdmin), [roles]);
  const usedRoleIds = useMemo(() => new Set(kras.map((k) => k.roleId?._id).filter(Boolean)), [kras]);

  useEffect(() => {
    if (!dialogOpen) resetForm();
  }, [dialogOpen]);

  const formatDate = (dateString?: string) => {
    if (!dateString) return '—';
    return new Date(dateString).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  };

  const StatusBadge = ({ status }: { status: KraStatus }) => {
    const s = STATUS_BY_VALUE[status] || STATUS_BY_VALUE.other;
    return (
      <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset', s.tone)}>
        {s.label}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-semibold text-slate-800">KRA Management</h2>
          <p className="text-sm text-slate-500">
            Set attendance levels for each role. Every day is checked against the levels from top to bottom.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={onRefresh} disabled={fetchingData} className="rounded-lg border-slate-200">
            <RefreshCw className={cn('mr-1 h-3.5 w-3.5', fetchingData && 'animate-spin')} />
            Refresh
          </Button>
          <Button onClick={openCreate} className="rounded-lg bg-orange-500 text-white hover:bg-orange-600">
            <Plus className="mr-1 h-3.5 w-3.5" />
            Add KRA
          </Button>
        </div>
      </div>

      {/* List */}
      <Card className="overflow-hidden rounded-xl border-slate-200 shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between border-b border-slate-100 px-6 py-4 pb-3">
          <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-800">
            <BarChart3 className="h-4 w-4 text-orange-500" />
            KRA List
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-7 w-7 animate-spin text-orange-500" />
            </div>
          ) : kras.length === 0 ? (
            <div className="py-12 text-center">
              <Target className="mx-auto mb-3 h-12 w-12 text-slate-300" />
              <h3 className="mb-1 text-base font-semibold text-slate-800">No KRA configured</h3>
              <p className="mb-4 text-sm text-slate-500">Add attendance levels for a role to start auto-marking attendance.</p>
              <Button onClick={openCreate} className="rounded-lg bg-orange-500 text-white hover:bg-orange-600">
                <Plus className="mr-2 h-4 w-4" />
                Add KRA
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table className="text-sm">
                <TableHeader>
                  <TableRow className="border-b border-slate-200 bg-slate-50">
                    <TableHead className="text-xs font-medium text-slate-500">Role</TableHead>
                    <TableHead className="text-xs font-medium text-slate-500">Attendance levels (checked in order)</TableHead>
                    <TableHead className="text-xs font-medium text-slate-500">Otherwise</TableHead>
                    <TableHead className="text-xs font-medium text-slate-500">Last Updated</TableHead>
                    <TableHead className="text-right text-xs font-medium text-slate-500">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {kras.map((kra) => (
                    <TableRow key={kra._id} className="border-b border-slate-100 align-top hover:bg-slate-50/50">
                      <TableCell>
                        <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                          {kra.roleId?.name || 'Unknown Role'}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="space-y-1.5">
                          {levelsOf(kra).map((l, i) => (
                            <div key={i} className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                              <span className="w-4 text-right font-semibold text-slate-400">{i + 1}.</span>
                              <StatusBadge status={l.status} />
                              {l.name && l.name !== STATUS_BY_VALUE[l.status]?.label && (
                                <span className="font-medium text-slate-700">{l.name}</span>
                              )}
                              <span className="text-slate-400">·</span>
                              {l.criteria.length ? (
                                <span>{l.criteria.map(criterionText).join(l.match === 'any' ? ' or ' : ' · ')}</span>
                              ) : (
                                <span className="italic text-slate-400">no criteria (always met)</span>
                              )}
                            </div>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={kra.fallbackStatus || 'absent'} />
                      </TableCell>
                      <TableCell className="text-sm text-slate-500">{formatDate(kra.updatedAt)}</TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEdit(kra)}
                            className="h-7 w-7 rounded-lg text-slate-500 hover:text-orange-600"
                          >
                            <Edit className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => remove(kra._id)}
                            disabled={deletingId === kra._id}
                            className="h-7 w-7 rounded-lg text-slate-500 hover:text-red-600"
                          >
                            {deletingId === kra._id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add / Edit */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-4xl overflow-hidden rounded-2xl border-slate-200 p-0">
          <DialogHeader className="border-b border-slate-100 px-6 pb-4 pt-6">
            <DialogTitle className="text-xl font-bold text-slate-800">{editingKra ? 'Update KRA' : 'Create KRA'}</DialogTitle>
            <DialogDescription className="text-sm text-slate-500">
              Add as many attendance levels as you need. Each day, the first level whose criteria are met gives the attendance status.
            </DialogDescription>
          </DialogHeader>

          <div className="custom-scrollbar max-h-[65vh] space-y-5 overflow-y-auto px-4 py-4 sm:px-6">
            {/* Role */}
            <div className="space-y-1.5">
              <Label className="text-sm font-medium text-slate-700">Role *</Label>
              <Select value={roleId} onValueChange={setRoleId} disabled={!!editingKra}>
                <SelectTrigger className="h-10 rounded-xl border-slate-200">
                  <SelectValue placeholder="Select role" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {roleOptions.map((role) => (
                    <SelectItem key={role._id} value={role._id} disabled={!editingKra && usedRoleIds.has(role._id)}>
                      {role.name}
                      {!editingKra && usedRoleIds.has(role._id) ? ' (has KRA – edit it)' : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Levels */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="flex items-center gap-1.5 text-sm font-semibold text-slate-700">
                  <Layers className="h-4 w-4 text-orange-500" /> Attendance levels
                </h4>
                <Button type="button" size="sm" variant="outline" onClick={addLevel} className="h-8 rounded-lg border-orange-200 text-orange-700 hover:bg-orange-50">
                  <Plus className="mr-1 h-3.5 w-3.5" /> Add level
                </Button>
              </div>

              {levels.map((level, index) => {
                const used = new Set(level.criteria.map((c) => c.metric));
                return (
                  <div key={level.key} className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 sm:p-4">
                    {/* Level header */}
                    <div className="flex flex-wrap items-end gap-2 sm:gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-orange-100 text-sm font-bold text-orange-700">
                        {index + 1}
                      </div>
                      <div className="min-w-[140px] flex-1 space-y-1">
                        <Label className="text-xs text-slate-500">Level name</Label>
                        <Input
                          value={level.name}
                          onChange={(e) => patchLevel(level.key, { name: e.target.value })}
                          placeholder={STATUS_BY_VALUE[level.status].label}
                          className="h-9 rounded-lg border-slate-200 bg-white"
                        />
                      </div>
                      <div className="w-[150px] space-y-1">
                        <Label className="text-xs text-slate-500">Mark attendance as</Label>
                        <Select value={level.status} onValueChange={(v) => patchLevel(level.key, { status: v as KraStatus })}>
                          <SelectTrigger className="h-9 rounded-lg border-slate-200 bg-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {KRA_STATUSES.map((s) => (
                              <SelectItem key={s.value} value={s.value}>
                                {s.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="w-[170px] space-y-1">
                        <Label className="text-xs text-slate-500">Criteria needed</Label>
                        <Select value={level.match} onValueChange={(v) => patchLevel(level.key, { match: v as 'all' | 'any' })}>
                          <SelectTrigger className="h-9 rounded-lg border-slate-200 bg-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All must be met</SelectItem>
                            <SelectItem value="any">Any one is enough</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="ml-auto flex items-center gap-1">
                        <Button type="button" variant="ghost" size="sm" className="h-8 w-8 p-0" disabled={index === 0} onClick={() => moveLevel(index, -1)} title="Move up">
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button type="button" variant="ghost" size="sm" className="h-8 w-8 p-0" disabled={index === levels.length - 1} onClick={() => moveLevel(index, 1)} title="Move down">
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button type="button" variant="ghost" size="sm" className="h-8 w-8 p-0 text-slate-500 hover:text-red-600" disabled={levels.length === 1} onClick={() => removeLevel(level.key)} title="Remove level">
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>

                    {/* Criteria */}
                    <div className="mt-3 space-y-2">
                      {level.criteria.map((c, ci) => (
                        <div key={`${level.key}-${ci}`} className="flex flex-wrap items-center gap-2">
                          {ci > 0 && (
                            <span className="w-9 text-center text-[11px] font-semibold uppercase text-slate-400">{level.match === 'any' ? 'or' : 'and'}</span>
                          )}
                          {ci === 0 && <span className="w-9 text-center text-[11px] font-semibold uppercase text-slate-400">if</span>}
                          <Select value={c.metric} onValueChange={(v) => patchCriterion(level, ci, { metric: v as KraMetric })}>
                            <SelectTrigger className="h-9 w-[190px] rounded-lg border-slate-200 bg-white">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {KRA_METRICS.map((m) => (
                                <SelectItem key={m.key} value={m.key} disabled={m.key !== c.metric && used.has(m.key)}>
                                  {m.short} – {m.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <span className="text-sm text-slate-500">≥</span>
                          <Input
                            type="number"
                            min={0}
                            value={c.min}
                            onChange={(e) => patchCriterion(level, ci, { min: e.target.value })}
                            className="h-9 w-[110px] rounded-lg border-slate-200 bg-white"
                          />
                          <span className="text-xs text-slate-400">
                            {c.metric === 'talkTime'
                              ? `sec${Number(c.min) > 0 ? ` = ${formatSeconds(Number(c.min))}` : ''}`
                              : METRIC_BY_KEY[c.metric].hint || ''}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0 text-slate-400 hover:text-red-600"
                            onClick={() => removeCriterion(level, ci)}
                            disabled={level.criteria.length === 1}
                            title="Remove criterion"
                          >
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ))}
                      {level.criteria.length < KRA_METRICS.length && (
                        <button
                          type="button"
                          onClick={() => addCriterion(level)}
                          className="ml-11 inline-flex items-center gap-1 text-xs font-medium text-orange-600 hover:text-orange-700"
                        >
                          <Plus className="h-3 w-3" /> Add criterion
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Fallback */}
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-slate-300 p-3 sm:p-4">
              <span className="text-sm font-medium text-slate-700">If no level is met, mark as</span>
              <Select value={fallbackStatus} onValueChange={(v) => setFallbackStatus(v as KraStatus)}>
                <SelectTrigger className="h-9 w-[150px] rounded-lg border-slate-200 bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {KRA_STATUSES.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <p className="flex items-start gap-1.5 text-xs text-slate-500">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                Put the strictest level first (e.g. Present: AC ≥ 20 and TT ≥ 5400, then Half Day: AC ≥ 10 and TT ≥ 2700). In payroll:{' '}
                {KRA_STATUSES.map((s) => `${s.label} = ${s.payroll}`).join(', ')}.
              </span>
            </p>
          </div>

          <DialogFooter className="border-t border-slate-100 bg-white px-6 py-4">
            <div className="flex w-full gap-3 sm:w-auto">
              <Button variant="outline" onClick={() => setDialogOpen(false)} className="rounded-xl border-slate-200">
                Cancel
              </Button>
              <Button onClick={submit} disabled={saving} className="rounded-xl bg-orange-500 text-white hover:bg-orange-600">
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <style>{`
        .custom-scrollbar { scrollbar-width: none; -ms-overflow-style: none; }
        .custom-scrollbar::-webkit-scrollbar { display: none; }
      `}</style>
    </div>
  );
}
