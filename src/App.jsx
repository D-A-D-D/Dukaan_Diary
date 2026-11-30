import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Home, BookUser, ListOrdered, BarChart3, Mic, Languages } from 'lucide-react';
import { LangContext, makeT } from './i18n.js';
import { api } from './lib/api.js';
import { ToastProvider } from './components/ui.jsx';
import VoiceSheet from './components/VoiceSheet.jsx';
import { EditTxSheet } from './components/TxRow.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Ledger from './pages/Ledger.jsx';
import CustomerDetail from './pages/CustomerDetail.jsx';
import History from './pages/History.jsx';
import Reports from './pages/Reports.jsx';

const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);

function useHashRoute() {
  const get = () => window.location.hash.replace(/^#/, '') || '/';
  const [path, setPath] = useState(get);
  useEffect(() => {
    const on = () => { setPath(get()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return path;
}
export const go = (p) => { window.location.hash = p; };

export default function App() {
  const [lang, setLangState] = useState(() => localStorage.getItem('dd_lang') || 'hi');
  const setLang = (l) => { setLangState(l); localStorage.setItem('dd_lang', l); };
  const t = useMemo(() => makeT(lang), [lang]);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const [status, setStatus] = useState({ ai: false });
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const [voice, setVoice] = useState({ open: false, preset: null });
  const [editing, setEditing] = useState(null);
  useEffect(() => { api.status().then(setStatus).catch(() => {}); }, []);

  const openVoice = useCallback((preset = null) => setVoice({ open: true, preset }), []);
  const path = useHashRoute();
  const ctx = { version, refresh, openVoice, openEdit: setEditing, status };

  let page;
  const m = path.match(/^\/udhaar\/(\d+)/);
  if (m) page = <CustomerDetail id={Number(m[1])} />;
  else if (path.startsWith('/udhaar')) page = <Ledger />;
  else if (path.startsWith('/history')) page = <History />;
  else if (path.startsWith('/reports')) page = <Reports />;
  else page = <Dashboard />;
  const tab = m || path.startsWith('/udhaar') ? 'udhaar' : path.startsWith('/history') ? 'history' : path.startsWith('/reports') ? 'reports' : 'home';

  return (
    <LangContext.Provider value={{ lang, t, setLang }}>
      <ToastProvider>
        <AppCtx.Provider value={ctx}>
          <div className="mx-auto flex min-h-full max-w-3xl flex-col">
            <header className="sticky top-0 z-30 flex items-center justify-between gap-3 bg-cream/90 px-4 pt-[max(env(safe-area-inset-top),12px)] pb-3 backdrop-blur">
              <a href="#/" className="flex items-center gap-2.5">
                <img src="/favicon.svg" alt="" className="h-10 w-10" />
                <div className="leading-tight">
                  <p className="text-xl font-extrabold tracking-tight text-green-800">{t('appName')}</p>
                  <p className="text-xs text-stone-500">{t('tagline')}</p>
                </div>
              </a>
              <button
                onClick={() => setLang(lang === 'hi' ? 'en' : 'hi')}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white px-4 text-base font-semibold text-green-800 ring-1 ring-green-200 hover:bg-green-50"
                aria-label={t('language')}
              >
                <Languages size={18} /> {lang === 'hi' ? 'English' : 'हिंदी'}
              </button>
            </header>

            <main className="flex-1 px-4 pb-32">{page}</main>
          </div>

          <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
            <div className="relative mx-auto grid max-w-3xl grid-cols-5 items-end">
              <NavItem href="#/" icon={Home} label={t('nav_home')} active={tab === 'home'} />
              <NavItem href="#/udhaar" icon={BookUser} label={t('nav_ledger')} active={tab === 'udhaar'} />
              <div className="flex justify-center">
                <button
                  onClick={() => openVoice()}
                  aria-label={t('tap_to_speak')}
                  className="-mt-8 mb-2 flex h-18 w-18 items-center justify-center rounded-full bg-green-700 text-white shadow-lg ring-4 ring-cream transition hover:bg-green-800 active:scale-95"
                >
                  <Mic size={34} />
                </button>
              </div>
              <NavItem href="#/history" icon={ListOrdered} label={t('nav_history')} active={tab === 'history'} />
              <NavItem href="#/reports" icon={BarChart3} label={t('nav_reports')} active={tab === 'reports'} />
            </div>
          </nav>

          <VoiceSheet open={voice.open} preset={voice.preset} aiMode={status.ai}
            onClose={() => setVoice({ open: false, preset: null })} onSaved={refresh} />
          <EditTxSheet tx={editing} onClose={() => setEditing(null)} onChanged={refresh} />
        </AppCtx.Provider>
      </ToastProvider>
    </LangContext.Provider>
  );
}

function NavItem({ href, icon: Icon, label, active }) {
  return (
    <a href={href} aria-current={active ? 'page' : undefined}
      className={`flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${active ? 'text-green-800' : 'text-stone-500'}`}>
      <span className={`rounded-full px-4 py-1 ${active ? 'bg-green-100' : ''}`}><Icon size={24} /></span>
      {label}
    </a>
  );
}
