import { useCallback, useEffect, useRef, useState } from 'react';

const SR = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
export const speechSupported = !!SR;

/** Thin wrapper over the Web Speech API. lang: 'hi-IN' | 'en-IN' */
export function useSpeech({ lang, onFinal }) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState(null);
  const recRef = useRef(null);
  const finalRef = useRef('');
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  const stop = useCallback(() => { recRef.current?.stop(); }, []);

  const start = useCallback(() => {
    if (!SR) { setError('unsupported'); return; }
    recRef.current?.abort();
    const rec = new SR();
    rec.lang = lang;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    finalRef.current = '';
    setInterim('');
    setError(null);
    rec.onresult = (e) => {
      let fin = '', mid = '';
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) fin += r[0].transcript; else mid += r[0].transcript;
      }
      finalRef.current = fin;
      setInterim((fin + ' ' + mid).trim());
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') setError('denied');
      else if (e.error === 'no-speech') setError('no_speech');
      else if (e.error !== 'aborted') setError(e.error);
    };
    rec.onend = () => {
      setListening(false);
      const text = (finalRef.current || '').trim();
      if (text) onFinalRef.current?.(text);
    };
    recRef.current = rec;
    try { rec.start(); setListening(true); } catch { setError('busy'); }
  }, [lang]);

  useEffect(() => () => recRef.current?.abort(), []);
  return { listening, interim, error, start, stop, setInterim };
}
