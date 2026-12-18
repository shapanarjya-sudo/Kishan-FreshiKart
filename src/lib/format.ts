export function rupees(n: number): string {
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

export function formatWeight(grams: number): string {
  if (grams >= 1000) {
    const kg = Math.round(grams) / 1000;
    return `${Number(kg.toFixed(3))} kg`;
  }
  return `${Math.round(grams)} g`;
}

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  }).format(new Date(iso));
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(iso));
}

export function shortOrderId(id: string): string {
  return `FK-${id.replace(/-/g, '').slice(0, 6).toUpperCase()}`;
}

export function normalizePhone(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  const ten = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  if (!/^[6-9]\d{9}$/.test(ten)) return null;
  return `+91${ten}`;
}

export function displayPhone(e164: string | null | undefined): string {
  if (!e164) return '';
  return e164.startsWith('+91') ? `+91 ${e164.slice(3)}` : e164;
}

export function itemsSentence(names: string[]): string {
  return names.join(', ');
}

export function statusSentence(names: string[], statusLabel: string): string {
  return `You ordered ${itemsSentence(names)} from Freshikart. Your order status has been updated to ${statusLabel}.`;
}
