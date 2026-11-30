import { useEffect, useState } from 'react';
import { ArrowLeft, HandCoins, Wallet, MessageCircle, Pencil, Trash2, Phone, Inbox, Mic, PencilLine } from 'lucide-react';
import { useT } from '../i18n.js';
import { api } from '../lib/api.js';
import { money, initials, waLink } from '../lib/format.js';
import { Card, Empty, Skeleton, Button, useToast } from '../components/ui.jsx';
import { TxRow } from '../components/TxRow.jsx';
import { CustomerSheet } from './Ledger.jsx';
import { useApp, go } from '../App.jsx';

export default function CustomerDetail({ id }) {
  const { t } = useT();
  const toast = useToast();
  const { version, refresh, openVoice, openEdit } = useApp();
  const [c, setC] = useState(null);
  const [missing, setMissing] = useState(false);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    api.customer(id).then((d) => { setC(d); setMissing(false); }).catch(() => setMissing(true));
  }, [id, version]);

  if (missing) return <Empty icon={Inbox} text={t('err_customer_not_found')} action={<Button variant="soft" onClick={() => go('/udhaar')}>{t('back')}</Button>} />;
  if (!c) return <div className="space-y-3"><Skeleton className="h-44" /><Skeleton className="h-64" /></div>;

  const due = c.balance;
  const remindText = t('remind_msg', { name: c.name, amount: money(due) });

  async function del() {
    if (!window.confirm(`${c.name}: ${t('confirm_delete')}`)) return;
    await api.deleteCustomer(c.id);
    toast(t('deleted')); refresh(); go('/udhaar');
  }

  return (
    <div className="space-y-4">
      <a href="#/udhaar" className="inline-flex min-h-11 items-center gap-1 text-base font-semibold text-green-800"><ArrowLeft size={20} /> {t('customers')}</a>

      <Card className="p-5">
        <div className="flex items-start gap-4">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-amber-100 text-2xl font-bold text-amber-800">{initials(c.name)}</span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-2xl font-extrabold">{c.name}</h1>
            {c.phone ? <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1 text-base text-stone-600"><Phone size={16} /> {c.phone}</a> : <p className="text-stone-400">—</p>}
          </div>
          <div className="flex gap-1">
            <button onClick={() => setEditing(true)} className="rounded-full p-2.5 text-stone-600 hover:bg-stone-100" aria-label={t('edit')}><Pencil size={20} /></button>
            <button onClick={del} className="rounded-full p-2.5 text-rose-600 hover:bg-rose-50" aria-label={t('delete')}><Trash2 size={20} /></button>
          </div>
        </div>

        <div className={`mt-5 rounded-2xl p-4 text-center ${due > 0 ? 'bg-amber-50' : 'bg-green-50'}`}>
          <p className="text-sm font-semibold text-stone-600">{due > 0 ? t('due') : due < 0 ? t('advance') : t('settled')}</p>
          <p className={`num text-4xl font-extrabold ${due > 0 ? 'text-amber-700' : 'text-green-700'}`}>{money(Math.abs(due))}</p>
          <div className="mt-2 flex justify-center gap-6 text-sm text-stone-600">
            <span>{t('total_credit')}: <b className="num">{money(c.total_credit)}</b></span>
            <span>{t('total_paid')}: <b className="num">{money(c.total_paid)}</b></span>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button variant="soft" className="!bg-amber-50 !text-amber-800 !ring-amber-200" onClick={() => openVoice({ type: 'credit', customerName: c.name })}>
            <HandCoins size={20} /> {t('give_udhaar')}
          </Button>
          <Button variant="soft" className="!bg-sky-50 !text-sky-800 !ring-sky-200" onClick={() => openVoice({ type: 'payment', customerName: c.name })}>
            <Wallet size={20} /> {t('receive_payment')}
          </Button>
          <Button variant="ghost" className="col-span-2 ring-1 ring-stone-200" onClick={() => openVoice({ type: due > 0 ? 'payment' : 'credit', customerName: c.name, manual: true })}>
            <PencilLine size={18} /> {t('add_manual')}
          </Button>
          {due > 0 && (
            <a href={c.phone ? waLink(c.phone, remindText) : `https://wa.me/?text=${encodeURIComponent(remindText)}`} target="_blank" rel="noreferrer"
              className="col-span-2 inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#25D366] px-4 text-base font-semibold text-white hover:brightness-95">
              <MessageCircle size={20} /> {t('remind')}
            </a>
          )}
        </div>
      </Card>

      <Card>
        <h2 className="px-4 pt-4 pb-2 text-lg font-bold">{t('nav_history')} <span className="text-sm font-normal text-stone-500">· {c.transactions.length} {t('entries')}</span></h2>
        {c.transactions.length ? (
          <div className="divide-y divide-stone-100">{c.transactions.map((tx) => <TxRow key={tx.id} tx={{ ...tx, customer_name: null }} showRunning onClick={() => openEdit(tx)} />)}</div>
        ) : <Empty icon={Inbox} text={t('no_tx')} />}
      </Card>

      <CustomerSheet open={editing} customer={c} onClose={() => setEditing(false)} onSaved={refresh} />
    </div>
  );
}
