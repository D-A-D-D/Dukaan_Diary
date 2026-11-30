import { useEffect, useState } from 'react';
import { MessageCircle, Printer, RotateCcw, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';
import { useT } from '../i18n.js';
import { api } from '../lib/api.js';
import { money, moneyShort, TYPE_META } from '../lib/format.js';
import { Card, Skeleton, Button, useToast } from '../components/ui.jsx';
import { useApp } from '../App.jsx';

export default function Reports() {
  const { t, lang } = useT();
  const toast = useToast();
  const { version, refresh } = useApp();
  const [range, setRange] = useState('daily');
  const [r, setR] = useState(null);

  useEffect(() => { setR(null); api.reports(range).then(setR).catch(() => {}); }, [range, version]);

  const fmtDate = (d) => new Date(d + 'T00:00:00').toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short' });
  const dayNames = t('day_names');
  const summary = r && t('summary_line', { sales: money(r.totals.sale), exp: money(r.totals.expense), cred: money(r.totals.credit), pay: money(r.totals.payment) });

  function shareText() {
    const lines = [
      `📒 ${t('appName')} — ${t(range === 'daily' ? 'report_title_daily' : 'report_title_weekly')}`,
      range === 'daily' ? fmtDate(r.end) : `${fmtDate(r.start)} – ${fmtDate(r.end)}`,
      '',
      `${t('sales')}: ${money(r.totals.sale)}`,
      `${t('expenses')}: ${money(r.totals.expense)}`,
      `${t('udhaar_given')}: ${money(r.totals.credit)}`,
      `${t('collected')}: ${money(r.totals.payment)}`,
      `${t('net')}: ${money(r.totals.net)}`,
      `${t('udhaar_out')}: ${money(r.outstanding)}`,
    ];
    return lines.join('\n');
  }

  async function reset() {
    if (!window.confirm(t('reset_confirm'))) return;
    await api.resetDemo(); toast(t('saved')); refresh();
  }

  return (
    <div className="space-y-4 print:space-y-2">
      <div className="inline-flex w-full rounded-2xl bg-stone-100 p-1 print:hidden" role="tablist">
        {['daily', 'weekly'].map((k) => (
          <button key={k} role="tab" aria-selected={range === k} onClick={() => setRange(k)}
            className={`min-h-11 flex-1 rounded-xl text-base font-semibold ${range === k ? 'bg-white text-green-800 shadow' : 'text-stone-600'}`}>{t(k)}</button>
        ))}
      </div>

      {!r ? <div className="space-y-3"><Skeleton className="h-40" /><Skeleton className="h-60" /></div> : (
        <>
          <Card className="p-5">
            <p className="text-sm text-stone-500">{range === 'daily' ? fmtDate(r.end) : `${fmtDate(r.start)} – ${fmtDate(r.end)}`}</p>
            <h1 className="text-2xl font-extrabold">{t(range === 'daily' ? 'report_title_daily' : 'report_title_weekly')}</h1>
            <p className="mt-2 text-base leading-relaxed text-stone-700">{summary}</p>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <Metric label={t('sales')} value={r.totals.sale} prev={r.previous.sale} type="sale" t={t} />
              <Metric label={t('expenses')} value={r.totals.expense} prev={r.previous.expense} type="expense" t={t} invert />
              <Metric label={t('udhaar_given')} value={r.totals.credit} prev={r.previous.credit} type="credit" t={t} invert />
              <Metric label={t('collected')} value={r.totals.payment} prev={r.previous.payment} type="payment" t={t} />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-green-700 p-4 text-white">
                <p className="text-sm text-green-100">{t('net')}</p>
                <p className="num text-2xl font-extrabold">{money(r.totals.net)}</p>
                <p className="text-[11px] text-green-100">{t('net_hint')}</p>
              </div>
              <div className="rounded-2xl bg-stone-800 p-4 text-white">
                <p className="text-sm text-stone-300">{t('cash_in_hand')}</p>
                <p className="num text-2xl font-extrabold">{money(r.totals.cashIn)}</p>
                <p className="text-[11px] text-stone-300">{t('cash_hint')}</p>
              </div>
            </div>
          </Card>

          {range === 'weekly' && (
            <Card className="p-4">
              <div className="h-60" role="img" aria-label={t('report_title_weekly')}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={r.days.map((d) => ({ day: dayNames[new Date(d.date + 'T00:00:00').getDay()], [t('sales')]: d.sale, [t('expenses')]: d.expense, [t('udhaar_given')]: d.credit }))}
                    margin={{ top: 4, right: 4, left: -12, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="#e7e5e4" />
                    <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#57534e' }} />
                    <YAxis tickFormatter={moneyShort} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#78716c' }} width={52} />
                    <Tooltip formatter={(v) => money(v)} cursor={{ fill: '#f5f5f4' }} contentStyle={{ borderRadius: 12 }} />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: 13 }} />
                    <Bar dataKey={t('sales')} fill="#15803d" radius={[6, 6, 0, 0]} maxBarSize={18} />
                    <Bar dataKey={t('expenses')} fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={18} />
                    <Bar dataKey={t('udhaar_given')} fill="#f59e0b" radius={[6, 6, 0, 0]} maxBarSize={18} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}

          <ListCard title={t('biggest_expenses')} empty={t('none')} items={r.expenses.map((e) => [e.description || t('type_expense_s'), e.amount])} tone="expense" />
          <div className="grid gap-4 sm:grid-cols-2">
            <ListCard title={t('udhaar_given')} empty={t('none')} items={r.creditGiven.map((e) => [e.name, e.amount])} tone="credit" />
            <ListCard title={t('collected')} empty={t('none')} items={r.collected.map((e) => [e.name, e.amount])} tone="payment" />
          </div>
          <ListCard title={`${t('pending_list')} · ${money(r.outstanding)}`} empty={t('none')} items={r.pending.map((c) => [c.name, c.balance, `#/udhaar/${c.id}`])} tone="credit" />

          <div className="grid grid-cols-2 gap-2 print:hidden">
            <a href={`https://wa.me/?text=${encodeURIComponent(shareText())}`} target="_blank" rel="noreferrer"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#25D366] px-4 font-semibold text-white">
              <MessageCircle size={20} /> {t('share_report')}
            </a>
            <Button variant="soft" onClick={() => window.print()}><Printer size={20} /> {t('print')}</Button>
          </div>
          <button onClick={reset} className="mx-auto flex items-center gap-1.5 py-3 text-sm text-stone-500 hover:text-stone-800 print:hidden">
            <RotateCcw size={14} /> {t('reset_demo')}
          </button>
        </>
      )}
    </div>
  );
}

function Metric({ label, value, prev, type, t, invert }) {
  const m = TYPE_META[type];
  const diff = prev ? ((value - prev) / prev) * 100 : null;
  const up = diff !== null && diff >= 0;
  const good = invert ? !up : up;
  return (
    <div className={`rounded-2xl p-3 ${m.bg}`}>
      <p className="text-sm font-semibold text-stone-600">{label}</p>
      <p className={`num text-xl font-extrabold ${m.color}`}>{money(value)}</p>
      {diff !== null && (
        <p className={`flex items-center gap-0.5 text-xs font-semibold ${good ? 'text-green-700' : 'text-rose-600'}`}>
          {up ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />} {Math.abs(diff).toFixed(0)}% {t('vs_prev')}
        </p>
      )}
    </div>
  );
}

function ListCard({ title, items, empty, tone }) {
  const m = TYPE_META[tone];
  const max = Math.max(1, ...items.map((i) => i[1]));
  return (
    <Card className="p-4">
      <h2 className="mb-2 text-lg font-bold">{title}</h2>
      {items.length === 0 ? <p className="text-stone-500">{empty}</p> : (
        <ul className="space-y-2.5">
          {items.map(([label, v, href], i) => {
            const Inner = (
              <>
                <div className="flex justify-between gap-3 text-base">
                  <span className="truncate">{label}</span>
                  <span className={`num font-bold ${m.color}`}>{money(v)}</span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-stone-100"><div className={`h-1.5 rounded-full ${m.dot}`} style={{ width: `${(v / max) * 100}%` }} /></div>
              </>
            );
            return <li key={i}>{href ? <a href={href} className="block hover:opacity-80">{Inner}</a> : Inner}</li>;
          })}
        </ul>
      )}
    </Card>
  );
}
