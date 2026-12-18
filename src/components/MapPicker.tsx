import 'leaflet/dist/leaflet.css';
import L, { type Map as LeafletMap } from 'leaflet';
import { Check, LocateFixed, Plus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { STORE } from '@/lib/constants';

export interface PickedLocation {
  address: string;
  lat: number;
  lng: number;
}

interface Props {
  initial?: { lat: number; lng: number } | null;
  onClose: () => void;
  onDone: (location: PickedLocation) => void;
}

/** Full-screen OpenStreetMap picker. The "+" stays fixed in the middle; the person moves the map under it. */
export default function MapPicker({ initial, onClose, onDone }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');

  const startLat = initial?.lat ?? STORE.lat;
  const startLng = initial?.lng ?? STORE.lng;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const map = L.map(el, {
      center: [startLat, startLng],
      zoom: 17,
      zoomControl: false,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    mapRef.current = map;

    return () => {
      mapRef.current = null;
      map.remove();
    };
  }, [startLat, startLng]);

  function locate() {
    if (!navigator.geolocation) {
      setError('Location is not available on this device.');
      return;
    }
    setLocating(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        mapRef.current?.setView([pos.coords.latitude, pos.coords.longitude], 18);
        setLocating(false);
      },
      () => {
        setError('Could not get your location. Move the map to your door instead.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function done() {
    const map = mapRef.current;
    if (!map) return;
    const { lat, lng } = map.getCenter();
    setBusy(true);
    setError('');
    let address = '';
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`;
      const res = await fetch(url, { headers: { Accept: 'application/json', 'Accept-Language': 'en' } });
      if (res.ok) {
        const data = (await res.json()) as { display_name?: string };
        address = data.display_name ?? '';
      }
    } catch {
      /* fall back to coordinates below */
    }
    if (!address) address = `Pin location ${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    setBusy(false);
    onDone({ address, lat, lng });
  }

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-white" role="dialog" aria-modal="true" aria-label="Pick your location">
      <div className="flex items-center justify-between border-b-2 border-brand/10 px-4 pb-3 pt-[calc(env(safe-area-inset-top)+12px)]">
        <h2 className="text-lg font-extrabold text-brand">Move the + to your door</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close map"
          className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-brand/15 text-brand"
        >
          <X size={20} />
        </button>
      </div>
      <div className="relative flex-1">
        <div ref={containerRef} className="h-full w-full" />
        <div className="pointer-events-none absolute inset-0 z-[500] flex items-center justify-center">
          <Plus size={44} strokeWidth={3} className="text-brand drop-shadow-[0_0_3px_#fff]" aria-hidden="true" />
        </div>
        <button
          type="button"
          onClick={locate}
          disabled={locating}
          aria-label="Use my current location"
          className="absolute bottom-4 right-4 z-[500] flex h-12 w-12 items-center justify-center rounded-full bg-white text-brand shadow-card"
        >
          <LocateFixed size={22} className={locating ? 'animate-pulse' : ''} />
        </button>
      </div>
      <div className="border-t-2 border-brand/10 bg-white px-4 pb-[calc(env(safe-area-inset-bottom)+14px)] pt-3">
        {error && <p className="mb-2 text-sm font-semibold text-ink">{error}</p>}
        <button type="button" onClick={() => void done()} disabled={busy} className="btn-primary w-full text-lg">
          <Check size={20} />
          {busy ? 'Finding address…' : 'Done'}
        </button>
      </div>
    </div>
  );
}
