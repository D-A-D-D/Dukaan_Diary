import { useEffect, useState } from 'react';
import { Mic, Trash2, Loader2 } from 'lucide-react';
import { useT } from '../i18n.js';
import { api, ApiError } from '../lib/api.js';
import { prettyDate, money } from '../lib/format.js';
import { Amount, TypeIcon, Sheet, Button, useToast } from './ui.jsx';
import TxForm, { validateTx } from './TxForm.jsx';

export function TxRow({ tx, onClick, showRunning }) {
  const { t, lang } = useT();
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-stone-50 active:bg-stone-100">
      <TypeIcon type={tx.type} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-base font-semibold">
          {tx.customer_name ? <>{tx.customer_name} <span className="font-normal text-stone-500">· {t(`type_${tx.type}_s`)}</span></> : t(`type_${tx.type}_s`)}
        </p>
        <p className="flex items-center gap-1 truncate text-sm text-stone-500">
          {tx.source === 'voice' && <Mic size={12} className="shrink-0 text-green-700" aria-label={t('via_voice')} />}
          <span className="truncate">{tx.description || '—'}</span>
        </p>
      </div>
      <div className="text-right">
        <Amount type={tx.type} value={tx.amount} className="text-base" />
        <p className="text-xs text-stone-500">
          {prettyDate(tx.date, lang)}{showRunning && ` · ${t('running')} ${money(tx.running_balance)}`}
        </p>
      </div>
    </button>
  );
}

export function EditTxSheet({ tx, onClose, onChanged }) {
  const { t } = useT();
  const toast = useToast();
  const [val, setVal] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (tx) setVal({ type: tx.type, amount: String(tx.amount), customerName: tx.customer_name || '', description: tx.description, date: tx.date });
    setErrors({});
  }, [tx]);

  async function save() {
    const e = validateTx(val);
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await api.updateTx(tx.id, { ...val, amount: Number(val.amount) });
      toast(t('updated')); onChanged?.(); onClose();
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields); else toast(t('err_generic'), 'err');
    } finally { setBusy(false); }
  }
  async function del() {
    if (!window.confirm(t('confirm_delete'))) return;
    setBusy(true);
    try { await api.deleteTx(tx.id); toast(t('deleted')); onChanged?.(); onClose(); }
    catch { toast(t('err_generic'), 'err'); } finally { setBusy(false); }
  }

  return (
    <Sheet open={!!tx} onClose={onClose} title={t('edit')}>
      {val && (
        <>
          {tx.transcript && <p className="mb-4 rounded-2xl bg-stone-100 px-4 py-2 text-sm text-stone-600"><Mic size={14} className="mr-1 inline" />“{tx.transcript}”</p>}
          <TxForm idPrefix="edit" value={val} onChange={(v) => { setVal(v); if (Object.keys(errors).length) setErrors(validateTx(v)); }} errors={errors} />
          <div className="mt-6 flex gap-2">
            <Button variant="danger" onClick={del} disabled={busy}><Trash2 size={18} /> {t('delete')}</Button>
            <Button className="flex-1" onClick={save} disabled={busy}>{busy && <Loader2 className="animate-spin" />} {t('save')}</Button>
          </div>
        </>
      )}
    </Sheet>
  );
}
