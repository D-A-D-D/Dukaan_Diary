const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 });
export const money = (n) => inr.format(Math.round((Number(n) || 0) * 100) / 100);
export const moneyShort = (n) => {
  const v = Number(n) || 0;
  if (Math.abs(v) >= 100000) return '₹' + (v / 100000).toFixed(1).replace(/\.0$/, '') + 'L';
  if (Math.abs(v) >= 1000) return '₹' + (v / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  return '₹' + Math.round(v);
};

export function todayStr() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function prettyDate(dateStr, lang = 'en') {
  const today = todayStr();
  const d = new Date(dateStr + 'T00:00:00');
  const y = new Date(today + 'T00:00:00'); y.setDate(y.getDate() - 1);
  if (dateStr === today) return lang === 'hi' ? 'आज' : 'Today';
  if (d.getTime() === y.getTime()) return lang === 'hi' ? 'कल' : 'Yesterday';
  return d.toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short' });
}

export const TYPE_META = {
  sale:    { color: 'text-green-700', bg: 'bg-green-50', ring: 'ring-green-200', dot: 'bg-green-600', sign: '+', chart: '#16a34a' },
  expense: { color: 'text-rose-700', bg: 'bg-rose-50', ring: 'ring-rose-200', dot: 'bg-rose-500', sign: '−', chart: '#e11d48' },
  credit:  { color: 'text-amber-700', bg: 'bg-amber-50', ring: 'ring-amber-200', dot: 'bg-amber-500', sign: '', chart: '#d97706' },
  payment: { color: 'text-sky-700', bg: 'bg-sky-50', ring: 'ring-sky-200', dot: 'bg-sky-600', sign: '+', chart: '#0284c7' },
};

export const initials = (name = '') => name.split(/\s+/).map((w) => [...w][0] || '').slice(0, 2).join('').toUpperCase();

export function waLink(phone, text) {
  const p = (phone || '').replace(/\D/g, '');
  const num = p.length === 10 ? '91' + p : p;
  return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
}
