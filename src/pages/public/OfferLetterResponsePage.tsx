import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import { ArrowLeft, BadgeCheck, BriefcaseBusiness, CalendarDays, Download, FileText, Hash, Loader2, Lock, Mail, ThumbsDown, ThumbsUp, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import ApiConfig from '@/config/apiConfig';
import { longDate } from '@/lib/letterTemplates';
import { cn } from '@/lib/utils';
import { PORTAL_HR_EMAIL, PortalShell } from '@/components/onboarding/PortalShell';

type Offer = {
  name: string;
  designation?: string;
  joiningDate?: string;
  number?: string;
  fileUrl?: string;
  status?: 'generated' | 'sent' | 'accepted' | 'declined';
  respondedAt?: string;
  declineReason?: string;
  hrEmail?: string;
};

const errorText = (e: any, fallback: string) => {
  const m = e?.response?.data?.message;
  return Array.isArray(m) ? m.join(', ') : typeof m === 'string' && m ? m : fallback;
};

const card = 'rounded-[18px] border border-[#ece7e1] bg-white shadow-[0_12px_35px_rgba(67,20,7,0.06)]';
const kicker = 'text-[11px] font-extrabold uppercase tracking-[0.12em] text-orange-600';

/** Public page from the offer email: read the letter, then accept or decline (with a reason). Same layout as the onboarding form. */
export function OfferLetterResponsePage() {
  const { token = '' } = useParams();
  const [offer, setOffer] = useState<Offer | null>(null);
  const [loading, setLoading] = useState(true);
  /** Why the offer could not be shown: bad link, expired, or a load error (retry). */
  const [failure, setFailure] = useState<null | 'invalid' | 'expired' | 'error'>(null);
  const [reload, setReload] = useState(0);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<'yes' | 'no' | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    document.title = 'Offer Letter | Upskillab';
    setLoading(true);
    setFailure(null);
    axios
      .get(`${ApiConfig.url}/offer-letter/${token}`)
      .then((r) => setOffer(r.data))
      .catch((e) => {
        const status = e?.response?.status;
        // Only a real "not found" means the link is wrong; network / server errors can be retried.
        setFailure(status === 404 ? 'invalid' : status === 410 ? 'expired' : 'error');
      })
      .finally(() => setLoading(false));
  }, [token, reload]);

  const respond = async (accept: boolean) => {
    setError('');
    if (!accept && !reason.trim()) {
      setError('Please tell us why you are declining the offer.');
      return;
    }
    setBusy(accept ? 'yes' : 'no');
    try {
      const r = await axios.post(`${ApiConfig.url}/offer-letter/${token}/respond`, { accept, reason: accept ? undefined : reason.trim() });
      setOffer(r.data);
    } catch (e) {
      setError(errorText(e, 'Could not save your response. Please try again.'));
    } finally {
      setBusy(null);
    }
  };

  const hrEmail = offer?.hrEmail || PORTAL_HR_EMAIL;
  const first = (offer?.name || '').split(' ')[0];

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#f7f5f2]">
        <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
        <p className="text-sm text-slate-500">Loading your offer letter…</p>
      </div>
    );
  }

  /* -------- final / unavailable states -------- */

  if (failure === 'expired') {
    return (
      <StatusPage hrEmail={hrEmail} eyebrow="Offer letter" heroTitle="Your offer letter" icon={<CalendarDays className="h-7 w-7 text-orange-500" />} title="Offer expired">
        The joining date for this offer has passed, so it can no longer be accepted. Please contact{' '}
        <a className="font-semibold text-orange-600" href={`mailto:${hrEmail}`}>{hrEmail}</a>.
      </StatusPage>
    );
  }

  if (failure === 'error') {
    return (
      <StatusPage hrEmail={hrEmail} eyebrow="Offer letter" heroTitle="Your offer letter" icon={<Lock className="h-7 w-7 text-orange-500" />} title="Could not load your offer">
        We could not reach our server just now. Please check your internet connection and try again.
        <p className="mt-5">
          <Button onClick={() => setReload((n) => n + 1)} className="rounded-[10px] bg-[#f86306] font-bold text-white hover:bg-[#e05705]">
            Try again
          </Button>
        </p>
      </StatusPage>
    );
  }

  if (failure || !offer) {
    return (
      <StatusPage hrEmail={hrEmail} eyebrow="Offer letter" heroTitle="Your offer letter" icon={<Lock className="h-7 w-7 text-orange-500" />} title="Link not valid">
        This offer link is not valid any more. Please contact <a className="font-semibold text-orange-600" href={`mailto:${hrEmail}`}>{hrEmail}</a>.
      </StatusPage>
    );
  }

  if (offer.status === 'accepted') {
    return (
      <StatusPage
        hrEmail={hrEmail}
        eyebrow={`Offer letter${offer.number ? ` · ${offer.number}` : ''}`}
        heroTitle={<>Welcome to the team, {first}!</>}
        icon={<BadgeCheck className="h-8 w-8 text-emerald-600" />}
        tone="success"
        title="Offer accepted"
      >
        Thank you, {first}. We have recorded your acceptance{offer.respondedAt ? ` on ${longDate(offer.respondedAt)}` : ''}. Our HR team will contact you before your joining
        date{offer.joiningDate ? ` (${longDate(offer.joiningDate)})` : ''} with the next steps.
        <OfferFacts offer={offer} />
        <LetterLink url={offer.fileUrl} />
      </StatusPage>
    );
  }

  if (offer.status === 'declined') {
    return (
      <StatusPage
        hrEmail={hrEmail}
        eyebrow={`Offer letter${offer.number ? ` · ${offer.number}` : ''}`}
        heroTitle="Thank you for your response"
        icon={<XCircle className="h-8 w-8 text-slate-500" />}
        title="Offer declined"
      >
        Thank you for letting us know, {first}. Your response has been sent to our HR team. We wish you all the best for the future.
      </StatusPage>
    );
  }

  if (offer.status !== 'sent') {
    return (
      <StatusPage hrEmail={hrEmail} eyebrow="Offer letter" heroTitle="Your offer letter" icon={<Lock className="h-7 w-7 text-orange-500" />} title="Offer not available">
        This offer is being updated by our HR team. Please wait for the new email or write to{' '}
        <a className="font-semibold text-orange-600" href={`mailto:${hrEmail}`}>{hrEmail}</a>.
      </StatusPage>
    );
  }

  /* -------- open offer: read + respond -------- */

  const stepNow = declining ? 2 : 1;

  return (
    <PortalShell
      hrEmail={hrEmail}
      badge="Secure offer portal"
      hero={{
        eyebrow: `People & Culture · Offer letter${offer.number ? ` · ${offer.number}` : ''}`,
        title: <>Congratulations, {first}!</>,
        text: (
          <>
            We are pleased to offer you the position of <b className="text-white">{offer.designation || 'the role discussed'}</b> at Upskillab. Please read your offer letter and let us know your
            decision.
          </>
        ),
        extra: (
          <div className="mt-5 flex flex-wrap gap-2 text-xs">
            {offer.designation && (
              <span className="rounded-full border border-white/25 bg-white/10 px-3 py-1.5">
                <BriefcaseBusiness className="mr-1 inline h-3.5 w-3.5" />
                {offer.designation}
              </span>
            )}
            {offer.joiningDate && (
              <span className="rounded-full border border-white/25 bg-white/10 px-3 py-1.5">
                <CalendarDays className="mr-1 inline h-3.5 w-3.5" />
                Joining on <strong>{longDate(offer.joiningDate)}</strong>
              </span>
            )}
          </div>
        ),
      }}
    >
      <div className="grid items-start gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
        {/* Summary + steps */}
        <aside className={cn(card, 'p-5 lg:sticky lg:top-4')}>
          <p className="text-[13px] font-bold text-slate-800">Your offer</p>
          <OfferFacts offer={offer} compact />
          <ol className="mt-4 border-t border-[#efe9e3] pt-3">
            {[
              { n: 1, title: 'Read your offer letter', desc: 'Open or download the PDF' },
              { n: 2, title: 'Give your decision', desc: 'Accept, or decline with a reason' },
            ].map((s) => {
              const active = stepNow === s.n;
              const done = stepNow > s.n;
              return (
                <li key={s.n} className={cn('flex items-start gap-3 py-2.5 text-[13px]', active ? 'font-bold text-orange-600' : done ? 'text-emerald-600' : 'text-slate-400')}>
                  <span
                    className={cn(
                      'flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full border bg-white text-xs font-bold',
                      active && 'border-orange-300 bg-orange-50 text-orange-600',
                      done && 'border-emerald-200 bg-emerald-50 text-emerald-600',
                      !active && !done && 'border-[#e6dfd8] text-slate-400',
                    )}
                  >
                    {done ? '✓' : s.n}
                  </span>
                  <span className="leading-tight">
                    <span className="block">{s.title}</span>
                    <span className="block text-[11px] font-normal text-slate-400">{s.desc}</span>
                  </span>
                </li>
              );
            })}
          </ol>
          <div className="mt-3 rounded-xl bg-orange-50 p-3.5 text-xs text-slate-600">
            <strong className="mb-1 block text-orange-800">Questions about the offer?</strong>
            Our HR team is happy to help before you decide.
            <a href={`mailto:${hrEmail}`} className="mt-2 flex items-center gap-1.5 font-semibold text-orange-700 hover:underline">
              <Mail className="h-3.5 w-3.5" /> {hrEmail}
            </a>
          </div>
        </aside>

        {/* Letter + decision */}
        <section className={cn(card, 'min-w-0 p-5 sm:p-7 md:p-8')}>
          <p className={kicker}>Step 01 · Read your offer</p>
          <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-[25px] font-bold leading-tight text-slate-900">Your offer letter</h2>
              <p className="mt-1 text-sm text-slate-500">Please read the full letter, including the terms, before you respond.</p>
            </div>
            {offer.fileUrl && (
              <a
                href={offer.fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#f3efeb] px-4 py-2.5 text-[13px] font-bold text-slate-600 hover:bg-[#ebe5df]"
              >
                <Download className="h-4 w-4" /> Download PDF
              </a>
            )}
          </div>

          {offer.fileUrl ? (
            <div className="mt-5 overflow-hidden rounded-2xl border border-[#efe9e3] bg-[#fdfbf9]">
              <object data={offer.fileUrl} type="application/pdf" className="h-[65vh] w-full">
                <div className="flex flex-col items-center gap-2 p-10 text-center text-sm text-slate-500">
                  <FileText className="h-8 w-8 text-orange-400" />
                  Your browser cannot show the PDF here.
                  <a href={offer.fileUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-orange-600 underline">
                    Open the offer letter
                  </a>
                </div>
              </object>
            </div>
          ) : (
            <div className="mt-5 rounded-xl border border-orange-100 bg-orange-50/60 p-4 text-[13px] text-slate-600">
              The offer letter file is not attached to this link. Please check the PDF in your email, or write to {hrEmail}.
            </div>
          )}

          <div className="mt-8 border-t border-[#efe9e3] pt-6">
            <p className={kicker}>Step 02 · Your decision</p>
            <h2 className="mt-1 text-[22px] font-bold leading-tight text-slate-900">{declining ? 'Decline the offer' : 'Do you accept this offer?'}</h2>
            <p className="mb-5 mt-1 text-sm text-slate-500">
              {declining
                ? 'We’re sorry to see you go. A short reason helps our HR team.'
                : 'Your response goes straight to our HR team. You can only respond once.'}
            </p>

            {!declining ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <Button
                  onClick={() => respond(true)}
                  disabled={!!busy}
                  className="h-14 rounded-[12px] bg-[#f86306] text-base font-bold text-white shadow-[0_6px_15px_rgba(248,99,6,0.3)] hover:bg-[#e05705]"
                >
                  {busy === 'yes' ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <ThumbsUp className="mr-2 h-5 w-5" />} Yes, I accept the offer
                </Button>

              </div>
            ) : (
              <div className="space-y-3">
                <label className="text-[13px] font-semibold text-slate-700">
                  Reason for declining <span className="text-rose-500">*</span>
                </label>
                <Textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value.slice(0, 1000))}
                  rows={4}
                  placeholder="For example: accepted another offer, location, compensation…"
                  className="rounded-[10px] border-[#e3ddd6] focus-visible:border-orange-400 focus-visible:ring-2 focus-visible:ring-orange-500/15 focus-visible:ring-offset-0"
                />
                <p className="text-right text-[11px] text-slate-400">{reason.length}/1000</p>
                <div className="flex flex-col-reverse justify-between gap-3 border-t border-[#efe9e3] pt-5 sm:flex-row">
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setDeclining(false);
                      setError('');
                    }}
                    disabled={!!busy}
                    className="h-11 rounded-[10px] bg-[#f3efeb] px-5 text-[13px] font-bold text-slate-600 hover:bg-[#ebe5df]"
                  >
                    <ArrowLeft className="mr-2 h-4 w-4" /> Back
                  </Button>
                  <Button onClick={() => respond(false)} disabled={!!busy} className="h-11 rounded-[10px] bg-slate-900 px-6 text-[13px] font-bold text-white hover:bg-slate-800">
                    {busy === 'no' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Submit – decline the offer
                  </Button>
                </div>
              </div>
            )}
            {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
          </div>
        </section>
      </div>
    </PortalShell>
  );
}

/** Centered result card on the hero overlap (accepted / declined / invalid). */
function StatusPage({
  hrEmail,
  eyebrow,
  heroTitle,
  icon,
  title,
  tone,
  children,
}: {
  hrEmail: string;
  eyebrow: string;
  heroTitle: React.ReactNode;
  icon: React.ReactNode;
  title: string;
  tone?: 'success';
  children: React.ReactNode;
}) {
  return (
    <PortalShell hrEmail={hrEmail} badge="Secure offer portal" hero={{ eyebrow: `People & Culture · ${eyebrow}`, title: heroTitle }}>
      <div className={cn(card, 'mx-auto max-w-2xl px-6 py-12 text-center md:px-12')}>
        <div className={cn('mx-auto flex h-16 w-16 items-center justify-center rounded-full', tone === 'success' ? 'bg-emerald-50' : 'bg-orange-50')}>{icon}</div>
        <p className={cn(kicker, 'mt-5', tone === 'success' && 'text-emerald-600')}>{tone === 'success' ? 'Response recorded' : 'Offer letter'}</p>
        <h1 className="mt-1 text-[25px] font-bold text-slate-900">{title}</h1>
        <div className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-500">{children}</div>
      </div>
    </PortalShell>
  );
}

function OfferFacts({ offer, compact }: { offer: Offer; compact?: boolean }) {
  const facts: [React.ReactNode, string, string | undefined][] = [
    [<BriefcaseBusiness key="d" className="h-4 w-4" />, 'Position', offer.designation],
    [<CalendarDays key="j" className="h-4 w-4" />, 'Joining date', offer.joiningDate ? longDate(offer.joiningDate) : undefined],
    [<Hash key="n" className="h-4 w-4" />, 'Offer no.', offer.number],
  ];
  const shown = facts.filter(([, , v]) => !!v);
  if (!shown.length) return null;
  return (
    <dl className={cn(compact ? 'mt-3 space-y-3' : 'mx-auto mt-6 grid max-w-md gap-3 rounded-xl border border-[#efe9e3] bg-[#fdfbf9] p-4 text-left sm:grid-cols-2')}>
      {shown.map(([icon, label, value]) => (
        <div key={label} className="flex min-w-0 items-start gap-2.5">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-orange-100/70 text-orange-600">{icon}</span>
          <span className="min-w-0">
            <dt className="text-[11px] text-slate-400">{label}</dt>
            <dd className="truncate text-[13px] font-semibold text-slate-800" title={value}>{value}</dd>
          </span>
        </div>
      ))}
    </dl>
  );
}

function LetterLink({ url }: { url?: string }) {
  if (!url) return null;
  return (
    <p className="mt-5">
      <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#f3efeb] px-4 py-2.5 text-[13px] font-bold text-slate-600 hover:bg-[#ebe5df]">
        <Download className="h-4 w-4" /> Download your offer letter
      </a>
    </p>
  );
}

export default OfferLetterResponsePage;
