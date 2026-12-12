import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, BadgeCheck, CheckCircle2, Clock, KeyRound, Loader2, Mail, RefreshCw, Send, UserCheck, XCircle } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { errMsg, fmtDate, fmtDateTime, hrApi } from '@/lib/hrApi';
import { loadSignatory, longDate, offerLetterPages, todayIso } from '@/lib/letterTemplates';
import { Field, LetterComposer, PdfLink, SignatoryFields, reserveNumber } from './LetterParts';

export type OfferStatus = 'generated' | 'sent' | 'accepted' | 'declined';

export const OFFER_LABELS: Record<OfferStatus, string> = {
  generated: 'Offer letter not sent',
  sent: 'Offer sent – awaiting reply',
  accepted: 'Offer accepted',
  declined: 'Offer declined',
};

/** Small status chip for the users table. */
export function OfferBadge({ offer, joining }: { offer?: { status?: OfferStatus } | null; joining?: { status?: string } | null }) {
  if (!offer?.status) return null;
  const joined = joining?.status === 'joined';
  const ready = joining?.status === 'ready';
  const label = joined ? 'Joined' : ready ? 'Account approved – joining' : OFFER_LABELS[offer.status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset',
        joined && 'bg-emerald-50 text-emerald-700 ring-emerald-200',
        !joined && ready && 'bg-teal-50 text-teal-700 ring-teal-200',
        !joined && !ready && offer.status === 'generated' && 'bg-rose-50 text-rose-700 ring-rose-200',
        !joined && !ready && offer.status === 'sent' && 'bg-sky-50 text-sky-700 ring-sky-200',
        !joined && !ready && offer.status === 'accepted' && 'bg-emerald-50 text-emerald-700 ring-emerald-200',
        !joined && !ready && offer.status === 'declined' && 'bg-slate-100 text-slate-600 ring-slate-200',
      )}
    >
      {label}
    </span>
  );
}

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00+05:30`);
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
};

const LOGIN_URLS_KEY = 'joining-login-urls';
const loadUrls = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(LOGIN_URLS_KEY) || '{}') || {};
    return { mailLoginUrl: String(saved.mailLoginUrl || '') };
  } catch {
    return { mailLoginUrl: '' };
  }
};

const randomPassword = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#$';
  const a = new Uint32Array(12);
  crypto.getRandomValues(a);
  return Array.from(a, (x) => chars[x % chars.length]).join('');
};

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  userId: string | null;
  userName?: string;
  onChanged?: () => void;
  /** Open on the Joining tab. */
  initialTab?: 'offer' | 'joining';
}

export function OfferLetterModal({ open, onOpenChange, userId, userName, onChanged, initialTab = 'offer' }: Props) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<'offer' | 'joining'>(initialTab);
  const [editing, setEditing] = useState(false);
  const [pages, setPages] = useState<string[] | null>(null);
  const [number, setNumber] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [signatory, setSignatory] = useState(loadSignatory());
  const [form, setForm] = useState({
    designation: '',
    department: '',
    joiningDate: '',
    annualCtc: '',
    location: 'Noida, Uttar Pradesh',
    probationMonths: '6',
    noticeDays: '30',
    respondBy: '',
    variablePay: '',
    jurisdiction: 'Noida, Uttar Pradesh',
  });
  const [cred, setCred] = useState({
    joinedOn: todayIso(),
    companyEmail: '',
    companyEmailPassword: '',
    crmLoginUrl: `${window.location.origin}/login`,
    ...loadUrls(),
  });

  const load = async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const d: any = await hrApi.get(`/letters/employee/${userId}`);
      setData(d);
      const e = d.employee || {};
      const o = d.offerLetter || {};
      setForm((f) => ({
        ...f,
        designation: o.designation || e.designation || '',
        department: o.department || e.department || '',
        joiningDate: o.joiningDate || '',
        annualCtc: String(o.annualCtc || d.salary?.annualCtc || ''),
        respondBy: addDays(todayIso(), 7),
      }));
      setCred((c) => ({ ...c, companyEmail: c.companyEmail || d.joining?.companyEmail || '' }));
      setEditing(!o.status || o.status === 'declined');
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not load the employee'));
      onOpenChange(false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open || !userId) return;
    setTab(initialTab);
    setPages(null);
    setNumber('');
    setData(null);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, userId]);

  const o = data?.offerLetter || null;
  const joining = data?.joining || null;
  const access = data?.access || {};
  const approved = data?.onboardingStatus === 'approved';

  const prepare = async () => {
    if (!form.designation.trim()) return toast.error('Enter the designation');
    if (!form.joiningDate) return toast.error('Choose the expected joining date');
    if (!(Number(form.annualCtc) > 0)) return toast.error('Enter the annual CTC');
    if (Number(form.variablePay) > Number(form.annualCtc)) return toast.error('Variable pay cannot be more than the CTC');
    setBusy('prepare');
    try {
      const ref = number || (await reserveNumber('offer'));
      setNumber(ref);
      // Annexure I follows the CTC on the letter: the approved structure's
      // breakup, or a fresh one from the salary rules when HR typed another CTC.
      const ctcChanged = !data?.salary || Number(form.annualCtc) !== Number(data.salary.annualCtc);
      let salary = data?.salary || null;
      if (ctcChanged) {
        const breakup: any = await hrApi.post('/payroll/structures/preview', { annualCtc: Number(form.annualCtc) }).catch(() => null);
        salary = breakup?.earnings ? { breakup, employerPfInCtc: !!breakup.employerPfInCtc } : null;
      }
      setPages(
        await offerLetterPages({
          employee: { ...data.employee, designation: form.designation },
          number: ref,
          date: todayIso(),
          designation: form.designation.trim(),
          department: form.department.trim(),
          joiningDate: form.joiningDate,
          annualCtc: Number(form.annualCtc),
          location: form.location.trim() || 'Noida, Uttar Pradesh',
          probationMonths: Number(form.probationMonths) || 6,
          noticeDays: Number(form.noticeDays) || 30,
          respondBy: form.respondBy || undefined,
          variablePay: Number(form.variablePay) || 0,
          jurisdiction: form.jurisdiction.trim() || undefined,
          salary,
          signatory,
        }),
      );
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not prepare the letter'));
    } finally {
      setBusy(null);
    }
  };

  const saveGenerated = async (fileUrl: string) => {
    await hrApi.post(`/letters/offer/${userId}`, {
      number,
      designation: form.designation.trim(),
      department: form.department.trim() || undefined,
      joiningDate: form.joiningDate,
      annualCtc: Number(form.annualCtc) || undefined,
      fileUrl,
    });
    toast.success('Offer letter generated – it is not sent yet');
    setPages(null);
    setEditing(false);
    await load();
    onChanged?.();
  };

  const act = async (key: string, fn: () => Promise<any>, ok: string) => {
    setBusy(key);
    try {
      const r: any = await fn();
      toast.success(r?.message || ok);
      await load();
      onChanged?.();
      return r;
    } catch (e: any) {
      toast.error(errMsg(e, 'Something went wrong'));
    } finally {
      setBusy(null);
    }
  };

  const send = () => act('send', () => hrApi.post(`/letters/offer/${userId}/send`, { baseUrl: window.location.origin }), 'Offer letter emailed to the candidate');
  const approveAccount = () => act('approve', () => hrApi.post(`/letters/offer/${userId}/approve-account`, form.joiningDate ? { joiningDate: form.joiningDate } : {}), 'Account approved – activate it on the joining day');

  const activate = (resendOnly: boolean) => {
    const missing = !cred.companyEmail ? 'company email' : !cred.companyEmailPassword ? 'company email password' : null;
    if (missing) return toast.error(`Enter the ${missing}`);
    try {
      localStorage.setItem(LOGIN_URLS_KEY, JSON.stringify({ mailLoginUrl: cred.mailLoginUrl }));
    } catch {
      /* ignore */
    }
    return act(
      'activate',
      () =>
        hrApi.post(`/letters/joining/${userId}/activate`, {
          joinedOn: cred.joinedOn || undefined,
          companyEmail: cred.companyEmail.trim(),
          companyEmailPassword: cred.companyEmailPassword,
          mailLoginUrl: cred.mailLoginUrl.trim() || undefined,
          crmLoginUrl: cred.crmLoginUrl.trim() || undefined,
          resendOnly,
        }),
      resendOnly ? 'Login details emailed again (CRM password reset)' : 'Panel activated and login details emailed',
    );
  };

  const steps = useMemo(
    () => [
      { label: 'Generated', done: !!o?.status },
      { label: 'Sent', done: !!o?.sentAt || ['accepted', 'declined'].includes(o?.status) },
      { label: o?.status === 'declined' ? 'Declined' : 'Accepted', done: ['accepted', 'declined'].includes(o?.status), bad: o?.status === 'declined' },
      { label: 'Account approved', done: !!joining?.status },
      { label: 'Joined', done: joining?.status === 'joined' },
    ],
    [o, joining],
  );

  // Login details go to the email they registered with (the CRM login becomes the company email).
  const personalEmail = joining?.personalEmail || data?.employee?.email;
  const beforeJoining = o?.joiningDate && cred.joinedOn && cred.joinedOn < o.joiningDate;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[94vh] overflow-y-auto rounded-2xl sm:max-w-[960px]">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold text-slate-800">Offer letter & joining: {data?.employee?.name || userName}</DialogTitle>
          <DialogDescription>Generate the offer on the Upskillab letterhead, send it, then activate the account on the joining day.</DialogDescription>
        </DialogHeader>

        {loading || !data ? (
          <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-orange-500" /></div>
        ) : (
          <div className="space-y-4">
            <ol className="flex flex-wrap gap-2">
              {steps.map((s, i) => (
                <li
                  key={s.label}
                  className={cn(
                    'flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset',
                    s.bad ? 'bg-rose-50 text-rose-700 ring-rose-200' : s.done ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-slate-50 text-slate-500 ring-slate-200',
                  )}
                >
                  {s.bad ? <XCircle className="h-3.5 w-3.5" /> : s.done ? <CheckCircle2 className="h-3.5 w-3.5" /> : <span className="text-[10px]">{i + 1}</span>}
                  {s.label}
                </li>
              ))}
            </ol>

            {!approved && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> Approve the onboarding form first – the offer letter is generated after approval.
              </div>
            )}

            <Tabs value={tab} onValueChange={(v) => setTab(v as any)}>
              <TabsList className="h-auto gap-1 rounded-xl bg-slate-100 p-1 text-black">
                <TabsTrigger value="offer" className="rounded-lg px-4 py-1.5 data-[state=active]:bg-orange-500 data-[state=active]:text-white">Offer letter</TabsTrigger>
                <TabsTrigger value="joining" className="rounded-lg px-4 py-1.5 data-[state=active]:bg-orange-500 data-[state=active]:text-white">Joining & credentials</TabsTrigger>
              </TabsList>

              {/* ---------------- offer ---------------- */}
              <TabsContent value="offer" className="space-y-4 pt-3">
                {o?.status && !editing && (
                  <div className="space-y-3 rounded-xl border border-slate-200 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-800">{OFFER_LABELS[o.status as OfferStatus]}</p>
                        <p className="text-xs text-slate-500">
                          {o.number && <>Ref {o.number} · </>}
                          {o.designation} · Joining {longDate(o.joiningDate)}
                          {o.generatedAt && <> · generated {fmtDateTime(o.generatedAt)}</>}
                        </p>
                      </div>
                      <PdfLink url={o.fileUrl} label="View offer letter" />
                    </div>
                    {o.status === 'generated' && (
                      <p className="flex items-center gap-1.5 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"><Clock className="h-3.5 w-3.5" /> Not sent to the employee yet.</p>
                    )}
                    {o.status === 'sent' && (
                      <p className="flex items-center gap-1.5 rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-800"><Mail className="h-3.5 w-3.5" /> Sent {fmtDateTime(o.sentAt)}{o.sentCount > 1 ? ` (${o.sentCount} times)` : ''} – waiting for the candidate to accept or decline.</p>
                    )}
                    {o.status === 'accepted' && (
                      <p className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800"><BadgeCheck className="h-3.5 w-3.5" /> Accepted {fmtDateTime(o.respondedAt)}.</p>
                    )}
                    {o.status === 'declined' && (
                      <div className="rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-700"><b>Declined {fmtDateTime(o.respondedAt)}.</b> Reason: {o.declineReason || '—'}</div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {access.offerLetters && ['generated', 'sent'].includes(o.status) && (
                        <Button onClick={send} disabled={!!busy} className="rounded-lg bg-orange-500 text-white hover:bg-orange-600">
                          {busy === 'send' ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Send className="mr-1.5 h-4 w-4" />}
                          {o.status === 'sent' ? 'Send again' : 'Send to employee'}
                        </Button>
                      )}
                      {access.offerLetters && o.status !== 'accepted' && (
                        <Button variant="outline" onClick={() => setEditing(true)} disabled={!!busy} className="rounded-lg">
                          <RefreshCw className="mr-1.5 h-4 w-4" /> Generate a new offer letter
                        </Button>
                      )}
                    </div>
                    {o.status === 'accepted' && !joining?.status && access.offerLetters && (
                      <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
                        <p className="text-sm font-semibold text-slate-800">Approve the account</p>
                        <p className="text-xs text-slate-600">The account stays inactive until the joining day. You can change the expected joining date here.</p>
                        <div className="flex flex-wrap items-end gap-2">
                          <Field label="Expected joining date">
                            <Input type="date" className="h-9 w-44" value={form.joiningDate} onChange={(e) => setForm((f) => ({ ...f, joiningDate: e.target.value }))} />
                          </Field>
                          <Button onClick={approveAccount} disabled={!!busy} className="rounded-lg bg-emerald-600 text-white hover:bg-emerald-700">
                            {busy === 'approve' ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <UserCheck className="mr-1.5 h-4 w-4" />} Approve account
                          </Button>
                        </div>
                      </div>
                    )}
                    {joining?.status === 'ready' && (
                      <p className="text-xs text-teal-700">Account approved {fmtDateTime(joining.approvedAt)} – activate it from “Joining & credentials” on the joining day.</p>
                    )}
                  </div>
                )}

                {(editing || !o?.status) && access.offerLetters && approved && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-4">
                      <Field label="Designation" required className="lg:col-span-2">
                        <Input className="h-9" value={form.designation} onChange={(e) => setForm((f) => ({ ...f, designation: e.target.value }))} placeholder="e.g. Business Development Executive" />
                      </Field>
                      <Field label="Department" className="lg:col-span-2">
                        <Input className="h-9" value={form.department} onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))} />
                      </Field>
                      <Field label="Expected joining date" required>
                        <Input type="date" className="h-9" min={todayIso()} value={form.joiningDate} onChange={(e) => setForm((f) => ({ ...f, joiningDate: e.target.value }))} />
                      </Field>
                      <Field label="Annual CTC (₹)" required hint={data.salary ? `Approved structure: ₹${Number(data.salary.annualCtc).toLocaleString('en-IN')}` : undefined}>
                        <Input type="number" min={0} className="h-9" value={form.annualCtc} onChange={(e) => setForm((f) => ({ ...f, annualCtc: e.target.value }))} />
                      </Field>
                      <Field label="Place of work">
                        <Input className="h-9" value={form.location} onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))} />
                      </Field>
                      <Field label="Reply by">
                        <Input type="date" className="h-9" value={form.respondBy} onChange={(e) => setForm((f) => ({ ...f, respondBy: e.target.value }))} />
                      </Field>
                      <Field label="Probation (months)">
                        <Input type="number" min={0} className="h-9" value={form.probationMonths} onChange={(e) => setForm((f) => ({ ...f, probationMonths: e.target.value }))} />
                      </Field>
                      <Field label="Notice period (days)">
                        <Input type="number" min={0} className="h-9" value={form.noticeDays} onChange={(e) => setForm((f) => ({ ...f, noticeDays: e.target.value }))} />
                      </Field>
                      <Field label="Variable / performance pay (₹/year)" hint="Part of the CTC. Leave empty if none.">
                        <Input type="number" min={0} className="h-9" value={form.variablePay} onChange={(e) => setForm((f) => ({ ...f, variablePay: e.target.value }))} placeholder="0" />
                      </Field>
                      <Field label="Courts for disputes (city)">
                        <Input className="h-9" value={form.jurisdiction} onChange={(e) => setForm((f) => ({ ...f, jurisdiction: e.target.value }))} />
                      </Field>
                      <SignatoryFields value={signatory} onChange={setSignatory} />
                      <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4">
                        <Button onClick={prepare} disabled={!!busy} className="rounded-lg bg-slate-900 text-white hover:bg-slate-800">
                          {busy === 'prepare' ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
                          {pages ? 'Refresh letter from these details' : 'Prepare offer letter'}
                        </Button>
                        {o?.status && (
                          <Button variant="ghost" onClick={() => { setEditing(false); setPages(null); }} disabled={!!busy}>Cancel</Button>
                        )}
                      </div>
                    </div>
                    {pages && (
                      <LetterComposer
                        pages={pages}
                        fileName={`Offer-Letter-${data.employee?.name || ''}`}
                        generateLabel="Generate offer letter"
                        onGenerated={saveGenerated}
                      />
                    )}
                  </div>
                )}
                {!access.offerLetters && <p className="text-sm text-slate-500">You can view the offer status. Generating or sending offer letters needs the “Offer letters” HR permission.</p>}
              </TabsContent>

              {/* ---------------- joining ---------------- */}
              <TabsContent value="joining" className="space-y-4 pt-3">
                {!joining?.status ? (
                  <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
                    {o?.status === 'accepted' ? 'Approve the account on the Offer letter tab first.' : 'The candidate has to accept the offer letter first.'}
                  </p>
                ) : !access.joining ? (
                  <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">Activating the panel needs the “Joining – activate panel & send credentials” HR permission.</p>
                ) : (
                  <div className="space-y-4 rounded-xl border border-slate-200 p-4">
                    {joining.status === 'joined' ? (
                      <p className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                        <BadgeCheck className="h-4 w-4" /> Joined on {fmtDate(joining.joinedOn)} · panel active
                        {joining.credentialsSentAt && <> · credentials sent {fmtDateTime(joining.credentialsSentAt)}</>}
                      </p>
                    ) : (
                      <p className="text-sm text-slate-600">
                        Expected joining date: <b>{longDate(o?.joiningDate)}</b>. On the day the employee joins, enter their company email details below. The panel is activated and the login details are emailed to <b>{personalEmail}</b>.
                      </p>
                    )}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Field label="Joining date">
                        <Input type="date" className="h-9" value={cred.joinedOn} onChange={(e) => setCred((c) => ({ ...c, joinedOn: e.target.value }))} disabled={joining.status === 'joined'} />
                      </Field>
                      <div />
                      <Field label="Company email" required>
                        <Input className="h-9" type="email" value={cred.companyEmail} onChange={(e) => setCred((c) => ({ ...c, companyEmail: e.target.value }))} placeholder="name@upskillab.com" />
                      </Field>
                      <Field label="Company email password" required>
                        <div className="flex gap-1.5">
                          <Input className="h-9" value={cred.companyEmailPassword} onChange={(e) => setCred((c) => ({ ...c, companyEmailPassword: e.target.value }))} />
                          <Button type="button" variant="outline" size="sm" className="h-9" onClick={() => setCred((c) => ({ ...c, companyEmailPassword: randomPassword() }))} title="Generate"><KeyRound className="h-3.5 w-3.5" /></Button>
                        </div>
                      </Field>
                      <Field label="Professional email login link" className="sm:col-span-2">
                        <Input className="h-9" value={cred.mailLoginUrl} onChange={(e) => setCred((c) => ({ ...c, mailLoginUrl: e.target.value }))} placeholder="https://mail.example.com" />
                      </Field>
                      <Field label="CRM login link" className="sm:col-span-2">
                        <Input className="h-9" value={cred.crmLoginUrl} onChange={(e) => setCred((c) => ({ ...c, crmLoginUrl: e.target.value }))} placeholder="https://crm.example.com/login" />
                      </Field>
                      <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2.5 text-xs leading-relaxed text-sky-900 sm:col-span-2">
                        <p className="font-semibold">CRM login</p>
                        <p>The <b>company email</b> above also becomes the employee’s CRM login email. The CRM password is <b>first name@first 4 digits of the phone number</b> and is sent in the email.</p>
                        <p className="mt-1">The email goes to <b>{personalEmail}</b> with: company email + password + email login link, CRM login email + password + CRM login link, and first-login instructions.</p>
                        {joining.status === 'joined' && <p className="mt-1 text-amber-800">Sending again resets the CRM password to first name@first 4 phone digits (any password the employee changed stops working).</p>}
                      </div>
                    </div>
                    {beforeJoining && joining.status !== 'joined' && (
                      <p className="flex items-center gap-1.5 text-xs font-medium text-amber-700"><AlertTriangle className="h-3.5 w-3.5" /> This is before the expected joining date ({longDate(o.joiningDate)}).</p>
                    )}
                    <div className="flex justify-end">
                      <Button onClick={() => activate(joining.status === 'joined')} disabled={!!busy} className="rounded-lg bg-orange-500 text-white hover:bg-orange-600">
                        {busy === 'activate' ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Mail className="mr-1.5 h-4 w-4" />}
                        {joining.status === 'joined' ? 'Email login details again' : 'Activate panel & send login details'}
                      </Button>
                    </div>
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
