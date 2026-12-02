import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import { BadgeCheck, Download, FileText, Loader2, Lock, Mail, ThumbsDown, ThumbsUp, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import ApiConfig from '@/config/apiConfig';
import logo from '@/assets/letterhead/logo.png';
import { longDate } from '@/lib/letterTemplates';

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

/** Public page from the offer email: read the letter, then accept or decline (with a reason). */
export function OfferLetterResponsePage() {
  const { token = '' } = useParams();
  const [offer, setOffer] = useState<Offer | null>(null);
  const [loading, setLoading] = useState(true);
  const [invalid, setInvalid] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<'yes' | 'no' | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    document.title = 'Offer Letter | Upskillab';
    axios
      .get(`${ApiConfig.url}/offer-letter/${token}`)
      .then((r) => setOffer(r.data))
      .catch(() => setInvalid(true))
      .finally(() => setLoading(false));
  }, [token]);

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

  const hrEmail = offer?.hrEmail || 'hr@upskillab.com';
  const first = (offer?.name || '').split(' ')[0];

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_#fff7ed_0%,_#f8fafc_45%,_#ffffff_100%)]">
      <header className="border-b border-slate-200/80 bg-white/90">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <img src={logo} alt="Upskillab" className="h-8 w-auto" />
          <a href={`mailto:${hrEmail}`} className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-orange-600"><Mail className="h-3.5 w-3.5" /> {hrEmail}</a>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8">
        {loading ? (
          <div className="flex justify-center py-20"><Loader2 className="h-7 w-7 animate-spin text-orange-500" /></div>
        ) : invalid || !offer ? (
          <Card icon={<Lock className="h-6 w-6 text-orange-500" />} title="Link not valid">
            This offer link is not valid any more. Please contact <a className="font-medium text-orange-600" href={`mailto:${hrEmail}`}>{hrEmail}</a>.
          </Card>
        ) : offer.status === 'accepted' ? (
          <Card icon={<BadgeCheck className="h-7 w-7 text-emerald-600" />} title="Offer accepted – welcome aboard!">
            Thank you, {first}. We have recorded your acceptance{offer.respondedAt ? ` on ${longDate(offer.respondedAt)}` : ''}. Our HR team will contact you before your joining date
            {offer.joiningDate ? ` (${longDate(offer.joiningDate)})` : ''}.
            <LetterLink url={offer.fileUrl} />
          </Card>
        ) : offer.status === 'declined' ? (
          <Card icon={<XCircle className="h-7 w-7 text-slate-500" />} title="Offer declined">
            Thank you for letting us know, {first}. Your response has been sent to our HR team. We wish you all the best.
          </Card>
        ) : offer.status !== 'sent' ? (
          <Card icon={<Lock className="h-6 w-6 text-orange-500" />} title="Offer not available">
            This offer is being updated by our HR team. Please wait for the new email or write to {hrEmail}.
          </Card>
        ) : (
          <div className="space-y-5">
            <div className="rounded-3xl bg-gradient-to-br from-orange-500 to-amber-500 p-7 text-white shadow-lg shadow-orange-200">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-orange-100">Offer letter{offer.number ? ` · ${offer.number}` : ''}</p>
              <h1 className="mt-2 text-2xl font-bold sm:text-3xl">Congratulations, {first}!</h1>
              <p className="mt-2 text-sm text-orange-50 sm:text-base">
                We are pleased to offer you the position of <b>{offer.designation || 'the role discussed'}</b> at Upskillab
                {offer.joiningDate ? <>, joining on <b>{longDate(offer.joiningDate)}</b></> : null}. Please read your offer letter and let us know your decision.
              </p>
            </div>

            {offer.fileUrl && (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
                  <p className="flex items-center gap-2 text-sm font-semibold text-slate-800"><FileText className="h-4 w-4 text-orange-500" /> Your offer letter</p>
                  <a href={offer.fileUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-orange-600 hover:underline"><Download className="h-3.5 w-3.5" /> Download PDF</a>
                </div>
                <object data={offer.fileUrl} type="application/pdf" className="h-[70vh] w-full">
                  <p className="p-6 text-center text-sm text-slate-500">
                    Your browser cannot show the PDF here. <a href={offer.fileUrl} target="_blank" rel="noopener noreferrer" className="text-orange-600 underline">Open the offer letter</a>.
                  </p>
                </object>
              </div>
            )}

            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-sm font-semibold text-slate-800">Do you accept this offer?</p>
              {!declining ? (
                <div className="flex flex-col gap-3 sm:flex-row">
                  <Button onClick={() => respond(true)} disabled={!!busy} className="h-12 flex-1 rounded-xl bg-emerald-600 text-base font-semibold text-white hover:bg-emerald-700">
                    {busy === 'yes' ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <ThumbsUp className="mr-2 h-5 w-5" />} Yes, I accept
                  </Button>
                  <Button variant="outline" onClick={() => setDeclining(true)} disabled={!!busy} className="h-12 flex-1 rounded-xl border-2 text-base font-semibold">
                    <ThumbsDown className="mr-2 h-5 w-5" /> No, I decline
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  <label className="text-sm text-slate-700">Please tell us why you are declining <span className="text-red-500">*</span></label>
                  <Textarea value={reason} onChange={(e) => setReason(e.target.value.slice(0, 1000))} rows={4} placeholder="Your reason" className="rounded-xl" />
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Button onClick={() => respond(false)} disabled={!!busy} className="h-11 rounded-xl bg-slate-900 text-white hover:bg-slate-800">
                      {busy === 'no' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Submit – decline the offer
                    </Button>
                    <Button variant="ghost" onClick={() => { setDeclining(false); setError(''); }} disabled={!!busy}>Back</Button>
                  </div>
                </div>
              )}
              {error && <p className="text-sm text-red-600">{error}</p>}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function Card({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-orange-50">{icon}</div>
      <h1 className="mt-4 text-2xl font-bold text-slate-800">{title}</h1>
      <div className="mt-2 text-sm leading-relaxed text-slate-500">{children}</div>
    </div>
  );
}

function LetterLink({ url }: { url?: string }) {
  if (!url) return null;
  return (
    <p className="mt-4">
      <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-orange-600 hover:underline"><Download className="h-4 w-4" /> Download your offer letter</a>
    </p>
  );
}

export default OfferLetterResponsePage;
