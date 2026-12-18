import type { Order, OrderStatus, Profile, Role } from '../types';
import { MIN_REASON_WORDS, STATUS_LABEL } from '../constants';
import { countWords, statusSentence } from '../format';
import { db } from './supabaseAdmin';
import { HttpError, sanitizeText } from './http';
import { sendStatusEmail } from './email';

/** Which statuses each role may move an order to, from each current status. */
const TRANSITIONS: Record<Role, Partial<Record<OrderStatus, OrderStatus[]>>> = {
  admin: {
    placed: ['confirmed', 'cancelled'],
    confirmed: ['packing', 'cancelled'],
    packing: ['out_for_delivery', 'cancelled'],
  },
  employee: {
    out_for_delivery: ['delivered', 'cancelled'],
  },
  customer: {
    placed: ['cancelled'],
    confirmed: ['cancelled'],
    packing: ['cancelled'],
  },
};

export interface MoveInput {
  orderId: string;
  to: OrderStatus;
  actor: Profile;
  reason?: string | null;
  proofUrl?: string | null;
}

/** Creates the in-app bell notification and (if the customer has an email) the status email. */
export async function notifyCustomer(order: Order, status: OrderStatus, extra?: string): Promise<void> {
  const names = order.items.map((i) => i.name);
  const label = STATUS_LABEL[status];
  const sentence = statusSentence(names, label);

  await db()
    .from('notifications')
    .insert({
      user_id: order.user_id,
      order_id: order.id,
      title: label,
      body: extra ? `${sentence} ${extra}` : sentence,
    });

  const profile = await db().from('profiles').select('email').eq('id', order.user_id).maybeSingle();
  const email = (profile.data as { email: string | null } | null)?.email ?? order.email;
  if (email) await sendStatusEmail(email, names, label, extra);
}

export async function moveOrder(input: MoveInput): Promise<Order> {
  const { orderId, to, actor } = input;

  const found = await db().from('orders').select('*').eq('id', orderId).maybeSingle();
  const order = found.data as Order | null;
  if (!order) throw new HttpError(404, 'Order not found.');

  if (actor.role === 'customer' && order.user_id !== actor.id) {
    throw new HttpError(403, 'You do not have access to this order.');
  }

  if (order.status === 'delivered' || order.status === 'cancelled') {
    throw new HttpError(409, `This order is already ${STATUS_LABEL[order.status].toLowerCase()}.`);
  }

  const allowed = TRANSITIONS[actor.role][order.status] ?? [];
  if (!allowed.includes(to)) {
    throw new HttpError(409, `You cannot move this order from ${STATUS_LABEL[order.status]} to ${STATUS_LABEL[to]}.`);
  }

  const now = new Date().toISOString();
  const reason = sanitizeText(input.reason ?? '', true);
  const patch: Record<string, unknown> = {
    status: to,
    status_history: [...order.status_history, { status: to, at: now, by: actor.name, role: actor.role }],
  };

  if (to === 'cancelled') {
    if (countWords(reason) < MIN_REASON_WORDS) {
      throw new HttpError(400, `Please write a reason of at least ${MIN_REASON_WORDS} words.`);
    }
    Object.assign(patch, {
      cancel_reason: reason,
      cancelled_by: actor.id,
      cancelled_by_name: actor.name,
      cancelled_by_role: actor.role,
      cancelled_at: now,
      proof_url: input.proofUrl ?? null,
    });
    if (actor.role === 'employee') patch.handled_by = actor.id;
  }

  if (to === 'delivered') {
    Object.assign(patch, {
      delivered_by: actor.id,
      delivered_by_name: actor.name,
      delivered_at: now,
      handled_by: actor.id,
    });
  }

  const updated = await db()
    .from('orders')
    .update(patch)
    .eq('id', orderId)
    .eq('status', order.status)
    .select('*')
    .maybeSingle();

  const next = updated.data as Order | null;
  if (!next) throw new HttpError(409, 'This order was just updated by someone else. Refresh and try again.');

  await notifyCustomer(next, to, to === 'cancelled' ? `Reason: ${reason}` : undefined);
  return next;
}
