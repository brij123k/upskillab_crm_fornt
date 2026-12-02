import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Ban,
  Building2,
  Cake,
  CalendarCheck,
  CalendarClock,
  ClipboardCheck,
  DoorOpen,
  FileSignature,
  LayoutDashboard,
  Loader2,
  PartyPopper,
  Receipt,
  RefreshCw,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { KpiCard, KpiGrid } from '@/components/reports/ReportUI';
import { Card, Empty, PageHeader, Spinner, StatusPill } from '@/components/hr/HrUI';
import { errMsg, fmtDate, hrApi, inr, useHrAccess } from '@/lib/hrApi';

type Person = { _id: string; name?: string; employeeId?: number };

interface HrDashboard {
  scope: 'all' | 'team';
  date: string;
  headcount: { total: number; working: number; active: number; probation: number; inactive: number; resigned: number; blocked: number; newThisMonth: number };
  byDepartment: { name: string; count: number }[];
  attendanceToday: { total: number; present: number; halfDay: number; onLeave: number; absent: number; weekOffOrHoliday: number; notMarked: number };
  onLeaveToday: (Person & { leaveType?: string; from?: string; to?: string })[];
  pendingLeaves: number;
  onboarding: { linkShared: number; awaitingReview: number; awaitingReviewList: (Person & { submittedAt?: string })[] };
  offers?: {
    notSent: number;
    awaitingResponse: number;
    accepted: number;
    declined: number;
    readyToJoin: number;
    joiningSoon: (Person & { joiningDate?: string; designation?: string; accountApproved?: boolean })[];
  };
  exits: {
    pending: number;
    pendingList: { _id: string; employee: Person; status: string; lastWorkingDay?: string; reasonCategory?: string }[];
    upcoming: { _id: string; employee: Person; status: string; lastWorkingDay?: string }[];
  };
  expenses: { awaitingApproval: { count: number; amount: number }; awaitingPayment: { count: number; amount: number } };
  newJoiners: (Person & { dateOfJoining: string })[];
  birthdays: (Person & { date: string; inDays: number })[];
  anniversaries: (Person & { dateOfJoining: string; years: number })[];
}

const who = (p?: Person) => (p ? `${p.name || 'Unknown'}${p.employeeId ? ` · #${p.employeeId}` : ''}` : '—');
const dayMonth = (mmdd: string) => {
  const [m, d] = mmdd.split('-').map(Number);
  return new Date(2000, m - 1, d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
};

export function HrDashboardPage() {
  const access = useHrAccess();
  const panel = useLocation().pathname.startsWith('/admin') ? 'admin' : 'bd';
  const [data, setData] = useState<HrDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [denied, setDenied] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await hrApi.get<HrDashboard>('/hr/dashboard'));
      setDenied(false);
    } catch (e: any) {
      if (e?.statusCode === 403) setDenied(true);
      else toast.error(errMsg(e, 'Could not load the HR dashboard'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (denied || (access.loaded && !access.hr.dashboard && !access.isAdmin)) {
    return (
      <div className="p-1">
        <PageHeader icon={LayoutDashboard} title="HR Dashboard" />
        <Empty text="You do not have access to the HR dashboard." icon={LayoutDashboard} />
      </div>
    );
  }

  const h = data?.headcount;
  const att = data?.attendanceToday;
  const presentPct = att && att.total ? Math.round(((att.present + att.halfDay * 0.5) / att.total) * 100) : 0;

  return (
    <div className="space-y-6 p-1">
      <PageHeader
        icon={LayoutDashboard}
        title="HR Dashboard"
        subtitle={
          data
            ? `${data.scope === 'all' ? 'All employees' : 'You and your team'} · ${fmtDate(data.date)}`
            : 'People overview'
        }
        actions={
          <Button variant="outline" size="sm" onClick={load} disabled={loading} className="h-9 rounded-xl">
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            <span className="ml-1.5">Refresh</span>
          </Button>
        }
      />

      {!data && loading ? (
        <Spinner />
      ) : !data ? (
        <Empty text="No data." icon={LayoutDashboard} />
      ) : (
        <>
          <KpiGrid cols={5}>
            <KpiCard icon={Users} tone="blue" label="Working employees" value={h!.working} sub={`${h!.active} active · ${h!.probation} probation`} />
            <KpiCard icon={UserCheck} tone="green" label="Present today" value={`${att!.present}/${att!.total}`} sub={`${att!.notMarked} not marked`} progress={presentPct} />
            <KpiCard icon={CalendarClock} tone="amber" label="On leave today" value={att!.onLeave} sub={`${data.pendingLeaves} leave request(s) pending`} />
            <KpiCard icon={UserPlus} tone="violet" label="New this month" value={h!.newThisMonth} sub={`${data.onboarding.awaitingReview} onboarding to review`} />
            <KpiCard icon={DoorOpen} tone="rose" label="Pending exits" value={data.exits.pending} sub={`${data.exits.upcoming.length} leaving in 30 days`} />
          </KpiGrid>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card title={<span className="flex items-center gap-1.5"><CalendarCheck className="h-4 w-4" /> Attendance today</span>}>
              <div className="grid grid-cols-2 gap-2 text-sm">
                {[
                  ['Present', att!.present, 'text-emerald-700'],
                  ['Half day', att!.halfDay, 'text-amber-700'],
                  ['On leave', att!.onLeave, 'text-blue-700'],
                  ['Absent', att!.absent, 'text-rose-700'],
                  ['Week off / holiday', att!.weekOffOrHoliday, 'text-slate-600'],
                  ['Not marked', att!.notMarked, 'text-slate-600'],
                ].map(([label, value, cls]) => (
                  <div key={label as string} className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
                    <p className="text-xs text-slate-500">{label}</p>
                    <p className={`text-lg font-semibold tabular-nums ${cls}`}>{value}</p>
                  </div>
                ))}
              </div>
            </Card>

            <Card title={<span className="flex items-center gap-1.5"><Users className="h-4 w-4" /> Headcount</span>}>
              <div className="space-y-2 text-sm">
                {[
                  ['Total accounts', h!.total],
                  ['Active', h!.active],
                  ['Probation', h!.probation],
                  ['Inactive', h!.inactive],
                  ['Resigned', h!.resigned],
                ].map(([label, value]) => (
                  <div key={label as string} className="flex items-center justify-between border-b border-slate-100 pb-1.5 last:border-0">
                    <span className="text-slate-600">{label}</span>
                    <b className="tabular-nums text-slate-800">{value}</b>
                  </div>
                ))}
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1 text-slate-600"><Ban className="h-3.5 w-3.5 text-red-500" /> Blocked</span>
                  <b className="tabular-nums text-red-600">{h!.blocked}</b>
                </div>
              </div>
            </Card>

            <Card title={<span className="flex items-center gap-1.5"><Receipt className="h-4 w-4" /> Expenses</span>} actions={<Link to={`/${panel}/hr/expenses`} className="text-xs font-medium text-orange-600 hover:underline">Open</Link>}>
              <div className="space-y-3 text-sm">
                <div className="rounded-lg border border-amber-100 bg-amber-50 px-3 py-2">
                  <p className="text-xs text-amber-700">Awaiting approval</p>
                  <p className="text-lg font-semibold text-slate-800">{data.expenses.awaitingApproval.count} <span className="text-sm font-normal text-slate-500">· {inr(data.expenses.awaitingApproval.amount)}</span></p>
                </div>
                <div className="rounded-lg border border-blue-100 bg-blue-50 px-3 py-2">
                  <p className="text-xs text-blue-700">Approved, not paid</p>
                  <p className="text-lg font-semibold text-slate-800">{data.expenses.awaitingPayment.count} <span className="text-sm font-normal text-slate-500">· {inr(data.expenses.awaitingPayment.amount)}</span></p>
                </div>
              </div>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <ListCard
              icon={CalendarClock}
              title="On leave today"
              empty="Nobody is on approved leave today."
              items={data.onLeaveToday.map((l) => ({
                key: l._id,
                left: who(l),
                right: `${l.leaveType || 'Leave'} · ${fmtDate(l.from)}${l.to && l.to !== l.from ? ` – ${fmtDate(l.to)}` : ''}`,
              }))}
            />
            <ListCard
              icon={ClipboardCheck}
              title="Onboarding to review"
              link={`/${panel}/users`}
              empty={`No submitted onboarding forms. ${data.onboarding.linkShared} link(s) still with employees.`}
              items={data.onboarding.awaitingReviewList.map((p) => ({ key: p._id, left: who(p), right: p.submittedAt ? `Submitted ${fmtDate(p.submittedAt)}` : 'Submitted' }))}
            />
            <ListCard
              icon={FileSignature}
              title="Offer letters & joining"
              link={`/${panel}/users`}
              empty={
                data.offers
                  ? `${data.offers.notSent} offer letter(s) not sent · ${data.offers.awaitingResponse} awaiting reply · ${data.offers.declined} declined`
                  : 'No offer letters yet.'
              }
              items={[
                ...(data.offers && (data.offers.notSent || data.offers.awaitingResponse)
                  ? [{ key: 'summary', left: <span className="text-rose-700">{data.offers.notSent} not sent · {data.offers.awaitingResponse} awaiting reply</span>, right: `${data.offers.declined} declined` }]
                  : []),
                ...(data.offers?.joiningSoon || []).map((p) => ({
                  key: p._id,
                  left: who(p),
                  right: `${p.accountApproved ? 'Account approved' : 'Accepted – approve account'}${p.joiningDate ? ` · joins ${fmtDate(p.joiningDate)}` : ''}`,
                })),
              ]}
            />
            <ListCard
              icon={DoorOpen}
              title="Exit requests"
              link={`/${panel}/hr/exit`}
              empty="No pending exits or upcoming last working days."
              items={[
                ...data.exits.pendingList.map((e) => ({ key: e._id, left: who(e.employee), right: <span className="flex items-center gap-2">{e.lastWorkingDay ? fmtDate(e.lastWorkingDay) : ''} <StatusPill status="pending" /></span> })),
                ...data.exits.upcoming.map((e) => ({ key: `u-${e._id}`, left: who(e.employee), right: <span className="flex items-center gap-2">Last day {fmtDate(e.lastWorkingDay)} <StatusPill status="approved" /></span> })),
              ]}
            />
            <ListCard
              icon={UserPlus}
              title="New joiners this month"
              empty="No new joiners this month."
              items={data.newJoiners.map((p) => ({ key: p._id, left: who(p), right: `Joined ${fmtDate(p.dateOfJoining)}` }))}
            />
            <ListCard
              icon={Cake}
              title="Birthdays (next 30 days)"
              empty="No birthdays in the next 30 days."
              items={data.birthdays.map((p) => ({ key: p._id, left: who(p), right: p.inDays === 0 ? 'Today 🎉' : `${dayMonth(p.date)} · in ${p.inDays} day${p.inDays === 1 ? '' : 's'}` }))}
            />
            <ListCard
              icon={PartyPopper}
              title="Work anniversaries this month"
              empty="No work anniversaries this month."
              items={data.anniversaries.map((p) => ({ key: p._id, left: who(p), right: `${p.years} year${p.years === 1 ? '' : 's'} · ${fmtDate(p.dateOfJoining)}` }))}
            />
          </div>

          {data.byDepartment.length > 0 && (
            <Card title={<span className="flex items-center gap-1.5"><Building2 className="h-4 w-4" /> Working employees by department</span>}>
              <div className="space-y-2">
                {data.byDepartment.map((d) => (
                  <div key={d.name} className="flex items-center gap-3 text-sm">
                    <span className="w-40 shrink-0 truncate text-slate-600" title={d.name}>{d.name}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-orange-500" style={{ width: `${Math.max(4, Math.round((d.count / Math.max(1, h!.working)) * 100))}%` }} />
                    </div>
                    <b className="w-8 text-right tabular-nums text-slate-800">{d.count}</b>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

function ListCard({
  icon: Icon,
  title,
  items,
  empty,
  link,
}: {
  icon: any;
  title: string;
  items: { key: string; left: ReactNode; right: ReactNode }[];
  empty: string;
  link?: string;
}) {
  return (
    <Card
      title={<span className="flex items-center gap-1.5"><Icon className="h-4 w-4" /> {title}{items.length ? <span className="text-slate-400">({items.length})</span> : null}</span>}
      actions={link ? <Link to={link} className="text-xs font-medium text-orange-600 hover:underline">Open</Link> : undefined}
      bodyClassName="p-0"
    >
      {items.length ? (
        <ul className="divide-y divide-slate-100">
          {items.map((it) => (
            <li key={it.key} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
              <span className="truncate font-medium text-slate-800">{it.left}</span>
              <span className="shrink-0 text-xs text-slate-500">{it.right}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-4 py-6 text-center text-sm text-slate-400">{empty}</p>
      )}
    </Card>
  );
}

export default HrDashboardPage;
