import { Lock, Mail, ShieldCheck } from 'lucide-react';
import logo from '@/assets/logo.png';

export const PORTAL_HR_EMAIL = 'hr@upskillab.com';

export type PortalHero = { eyebrow?: string; title: React.ReactNode; text?: React.ReactNode; extra?: React.ReactNode };

export const DEFAULT_HERO: PortalHero = {
  eyebrow: 'People & Culture · New joiner experience',
  title: 'Welcome aboard!',
  text: 'We’re excited to have you with us. Let’s get a few details so we can make your first day smooth, simple and special.',
};

/** Public HR pages (onboarding, offer letter). Prototype layout in Upskillab colours: deep-orange hero band, content card overlapping it. */
export const PortalShell = ({
  children,
  hrEmail,
  hero = DEFAULT_HERO,
  badge = 'Secure onboarding portal',
}: {
  children: React.ReactNode;
  hrEmail?: string;
  hero?: PortalHero;
  badge?: string;
}) => (
  <div className="min-h-screen bg-[#f7f5f2] text-slate-800">
    <header className="bg-[linear-gradient(115deg,#431407_0%,#9a3412_48%,#f86306_100%)] px-5 pb-20 pt-6 text-white sm:px-[5vw]">
      <div className="mx-auto flex max-w-[1180px] items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="rounded-xl bg-white px-2.5 py-1.5 shadow-sm">
            <img src={logo} alt="Upskillab" className="h-7 w-auto" />
          </span>
          <span className="hidden text-lg font-extrabold tracking-wide sm:block">
            UPSKILLAB<span className="text-amber-300">.</span>
          </span>
        </div>
        <div className="flex items-center gap-2">
          <a
            href={`mailto:${hrEmail || PORTAL_HR_EMAIL}`}
            className="hidden items-center gap-1.5 rounded-full border border-white/25 px-3 py-1.5 text-xs text-orange-50 hover:bg-white/10 md:flex"
          >
            <Mail className="h-3.5 w-3.5" /> {hrEmail || PORTAL_HR_EMAIL}
          </a>
          <span className="hidden items-center gap-1.5 rounded-full border border-white/25 px-3 py-1.5 text-xs text-orange-50 sm:flex">
            <Lock className="h-3.5 w-3.5" /> {badge}
          </span>
        </div>
      </div>
      <div className="mx-auto mt-9 max-w-[1180px]">
        {hero.eyebrow && <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-200">{hero.eyebrow}</p>}
        <h1 className="mt-2 text-[clamp(28px,4vw,44px)] font-bold leading-[1.1]">{hero.title}</h1>
        {hero.text && <p className="mt-3 max-w-[760px] text-[15px] leading-relaxed text-orange-50/90">{hero.text}</p>}
        {hero.extra}
      </div>
    </header>
    <main className="relative mx-auto -mt-12 max-w-[1180px] px-4 pb-14 sm:px-5">{children}</main>
    <footer className="pb-8 text-center text-xs text-slate-400">
      <ShieldCheck className="mr-1 inline h-3.5 w-3.5" />
      Your information is encrypted in transit and visible only to the HR / administration team.
    </footer>
  </div>
);

