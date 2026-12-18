import { motion } from 'framer-motion';
import { Check, X } from 'lucide-react';
import { STATUS_FLOW, STATUS_LABEL } from '@/lib/constants';
import type { Order, OrderStatus } from '@/lib/types';

interface StepView {
  key: OrderStatus;
  state: 'done' | 'current' | 'todo' | 'cancelled';
}

function buildSteps(order: Order): StepView[] {
  if (order.status === 'cancelled') {
    const reached = new Set(order.status_history.map((h) => h.status));
    const flow = STATUS_FLOW.slice(0, -1).filter((s) => reached.has(s));
    return [...flow.map((key) => ({ key, state: 'done' as const })), { key: 'cancelled' as const, state: 'cancelled' as const }];
  }
  const currentIndex = STATUS_FLOW.indexOf(order.status);
  return STATUS_FLOW.map((key, i) => ({
    key,
    state: order.status === 'delivered' || i < currentIndex ? 'done' : i === currentIndex ? 'current' : 'todo',
  }));
}

/** Horizontal circular stepper: Placed, Confirmed, Packing, Out for Delivery, then Delivered or Cancelled. */
export function Stepper({ order }: { order: Order }) {
  const steps = buildSteps(order);
  return (
    <ol className="flex w-full items-start" aria-label="Order progress">
      {steps.map((step, i) => {
        const last = i === steps.length - 1;
        const next = steps[i + 1];
        const lineDone = step.state === 'done' && next && next.state !== 'todo';
        return (
          <li key={step.key} className="relative flex flex-1 flex-col items-center" aria-current={step.state === 'current' ? 'step' : undefined}>
            {!last && (
              <span
                aria-hidden="true"
                className={`absolute left-1/2 top-[15px] h-1 w-full rounded-full ${lineDone ? 'bg-leaf' : 'bg-brand/15'}`}
              />
            )}
            <span className="relative z-10 flex h-8 w-8 items-center justify-center">
              {step.state === 'current' && (
                <motion.span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full border-[3px] border-sunrise"
                  initial={{ scale: 0.7 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 300, damping: 12 }}
                />
              )}
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full ${
                  step.state === 'done'
                    ? 'bg-leaf text-white'
                    : step.state === 'cancelled'
                      ? 'bg-ink text-white'
                      : step.state === 'current'
                        ? 'bg-white'
                        : 'border-2 border-brand/25 bg-white'
                }`}
              >
                {step.state === 'done' && <Check size={14} strokeWidth={3.5} />}
                {step.state === 'cancelled' && <X size={14} strokeWidth={3.5} />}
                {step.state === 'current' && <span className="h-2.5 w-2.5 rounded-full bg-sunrise" />}
              </span>
            </span>
            <span
              className={`mt-1.5 px-0.5 text-center text-[11px] leading-tight ${
                step.state === 'todo' ? 'font-semibold text-brand/55' : 'font-extrabold text-brand'
              }`}
            >
              {STATUS_LABEL[step.key]}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
