import { useEffect, useState } from 'react';
import { Mic, ChevronRight, TrendingUp, TrendingDown, HandCoins, Wallet, Inbox } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';
import { useT } from '../i18n.js';
import { api } from '../lib/api.js';
import { money, moneyShort, initials } from '../lib/format.js';
import { Card, Skeleton, Empty } from '../components/ui.jsx';
import { TxRow } from '../components/TxRow.jsx';
import { useApp, go } from '../App.jsx';

export default function Dashboard() {
  const { t, lang } = useT();
  const { version, openVoice, openEdit, status } = useApp();
  const [data, setData] = useState(null);
  const [err, setErr] = useState(false);

  useEffect(() => { api.dashboard().then((d) => { setData(d); setErr(false); }).catch(() => setErr(true)); }, [version]);

  const dateLabel = new Date().toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  const dayNames = t('day_names');
  const chart = data?.week.map((d) => ({
    day: dayNames[new Date(d.date + 'T00:00:00').getDay()],
    [t('sales')]: d.sale, [t('expenses')]: d.expense,
  }));

  return (
    <div className="space-y-5">
      {/* Hero voice card */}
      <Card className="overflow-hidden bg-gradient-to-br from-green-700 to-green-800 text-white ring-0">
        <button onClick={() => openVoice()} className="flex w-full items-center gap-4 p-5 text-left">
          <span className="relative flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-white text-green-700 shadow-lg">
            <span className="mic-ring absolute inset-0 rounded-full bg-white/60" />
            <Mic size={40} className="relative" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm text-green-100">{dateLabel}</span>
            <span className="block text-2xl font-extrabold leading-tight">{t('tap_to_speak')}</span>
            <span className="mt-0.5 block text-sm text-green-100">“Ramesh ko 500 ka udhaar diya”</span>
            <span className="mt-2 inline-block rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold">{status.ai ? '✨ ' + t('ai_mode') : '⚙️ ' + t('demo_mode')}</span>
          </span>
        </button>
      </Card>

      {err && <p className="rounded-2xl bg-rose-50 p-4 text-rose-700">{t('err_generic')}</p>}

      {/* Summary cards */}
      <section>
        <h2 className="mb-2 text-lg font-bold">{t('today')}</h2>
        <div className="grid grid-cols-2 gap-3">
          {!data ? [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />) : (
            <>
              <Stat icon={TrendingUp} label={t('sales')} value={data.today.sale} tone="green" />
              <Stat icon={TrendingDown} label={t('expenses')} value={data.today.expense} tone="rose" />
              <Stat icon={HandCoins} label={t('udhaar_out')} value={data.outstanding} tone="amber" onClick={() => go('/udhaar')} />
              <Stat icon={Wallet} label={t('net')} value={data.today.net} tone={data.today.net >= 0 ? 'sky' : 'rose'} hint={t('net_hint')} />
            </>
          )}
        </div>
      </section>

      {/* 7-day chart */}
      <Card className="p-4">
        <h2 className="mb-3 text-lg font-bold">{t('last_7')}</h2>
        <div className="h-56" role="img" aria-label={t('last_7')}>
          {chart ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart} margin={{ top: 4, right: 4, left: -12, bottom: 0 }} barGap={2}>
                <CartesianGrid vertical={false} stroke="#e7e5e4" />
                <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#57534e' }} />
                <YAxis tickFormatter={moneyShort} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#78716c' }} width={52} />
                <Tooltip formatter={(v) => money(v)} cursor={{ fill: '#f5f5f4' }} contentStyle={{ borderRadius: 12, border: '1px solid #e7e5e4' }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 13 }} />
                <Bar dataKey={t('sales')} fill="#15803d" radius={[6, 6, 0, 0]} maxBarSize={22} />
                <Bar dataKey={t('expenses')} fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          ) : <Skeleton className="h-full" />}
        </div>
      </Card>

      {/* Top dues */}
      {data?.topDues?.length > 0 && (
        <Card>
          <div className="flex items-center justify-between px-4 pt-4 pb-2">
            <h2 className="text-lg font-bold">{t('top_dues')}</h2>
            <a href="#/udhaar" className="inline-flex items-center text-sm font-semibold text-green-700">{t('see_all')} <ChevronRight size={16} /></a>
          </div>
          <ul className="divide-y divide-stone-100">
            {data.topDues.map((c) => (
              <li key={c.id}>
                <a href={`#/udhaar/${c.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-stone-50">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-amber-100 font-bold text-amber-800">{initials(c.name)}</span>
                  <span className="flex-1 truncate text-base font-semibold">{c.name}</span>
                  <span className="num text-base font-bold text-amber-700">{money(c.balance)}</span>
                </a>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* Recent */}
      <Card>
        <div className="flex items-center justify-between px-4 pt-4 pb-2">
          <h2 className="text-lg font-bold">{t('recent')}</h2>
          <a href="#/history" className="inline-flex items-center text-sm font-semibold text-green-700">{t('see_all')} <ChevronRight size={16} /></a>
        </div>
        {!data ? <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12" />)}</div> :
          data.recent.length ? (
            <div className="divide-y divide-stone-100">{data.recent.map((tx) => <TxRow key={tx.id} tx={tx} onClick={() => openEdit(tx)} />)}</div>
          ) : <Empty icon={Inbox} text={t('no_tx')} />}
      </Card>
    </div>
  );
}

const TONES = {
  green: 'text-green-700 bg-green-100', rose: 'text-rose-700 bg-rose-100',
  amber: 'text-amber-700 bg-amber-100', sky: 'text-sky-700 bg-sky-100',
};

function Stat({ icon: Icon, label, value, tone, hint, onClick }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag onClick={onClick} className="rounded-3xl bg-paper p-4 text-left ring-1 ring-stone-200/80">
      <span className={`mb-2 inline-flex h-9 w-9 items-center justify-center rounded-xl ${TONES[tone]}`}><Icon size={20} /></span>
      <p className="text-sm font-semibold text-stone-600">{label}</p>
      <p className={`num text-2xl font-extrabold ${TONES[tone].split(' ')[0]}`}>{money(value)}</p>
      {hint && <p className="mt-0.5 text-[11px] leading-tight text-stone-500">{hint}</p>}
    </Tag>
  );
}
