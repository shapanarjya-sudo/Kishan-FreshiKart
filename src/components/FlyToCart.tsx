import { motion, useAnimationControls } from 'framer-motion';
import { ShoppingBag } from 'lucide-react';
import { useEffect, useState } from 'react';

export const FLY_EVENT = 'freshikart:fly';

export function fireFly(from: DOMRect): void {
  window.dispatchEvent(
    new CustomEvent(FLY_EVENT, { detail: { x: from.left + from.width / 2, y: from.top + from.height / 2 } }),
  );
}

interface Flight {
  id: number;
  x: number;
  y: number;
}

const CHIP_W = 104;
const CHIP_H = 40;

function Chip({ flight, onDone }: { flight: Flight; onDone: (id: number) => void }) {
  const controls = useAnimationControls();
  const [bag, setBag] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const target = document.querySelector<HTMLElement>('[data-cart-target="true"]');
      const rect = target?.getBoundingClientRect();
      const tx = rect ? rect.left + rect.width / 2 : window.innerWidth * 0.375;
      const ty = rect ? rect.top + rect.height / 2 : window.innerHeight - 36;
      const dx = tx - flight.x;
      const dy = ty - flight.y;

      await controls.start({ scale: [0, 1.28, 0.92, 1], opacity: 1, transition: { duration: 0.5, times: [0, 0.5, 0.75, 1] } });
      if (cancelled) return;

      setBag(true);
      await controls.start({
        width: 46,
        height: 46,
        borderRadius: 23,
        x: -23,
        y: -23,
        transition: { duration: 0.28, ease: 'easeInOut' },
      });
      if (cancelled) return;

      await controls.start({
        x: dx - 23,
        y: dy - 23,
        scale: 0.45,
        transition: { duration: 0.65, ease: [0.45, 0, 0.7, 0.2] },
      });
      if (!cancelled) onDone(flight.id);
    })();
    return () => {
      cancelled = true;
    };
  }, [controls, flight, onDone]);

  return (
    <motion.div
      initial={{ scale: 0, opacity: 0, x: -CHIP_W / 2, y: -CHIP_H / 2, width: CHIP_W, height: CHIP_H, borderRadius: 20 }}
      animate={controls}
      className="fixed flex items-center justify-center overflow-hidden bg-sunrise text-white shadow-card"
      style={{ left: flight.x, top: flight.y }}
    >
      {bag ? <ShoppingBag size={22} /> : <span className="whitespace-nowrap text-sm font-extrabold">+ Added</span>}
    </motion.div>
  );
}

export function FlyToCart() {
  const [flights, setFlights] = useState<Flight[]>([]);

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let seq = 0;
    const onFly = (event: Event) => {
      if (reduce) return;
      const { x, y } = (event as CustomEvent<{ x: number; y: number }>).detail;
      seq += 1;
      setFlights((f) => [...f, { id: seq, x, y }]);
    };
    window.addEventListener(FLY_EVENT, onFly);
    return () => window.removeEventListener(FLY_EVENT, onFly);
  }, []);

  const done = (id: number) => setFlights((f) => f.filter((x) => x.id !== id));

  return (
    <div className="pointer-events-none fixed inset-0 z-[80]" aria-hidden="true">
      {flights.map((f) => (
        <Chip key={f.id} flight={f} onDone={done} />
      ))}
    </div>
  );
}
