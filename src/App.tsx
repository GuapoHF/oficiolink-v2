import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, AlertTriangle } from 'lucide-react';
import { AppNotification, AppView, ServiceRequest, Specialist, TradeCategoryId } from './types/oficiolink';
import { TRADE_CATEGORIES } from './data/categories';
import { fetchMyRequests, fetchNotifications, fetchSpecialists, friendlyError, markNotificationsRead } from './services/api';
import { useAuth } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { ServiceRequestModal } from './components/ServiceRequestModal';
import { LandingView } from './views/LandingView';
import { ExplorerView } from './views/ExplorerView';
import { ProfileView } from './views/ProfileView';
import { OnboardingView } from './views/OnboardingView';
import { DashboardView } from './views/DashboardView';
import { SecurityView } from './views/SecurityView';
import { AuthView, AuthMode } from './views/AuthView';
import { AdminView } from './views/AdminView';
import { ResetPasswordView } from './views/ResetPasswordView';

const PROTECTED: AppView[] = ['dashboard', 'onboarding', 'admin'];
const VIEWS: AppView[] = ['landing', 'explorer', 'profile', 'auth', 'onboarding', 'dashboard', 'admin', 'security'];

/** Lee la pantalla desde la URL (#/vista o #/profile/<id>) para que recargar y "atrás" funcionen. */
function readHash(): { view: AppView; id: string | null } {
  const [, v, id] = window.location.hash.split('/');
  const view = VIEWS.includes(v as AppView) ? (v as AppView) : 'landing';
  return { view, id: view === 'profile' && id ? decodeURIComponent(id) : null };
}

export function App() {
  const { user, profile, loading, profileError, recovery, signOut, refreshProfile } = useAuth();

  const [currentView, setCurrentView] = useState<AppView>(() => readHash().view);
  const [afterAuth, setAfterAuth] = useState<AppView | null>(null);
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [authRole, setAuthRole] = useState<'client' | 'specialist'>('client');

  const [specialists, setSpecialists] = useState<Specialist[]>([]);
  const [specialistsLoading, setSpecialistsLoading] = useState(true);
  const [specialistsError, setSpecialistsError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(() => readHash().id);
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const [explorerTrade, setExplorerTrade] = useState<TradeCategoryId>('todos');
  const [explorerCity, setExplorerCity] = useState('Todas');
  const [explorerQuery, setExplorerQuery] = useState('');

  const [requestModalOpen, setRequestModalOpen] = useState(false);
  const [modalTarget, setModalTarget] = useState<Specialist | null>(null);
  const [toast, setToast] = useState<{ msg: string; kind: 'ok' | 'warn' } | null>(null);

  const notify = useCallback((msg: string, kind: 'ok' | 'warn' = 'ok') => {
    setToast({ msg, kind });
    window.setTimeout(() => setToast((t) => (t?.msg === msg ? null : t)), 5000);
  }, []);

  // Enlaces de correo vencidos o ya usados: Supabase regresa el error en la URL.
  useEffect(() => {
    const raw = `${window.location.search}&${window.location.hash.replace(/^#\/?/, '')}`;
    if (/error_code=otp_expired|error=access_denied/.test(raw)) {
      notify('El enlace del correo expiró o ya se usó. Solicita uno nuevo.', 'warn');
      window.history.replaceState(null, '', window.location.pathname + '#/auth');
      setCurrentView('auth');
    }
  }, [notify]);

  const reloadSpecialists = useCallback(async () => {
    try {
      setSpecialists(await fetchSpecialists());
      setSpecialistsError(null);
    } catch (e) {
      setSpecialistsError(friendlyError(e));
    } finally {
      setSpecialistsLoading(false);
    }
  }, []);

  const reloadRequests = useCallback(async () => {
    if (!user) return setRequests([]);
    try {
      setRequests(await fetchMyRequests());
    } catch (e) {
      notify(friendlyError(e), 'warn');
    }
  }, [user, notify]);

  const reloadNotifications = useCallback(async () => {
    if (!user) return setNotifications([]);
    try {
      setNotifications(await fetchNotifications());
    } catch {
      /* las notificaciones no son críticas: se reintenta en el siguiente ciclo */
    }
  }, [user]);

  const markAllRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    try {
      await markNotificationsRead();
    } catch (e) {
      notify(friendlyError(e), 'warn');
      void reloadNotifications();
    }
  }, [notify, reloadNotifications]);

  useEffect(() => {
    void reloadSpecialists();
  }, [reloadSpecialists, profile?.isIdentityVerified]);

  useEffect(() => {
    if (!profile) {
      setRequests([]);
      setNotifications([]);
      return;
    }
    const refresh = () => {
      void reloadRequests();
      void reloadNotifications();
    };
    refresh();
    const t = window.setInterval(refresh, 45000);
    return () => window.clearInterval(t);
  }, [profile, reloadRequests, reloadNotifications]);

  useEffect(() => {
    // No tocar la URL mientras Supabase procesa el ?code= del enlace del correo.
    if (loading && /[?&]code=/.test(window.location.search)) return;
    const target = currentView === 'profile' && selectedId ? `#/profile/${encodeURIComponent(selectedId)}` : `#/${currentView}`;
    if (window.location.hash !== target) window.history.pushState(null, '', target);
  }, [currentView, selectedId, loading]);

  useEffect(() => {
    const onPop = () => {
      const { view, id } = readHash();
      setCurrentView(view);
      if (id) setSelectedId(id);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const go = useCallback((view: AppView) => {
    setCurrentView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const navigate = useCallback(
    (view: AppView) => {
      if (PROTECTED.includes(view) && !user) {
        setAfterAuth(view);
        setAuthMode('login');
        return go('auth');
      }
      if (view === 'admin' && profile && profile.role !== 'admin') return go('dashboard');
      go(view);
    },
    [user, profile, go]
  );

  // Tras iniciar sesión, llevar al usuario a su destino según rol.
  useEffect(() => {
    if (currentView !== 'auth' || !profile) return;
    const allowed = (v: AppView) =>
      v === 'onboarding' ? profile.role === 'specialist' : v === 'admin' ? profile.role === 'admin' : v === 'dashboard' ? profile.role !== 'admin' : true;
    const target: AppView =
      afterAuth && allowed(afterAuth)
        ? afterAuth
        : profile.role === 'admin'
          ? 'admin'
          : profile.role === 'specialist' && !profile.isIdentityVerified
            ? 'onboarding'
            : 'dashboard';
    setAfterAuth(null);
    go(target);
  }, [currentView, profile, afterAuth, go]);

  // Si una vista protegida queda sin sesión (cierre de sesión), volver al inicio.
  useEffect(() => {
    if (!loading && !user && PROTECTED.includes(currentView)) go('landing');
  }, [loading, user, currentView, go]);

  const selected = useMemo(() => specialists.find((s) => s.id === selectedId) ?? null, [specialists, selectedId]);

  const openProfile = (s: Specialist) => {
    setSelectedId(s.id);
    go('profile');
  };

  const openRequest = (s: Specialist | null) => {
    if (!user || !profile) {
      setAfterAuth(null);
      setAuthMode('login');
      notify('Inicia sesión o crea una cuenta para solicitar un servicio.', 'warn');
      return go('auth');
    }
    if (profile.role !== 'client') {
      return notify('Solo las cuentas de cliente pueden solicitar servicios.', 'warn');
    }
    setModalTarget(s);
    setRequestModalOpen(true);
  };

  const exploreWith = (trade: TradeCategoryId, city: string, query: string) => {
    setExplorerTrade(trade);
    setExplorerCity(city);
    setExplorerQuery(query);
    go('explorer');
  };

  const handleSignOut = async () => {
    await signOut();
    setRequests([]);
    setNotifications([]);
    go('landing');
    notify('Cerraste sesión.');
  };

  const registerSpecialist = () => {
    setAuthMode('register');
    setAuthRole('specialist');
    setAfterAuth('onboarding');
    go('auth');
  };

  const categories = useMemo(
    () => TRADE_CATEGORIES.map((c) => ({ ...c, specialistsCount: specialists.filter((s) => s.primaryTrade === c.id).length })),
    [specialists]
  );

  const pendingCount = !profile
    ? 0
    : requests.filter((r) => (profile.role === 'specialist' ? r.status === 'requested' : r.status === 'quoted')).length;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {toast && (
        <div role="status" aria-live="polite" className="ol-toast fixed bottom-4 right-4 z-50 max-w-sm bg-[#0F172A] text-white px-4 py-3 rounded-xl shadow-xl flex items-start gap-3">
          {toast.kind === 'ok' ? <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" /> : <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />}
          <p className="text-sm leading-snug">{toast.msg}</p>
        </div>
      )}

      <Navbar
        currentView={currentView}
        profile={profile}
        pendingRequestsCount={pendingCount}
        onNavigate={navigate}
        onLogin={() => {
          setAuthMode('login');
          setAfterAuth(null);
          go('auth');
        }}
        onRegisterSpecialist={registerSpecialist}
        onOpenQuickRequest={() => openRequest(null)}
        onSignOut={() => void handleSignOut()}
        notifications={notifications}
        onMarkNotificationsRead={() => void markAllRead()}
      />

      {profileError && user && !profile && (
        <div role="alert" className="bg-red-50 text-[#B91C1C] text-sm px-4 py-3 text-center">{profileError}</div>
      )}
      {specialistsError && (
        <div role="alert" className="bg-amber-50 text-amber-900 text-sm px-4 py-3 text-center">
          No pudimos cargar el directorio: {specialistsError}{' '}
          <button className="underline font-semibold" onClick={() => void reloadSpecialists()}>Reintentar</button>
        </div>
      )}

      <main className="flex-1">
        {recovery && (
          <ResetPasswordView
            onDone={() => {
              notify('Contraseña actualizada.');
              go('dashboard');
            }}
          />
        )}
        {!recovery && currentView === 'landing' && (
          <LandingView
            categories={categories}
            specialists={specialists}
            loading={specialistsLoading}
            onExploreWithFilters={exploreWith}
            onSelectSpecialist={openProfile}
            onRequestService={openRequest}
            onRegisterSpecialist={registerSpecialist}
          />
        )}
        {!recovery && currentView === 'explorer' && (
          <ExplorerView
            categories={categories}
            specialists={specialists}
            loading={specialistsLoading}
            initialTrade={explorerTrade}
            initialCity={explorerCity}
            initialQuery={explorerQuery}
            onSelectSpecialist={openProfile}
            onRequestService={openRequest}
          />
        )}
        {!recovery && currentView === 'profile' && selected && (
          <ProfileView specialist={selected} allSpecialists={specialists} onSelectSpecialist={openProfile} onRequestService={openRequest} onBackToExplorer={() => go('explorer')} />
        )}
        {!recovery && currentView === 'profile' && !selected && (
          <div className="max-w-xl mx-auto px-4 py-20 text-center">
            <p className="text-slate-600">Ese perfil ya no está disponible.</p>
            <button className="mt-4 font-semibold text-[#E0212D] hover:underline" onClick={() => go('explorer')}>Volver a explorar</button>
          </div>
        )}
        {!recovery && currentView === 'auth' && (
          <AuthView
            key={`${authMode}-${authRole}`}
            initialMode={authMode}
            initialRole={authRole}
            onAuthenticated={() => {
              void refreshProfile();
            }}
          />
        )}
        {!recovery && currentView === 'onboarding' && profile && (
          <OnboardingView
            profile={profile}
            categories={TRADE_CATEGORIES}
            onNavigate={navigate}
            onNotify={notify}
            onProfileChanged={() => {
              void refreshProfile();
              void reloadSpecialists();
            }}
          />
        )}
        {!recovery && currentView === 'dashboard' && profile && profile.role !== 'admin' && (
          <DashboardView
            profile={profile}
            requests={requests}
            specialists={specialists}
            notifications={notifications}
            onRefresh={async () => {
              await reloadRequests();
              await reloadSpecialists();
            }}
            onNotify={notify}
            onNavigate={navigate}
            onOpenNewRequest={() => openRequest(null)}
            onViewSpecialist={openProfile}
          />
        )}
        {!recovery && currentView === 'admin' && profile?.role === 'admin' && <AdminView onNotify={notify} />}
        {!recovery && currentView === 'security' && <SecurityView />}
        {PROTECTED.includes(currentView) && user && !profile && !profileError && (
          <p className="text-center py-24 text-slate-500">Cargando tu cuenta…</p>
        )}
      </main>

      {profile && (
        <ServiceRequestModal
          isOpen={requestModalOpen}
          userId={profile.id}
          onClose={() => setRequestModalOpen(false)}
          selectedSpecialist={modalTarget}
          allSpecialists={specialists}
          onCreated={(folio, name) => {
            setRequestModalOpen(false);
            void reloadRequests();
            go('dashboard');
            notify(`Solicitud ${folio} enviada a ${name}.`);
          }}
        />
      )}

      <Footer onNavigate={navigate} />
    </div>
  );
}

export default App;
