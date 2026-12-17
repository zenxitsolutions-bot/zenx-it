import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { Leaf, Sparkles, Sun } from 'lucide-react';
import { chooseMotivation } from '@/lib/motivations';

const WELLNESS_PHOTOS = [
  '/images/auth/gym.webp',
  '/images/auth/doctor.webp',
  '/images/auth/family.webp',
  '/images/auth/food-breakfast.webp',
  '/images/auth/food-bowl.webp',
  '/images/auth/food-fruit.webp',
];

// `company` is the tenant whose slug-scoped login page this is (null/undefined on the bare /login,
// which stays ZenX Dietitian-branded). Only the two wordmarks change — the panel's copy is the product's
// own product voice, not something a customer's branding should be pasted over.
export function AuthLayout({ eyebrow, title, subtitle, company, children }) {

  const brand = company?.name ?? 'ZenX Dietitian';
  const [photo] = useState(() => {
    let previous;
    try { previous = sessionStorage.getItem('zenx-last-wellness-photo'); } catch { /* Storage is optional. */ }
    const choices = WELLNESS_PHOTOS.filter((src) => src !== previous);
    return choices[Math.floor(Math.random() * choices.length)];
  });
  const [motivation] = useState(() => {
    let previous;
    try { previous = sessionStorage.getItem('zenx-last-motivation'); } catch { /* Storage is optional. */ }
    return chooseMotivation(previous);
  });
  useEffect(() => {
    try { sessionStorage.setItem('zenx-last-motivation', motivation); } catch { /* Storage is optional. */ }
    try { sessionStorage.setItem('zenx-last-wellness-photo', photo); } catch { /* Storage is optional. */ }
  }, [motivation, photo]);
  return (
    <div className="auth-experience grid min-h-screen min-[1050px]:grid-cols-2">
      <div className="relative flex flex-col justify-center overflow-hidden bg-mist px-6 py-12 sm:px-12">
        <div
          className="pointer-events-none absolute -top-40 -right-40 h-96 w-96 rounded-full bg-coral/10 blur-[120px]"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-40 -left-40 h-96 w-96 rounded-full bg-coral/5 blur-[120px]"
          aria-hidden="true"
        />

        <div className="relative mx-auto w-full max-w-sm">
          <Link to="/" className="mb-10 inline-flex items-center gap-2 font-display text-xl tracking-wide text-forest">
            {company?.logoUrl ? (
              <img src={company.logoUrl} alt="" className="size-10 shrink-0 rounded-md object-contain" />
            ) : (
              <span aria-hidden="true" className="text-coral">
                ✦
              </span>
            )}
            {company?.name ?? (
              <>
                ZENX<span className="text-coral">.</span>
              </>
            )}
          </Link>

          <div className="rounded-card border border-line bg-white/80 p-8 shadow-panel backdrop-blur">
            <p className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">{(eyebrow)}</p>
            <h1 className="mt-2 mb-2 font-display text-2xl text-forest">{(title)}</h1>
            {subtitle && <p className="mb-6 text-sm text-muted-foreground">{(subtitle)}</p>}

            {children}
          </div>
        </div>
      </div>

      <div className="relative hidden min-[1050px]:flex flex-col justify-between overflow-hidden bg-forest-2 px-12 py-12 text-white">
        <picture className="pointer-events-none absolute inset-0" aria-hidden="true">
          <source media="(min-width: 1050px)" srcSet={photo} />
          <img src={photo} alt="" className="h-full w-full object-cover object-[center_30%]" decoding="async" />
        </picture>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-forest-2/95 via-forest-2/65 to-forest-2/40" aria-hidden="true" />
        <div
          className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full bg-coral/15"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-32 -left-16 size-96 rounded-full bg-brand-2/20"
          aria-hidden="true"
        />

        <span className="relative font-display text-xl tracking-wide">
          ✦ {brand === 'ZenX Dietitian' ? (
            <>
              ZENX<span className="text-brand-2">.</span>
            </>
          ) : (
            brand
          )}
        </span>

        <div className="relative">
          <Sparkles className="mb-4 size-8 text-brand-2" aria-hidden="true" />
          <p className="font-display text-3xl leading-snug text-white">
            {motivation}
          </p>
        </div>

        <div className="relative flex items-center gap-6 text-sm text-white/80">
          <span className="flex items-center gap-1.5">
            <Leaf className="size-4 text-brand-2" aria-hidden="true" /> Care built around you
          </span>
          <span className="flex items-center gap-1.5">
            <Sun className="size-4 text-yellow" aria-hidden="true" /> Small steps. Lasting habits.
          </span>
        </div>
      </div>
    </div>
  );
}

