import { AnimatePresence, motion } from 'framer-motion';

export type OverlayPhase = 'slow' | 'fast' | 'success';

function Car() {
  return (
    <svg width="132" height="70" viewBox="0 0 132 70" aria-hidden="true">
      <rect x="4" y="8" width="78" height="42" rx="8" fill="#0F6A3C" />
      <rect x="82" y="20" width="42" height="30" rx="8" fill="#0F6A3C" />
      <path d="M90 25h20a8 8 0 0 1 7 4l4 8H90z" fill="#FFFFFF" />
      <rect x="14" y="18" width="58" height="8" rx="4" fill="#4CAF50" />
      <path d="M22 38c4 0 7-3 7-7 0 4 3 7 7 7-4 0-7 3-7 7 0-4-3-7-7-7z" fill="#FFFFFF" />
      <rect x="4" y="46" width="120" height="6" rx="3" fill="#0F6A3C" />
      <circle cx="30" cy="54" r="11" fill="#111111" />
      <circle cx="30" cy="54" r="4.5" fill="#FFFFFF" />
      <circle cx="102" cy="54" r="11" fill="#111111" />
      <circle cx="102" cy="54" r="4.5" fill="#FFFFFF" />
      <rect x="120" y="44" width="6" height="5" rx="2" fill="#FF8A00" />
    </svg>
  );
}

const LINES = [
  { top: 6, w: 70, delay: 0 },
  { top: 22, w: 110, delay: 0.04 },
  { top: 38, w: 80, delay: 0.08 },
  { top: 52, w: 120, delay: 0.02 },
];

/** White overlay: the car drives slowly while the order is placed, then accelerates away with orange speed lines. */
export function OrderConfirmOverlay({ phase }: { phase: OverlayPhase }) {
  const moving = phase !== 'success';
  return (
    <motion.div
      className="fixed inset-0 z-[95] flex flex-col items-center justify-center bg-white"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      role="alert"
      aria-live="assertive"
    >
      <AnimatePresence mode="wait">
        {moving ? (
          <motion.div key="drive" className="w-full" exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
            <p className="mb-8 text-center text-xl font-extrabold text-brand">
              {phase === 'slow' ? 'Confirming your order…' : 'On its way!'}
            </p>
            <div className="relative h-28 w-full overflow-hidden">
              <motion.div
                className="absolute bottom-3 z-10"
                initial={{ left: '-40%' }}
                animate={{ left: phase === 'slow' ? '34%' : '125%' }}
                transition={
                  phase === 'slow'
                    ? { duration: 2.6, ease: 'linear' }
                    : { duration: 0.8, ease: [0.7, 0, 1, 0.6] }
                }
              >
                <motion.div
                  animate={{ y: phase === 'slow' ? [0, -2, 0] : 0 }}
                  transition={{ duration: 0.5, repeat: phase === 'slow' ? Infinity : 0 }}
                  className="relative"
                >
                  {phase === 'fast' &&
                    LINES.map((l) => (
                      <motion.span
                        key={l.top}
                        className="absolute right-full h-1 rounded-full bg-sunrise"
                        style={{ top: l.top + 6, width: l.w }}
                        initial={{ scaleX: 0, opacity: 0, originX: 1 }}
                        animate={{ scaleX: 1, opacity: [0, 1, 1] }}
                        transition={{ duration: 0.25, delay: l.delay }}
                      />
                    ))}
                  <Car />
                </motion.div>
              </motion.div>
            </div>
            <div className="relative -mt-2 h-4 w-full bg-brand">
              <div className={`road-dashes absolute inset-0 ${phase === 'fast' ? 'fast' : ''}`} />
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="success"
            className="flex flex-col items-center"
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 260, damping: 16 }}
          >
            <svg width="132" height="132" viewBox="0 0 132 132" aria-hidden="true">
              <motion.circle
                cx="66"
                cy="66"
                r="58"
                fill="#4CAF50"
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 220, damping: 14 }}
                style={{ transformOrigin: '66px 66px' }}
              />
              <motion.path
                d="M38 68l19 19 37-40"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="11"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.45, delay: 0.25, ease: 'easeOut' }}
              />
            </svg>
            <motion.h2
              className="mt-6 text-3xl font-extrabold text-leaf"
              initial={{ y: 12, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.5 }}
            >
              Order Placed!
            </motion.h2>
            <motion.p className="mt-1 text-base font-semibold text-brand" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7 }}>
              Pay cash when it arrives
            </motion.p>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
