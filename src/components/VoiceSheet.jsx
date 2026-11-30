import { useEffect, useRef, useState } from 'react';
import { Mic, Square, Sparkles, Keyboard, Trash2, ArrowLeft, Loader2, AlertTriangle, PencilLine, Bot, Cpu } from 'lucide-react';
import { useT, EXAMPLES } from '../i18n.js';
import { api, ApiError } from '../lib/api.js';
import { useSpeech, speechSupported } from '../lib/useSpeech.js';
import { todayStr } from '../lib/format.js';
import { Sheet, Button, Card, useToast, inputCls } from './ui.jsx';
import TxForm, { validateTx } from './TxForm.jsx';

const blank = (preset = {}) => ({ type: 'sale', amount: '', customerName: '', description: '', date: todayStr(), ...preset });

export default function VoiceSheet({ open, onClose, onSaved, preset, aiMode }) {
  const { t, lang } = useT();
  const toast = useToast();
  const [step, setStep] = useState('input'); // input | processing | confirm
  const [voiceLang, setVoiceLang] = useState(() => localStorage.getItem('dd_voice_lang') || (lang === 'hi' ? 'hi-IN' : 'en-IN'));
  const [typed, setTyped] = useState('');
  const [transcript, setTranscript] = useState('');
  const [items, setItems] = useState([]);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [engine, setEngine] = useState(null);
  const [notice, setNotice] = useState(null);
  const demoTimer = useRef(null);

  const speech = useSpeech({ lang: voiceLang, onFinal: (text) => understand(text, 'voice') });

  useEffect(() => { localStorage.setItem('dd_voice_lang', voiceLang); }, [voiceLang]);
  useEffect(() => {
    if (open) {
      setStep('input'); setTyped(''); setTranscript(''); setItems([]); setErrors({}); setNotice(null); speech.setInterim('');
      if (preset?.manual) { setItems([{ ...blank(preset), source: 'manual' }]); setStep('confirm'); }
    } else {
      speech.stop(); clearInterval(demoTimer.current);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function understand(text, source = 'typed') {
    const clean = text.trim();
    if (!clean) return;
    setTranscript(clean);
    setStep('processing');
    setNotice(null);
    try {
      const r = await api.parse(clean);
      setEngine(r.engine);
      let txs = r.transactions.filter((x) => x.amount || x.customerName);
      if (!txs.length) { setNotice(t('nothing_found')); setStep('input'); return; }
      txs = txs.map((x) => ({
        ...blank(), ...x, amount: x.amount ?? '', customerName: x.customerName || preset?.customerName || '',
        // Opened from a customer's page: a plain "500" means udhaar/payment for that customer.
        ...(preset?.customerName && !['credit', 'payment'].includes(x.type) ? { type: preset.type || 'credit' } : {}),
        source: source === 'voice' || source === 'demo' ? 'voice' : 'manual', transcript: clean,
      }));
      setItems(txs); setErrors({}); setStep('confirm');
    } catch (e) {
      setNotice(e instanceof ApiError && e.status < 500 ? t('err_generic') : t('server_down')); setStep('input');
    }
  }

  function playDemo(sentence) {
    // Simulated voice input: "types" the sentence as if it were being recognised, then parses it.
    clearInterval(demoTimer.current);
    speech.stop();
    const words = sentence.split(' ');
    let i = 0;
    setStep('input');
    setTyped('');
    speech.setInterim('');
    setNotice(null);
    demoTimer.current = setInterval(() => {
      i++;
      speech.setInterim(words.slice(0, i).join(' '));
      if (i >= words.length) { clearInterval(demoTimer.current); setTimeout(() => understand(sentence, 'demo'), 350); }
    }, 140);
  }

  async function saveAll() {
    const errs = {};
    items.forEach((it, i) => { const e = validateTx(it); if (Object.keys(e).length) errs[i] = e; });
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      await api.createTx(items.map((it) => ({ ...it, amount: Number(it.amount) })));
      toast(items.length > 1 ? t('saved_n', { n: items.length }) : t('saved'));
      onSaved?.();
      onClose();
    } catch (e) {
      if (e instanceof ApiError && e.fields) setErrors({ [e.index ?? 0]: e.fields });
      else toast(t('err_generic'), 'err');
    } finally { setSaving(false); }
  }

  const MIC_ERR = {
    denied: 'mic_denied', no_speech: 'no_speech', unsupported: 'no_speech_support',
    network: 'speech_network', 'audio-capture': 'speech_no_mic', 'language-not-supported': 'speech_lang',
  };
  const micError = speech.error ? `${t(MIC_ERR[speech.error] || 'err_generic')}${MIC_ERR[speech.error] ? '' : ` (${speech.error})`}` : null;
  const liveText = speech.interim;

  return (
    <Sheet open={open} onClose={onClose} wide title={step === 'confirm' ? t('confirm_title') : t('tap_to_speak')}>
      {step !== 'confirm' && (
        <div className="flex flex-col items-center">
          <div className="mb-4 flex w-full items-center justify-between gap-2">
            <div className="inline-flex rounded-full bg-stone-100 p-1 text-sm font-semibold" role="radiogroup" aria-label={t('voice_lang')}>
              {[['hi-IN', 'हिंदी'], ['en-IN', 'English / Hinglish']].map(([v, l]) => (
                <button key={v} role="radio" aria-checked={voiceLang === v} onClick={() => setVoiceLang(v)}
                  className={`rounded-full px-3 py-1.5 ${voiceLang === v ? 'bg-white shadow text-green-800' : 'text-stone-600'}`}>{l}</button>
              ))}
            </div>
            <span title={aiMode ? t('ai_mode_hint') : t('demo_mode_hint')}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${aiMode ? 'bg-violet-100 text-violet-800' : 'bg-amber-100 text-amber-800'}`}>
              {aiMode ? <Bot size={14} /> : <Cpu size={14} />} {aiMode ? t('ai_mode') : t('demo_mode')}
            </span>
          </div>

          <div className="relative my-4 flex h-40 w-40 items-center justify-center">
            {speech.listening && <><span className="mic-ring absolute inset-4 rounded-full bg-green-500" /><span className="mic-ring delay absolute inset-4 rounded-full bg-green-500" /></>}
            <button
              onClick={() => (speech.listening ? speech.stop() : speech.start())}
              disabled={step === 'processing'}
              aria-label={speech.listening ? t('stop') : t('tap_to_speak')}
              className={`relative flex h-32 w-32 items-center justify-center rounded-full text-white shadow-xl transition active:scale-95 ${speech.listening ? 'bg-rose-600' : 'bg-green-700 hover:bg-green-800'} disabled:opacity-60`}
            >
              {step === 'processing' ? <Loader2 size={52} className="animate-spin" /> : speech.listening ? <Square size={44} fill="currentColor" /> : <Mic size={56} />}
            </button>
          </div>

          <p className="text-lg font-semibold text-stone-800">
            {step === 'processing' ? t('processing') : speech.listening ? t('listening') : t('mic_hint')}
          </p>

          <div className="mt-3 min-h-16 w-full rounded-2xl bg-white px-4 py-3 text-center text-xl ring-1 ring-stone-200">
            {liveText || transcript ? (
              <span className="text-stone-900">“{liveText || transcript}”</span>
            ) : (
              <span className="text-stone-400">{speech.listening ? <span className="wave inline-flex h-6 items-center gap-1">{[0, 1, 2, 3, 4].map((i) => <span key={i} className="inline-block h-6 w-1.5 rounded bg-green-600" style={{ animationDelay: `${i * 0.12}s` }} />)}</span> : '…'}</span>
            )}
          </div>

          {(micError || notice || (!speechSupported && !micError)) && (
            <div className="mt-3 flex w-full items-start gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
              <AlertTriangle size={18} className="mt-0.5 shrink-0" /> {notice || micError || t('no_speech_support')}
            </div>
          )}

          <div className="mt-5 w-full">
            <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-stone-600"><Sparkles size={16} className="text-amber-500" /> {t('speak_examples')}</p>
            <div className="flex flex-wrap gap-2">
              {EXAMPLES.map((ex) => (
                <button key={ex} onClick={() => playDemo(ex)} disabled={step === 'processing'}
                  className="rounded-full bg-green-50 px-3 py-2 text-left text-sm text-green-900 ring-1 ring-green-200 hover:bg-green-100">
                  🎙️ {ex}
                </button>
              ))}
            </div>
          </div>

          <form className="mt-5 w-full" onSubmit={(e) => { e.preventDefault(); understand(typed); }}>
            <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-stone-600"><Keyboard size={16} /> {t('type_instead')}</p>
            <div className="flex gap-2">
              <input className={inputCls(false)} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t('type_placeholder')} maxLength={1000} />
              <Button type="submit" disabled={!typed.trim() || step === 'processing'}>{t('understand')}</Button>
            </div>
          </form>

          <button className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-stone-600 underline-offset-4 hover:underline"
            onClick={() => { setItems([{ ...blank(preset), source: 'manual' }]); setTranscript(''); setStep('confirm'); }}>
            <PencilLine size={16} /> {t('add_manual')}
          </button>
        </div>
      )}

      {step === 'confirm' && (
        <div className="space-y-4">
          {transcript && (
            <div className="rounded-2xl bg-stone-100 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">{t('you_said')}</p>
              <p className="text-lg">“{transcript}”</p>
              {engine && <p className="mt-1 text-xs text-stone-500">{engine === 'ai' ? '✨ Claude AI' : '⚙️ ' + t('demo_mode')}</p>}
            </div>
          )}
          <p className="text-sm text-stone-600">{t('confirm_sub')}</p>
          {items.map((it, i) => (
            <Card key={i} className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm font-bold text-stone-500">#{i + 1}</span>
                {it.confidence === 'low' || it.confidence === 'medium' ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700"><AlertTriangle size={14} /> {t('low_conf')}</span>
                ) : <span />}
                {items.length > 1 && (
                  <button onClick={() => setItems(items.filter((_, j) => j !== i))} className="inline-flex items-center gap-1 rounded-xl px-2 py-1 text-sm text-rose-600 hover:bg-rose-50">
                    <Trash2 size={16} /> {t('remove')}
                  </button>
                )}
              </div>
              <TxForm compact idPrefix={`v${i}`} value={it} errors={errors[i]}
                onChange={(v) => { setItems(items.map((x, j) => (j === i ? v : x))); if (errors[i]) setErrors({ ...errors, [i]: validateTx(v) }); }} />
            </Card>
          ))}
          <div className="sticky bottom-0 -mx-5 flex gap-2 bg-paper/95 px-5 py-3 backdrop-blur">
            <Button variant="ghost" onClick={() => { setStep('input'); speech.setInterim(''); }}><ArrowLeft size={20} /> {t('back')}</Button>
            <Button className="flex-1 text-lg" onClick={saveAll} disabled={saving || !items.length}>
              {saving ? <Loader2 className="animate-spin" /> : null} {items.length > 1 ? t('save_all') : t('save')}
            </Button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
