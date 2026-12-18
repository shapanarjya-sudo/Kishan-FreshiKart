import { Suspense, lazy } from 'react';
import type { PickedLocation } from './MapPicker';

export type { PickedLocation };

const LazyMapPicker = lazy(() => import('./MapPicker'));

interface Props {
  initial?: { lat: number; lng: number } | null;
  onClose: () => void;
  onDone: (location: PickedLocation) => void;
}

export function MapPickerLoader(props: Props) {
  return (
    <Suspense
      fallback={
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-white text-lg font-bold text-brand">
          Loading map…
        </div>
      }
    >
      <LazyMapPicker {...props} />
    </Suspense>
  );
}
