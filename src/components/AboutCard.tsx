import { MapPin, Store, UserRound } from 'lucide-react';
import { STORE, osmPinUrl } from '@/lib/constants';

export function AboutCard() {
  return (
    <section className="rounded-3xl bg-brand p-5 text-white" aria-labelledby="about-heading">
      <div className="flex items-center gap-3">
        <img src="/logo.png" alt="" className="h-14 w-14 rounded-2xl" />
        <div>
          <h2 id="about-heading" className="text-2xl font-extrabold">
            About {STORE.name}
          </h2>
          <p className="flex items-center gap-1.5 text-sm font-semibold text-white/90">
            <Store size={14} /> {STORE.name}
          </p>
        </div>
      </div>
      <dl className="mt-4 space-y-2 text-base">
        <div className="flex items-start gap-2">
          <UserRound size={18} className="mt-1 shrink-0" />
          <div>
            <dt className="text-xs font-semibold text-white/80">Owner</dt>
            <dd className="font-bold">{STORE.owner}</dd>
          </div>
        </div>
        <div className="flex items-start gap-2">
          <MapPin size={18} className="mt-1 shrink-0" />
          <div>
            <dt className="text-xs font-semibold text-white/80">Store address</dt>
            <dd className="font-bold">{STORE.address}</dd>
          </div>
        </div>
      </dl>
      <p className="mt-4 text-base leading-relaxed text-white">{STORE.description}</p>
      <a
        href={osmPinUrl(STORE.lat, STORE.lng)}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-base font-extrabold text-brand active:scale-[0.97]"
      >
        <MapPin size={20} />
        View store location on OpenStreetMap
      </a>
    </section>
  );
}
