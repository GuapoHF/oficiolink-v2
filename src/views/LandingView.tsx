import React, { useState } from 'react';
import { Search, ShieldCheck, MapPin, ArrowRight, Camera, FileCheck2, MessageSquareQuote, BadgeCheck } from 'lucide-react';
import { Specialist, TradeCategory, TradeCategoryId } from '../types/oficiolink';
import { TradeIcon } from '../components/TradeIcon';
import { Avatar, Badge, Button, Card, Container, Rating, formatMXN } from '../components/ui';

interface LandingViewProps {
  categories: TradeCategory[];
  specialists: Specialist[];
  onExploreWithFilters: (trade: TradeCategoryId, city: string, query: string) => void;
  onSelectSpecialist: (specialist: Specialist) => void;
  onRequestService: (specialist: Specialist) => void;
  onRegisterSpecialist: () => void;
  loading: boolean;
}

const CITIES = ['CDMX', 'Guadalajara', 'Monterrey', 'Puebla', 'Querétaro'];

export const LandingView: React.FC<LandingViewProps> = ({
  categories,
  specialists,
  onExploreWithFilters,
  onSelectSpecialist,
  onRequestService,
  onRegisterSpecialist,
  loading,
}) => {
  const [trade, setTrade] = useState<TradeCategoryId>('todos');
  const [city, setCity] = useState('Todas');
  const [query, setQuery] = useState('');

  const featured = [...specialists].sort((a, b) => b.rating - a.rating).slice(0, 3);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    onExploreWithFilters(trade, city, query.trim());
  };

  const field =
    'w-full h-12 px-4 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-[#FF2E3A] focus:outline-none';

  return (
    <div className="ol-fade-up">
      {/* HERO */}
      <section className="bg-gradient-to-b from-[#DBF6FF] to-[#F8FAFC]">
        <Container className="pt-14 pb-14 sm:pt-20 sm:pb-16 text-center">
          <Badge tone="red" className="mb-6">
            <ShieldCheck className="w-3.5 h-3.5" /> INE y selfie revisados por personas
          </Badge>
          <h1 className="font-display font-extrabold text-4xl sm:text-6xl text-slate-900 max-w-3xl mx-auto leading-[1.1]">
            Encuentra al especialista técnico <span className="text-[#FF2E3A]">que sí cumple</span>
          </h1>
          <p className="mt-6 text-lg text-slate-600 max-w-2xl mx-auto">
            Electricistas, plomeros, carpinteros y más. Revisa su trabajo real con fotos de antes y después y
            contrata con confianza.
          </p>

          <form
            onSubmit={submit}
            className="mt-10 bg-white rounded-2xl shadow-lg border border-slate-200 p-3 grid gap-3 md:grid-cols-[1.4fr_1fr_1fr_auto] max-w-4xl mx-auto text-left"
          >
            <label className="relative block">
              <span className="sr-only">¿Qué necesitas?</span>
              <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                className={`${field} pl-11`}
                placeholder="¿Qué necesitas? Ej. fuga de agua"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <label className="block">
              <span className="sr-only">Oficio</span>
              <select className={field} value={trade} onChange={(e) => setTrade(e.target.value as TradeCategoryId)}>
                <option value="todos">Todos los oficios</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.shortName}
                  </option>
                ))}
              </select>
            </label>
            <label className="relative block">
              <span className="sr-only">Ciudad</span>
              <MapPin className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select className={`${field} pl-10`} value={city} onChange={(e) => setCity(e.target.value)}>
                <option value="Todas">Todo México</option>
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <Button type="submit" size="lg" className="h-12">
              Buscar
            </Button>
          </form>

          <div className="mt-8 flex flex-wrap justify-center gap-x-8 gap-y-2 text-sm text-slate-600">
            <span><strong className="text-slate-900">{specialists.length}</strong> especialistas verificados</span>
            {specialists.some((s) => s.reviewsCount > 0) && (
              <span><strong className="text-slate-900">{(specialists.filter((s) => s.reviewsCount > 0).reduce((a, s) => a + s.rating, 0) / specialists.filter((s) => s.reviewsCount > 0).length).toFixed(1)}</strong> calificación promedio</span>
            )}
            <span>Reseñas solo de servicios reales</span>
          </div>
        </Container>
      </section>

      {/* CATEGORÍAS */}
      <section className="py-16">
        <Container>
          <div className="flex items-end justify-between mb-8">
            <div>
              <h2 className="font-display font-extrabold text-3xl text-slate-900">Explora por oficio</h2>
              <p className="text-slate-600 mt-2">Elige el tipo de trabajo que necesitas.</p>
            </div>
            <button
              onClick={() => onExploreWithFilters('todos', 'Todas', '')}
              className="hidden sm:inline-flex items-center gap-1 text-sm font-semibold text-[#FF2E3A] hover:underline"
            >
              Ver todos <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {categories.map((c) => (
              <button
                key={c.id}
                onClick={() => onExploreWithFilters(c.id, 'Todas', '')}
                className="group text-left bg-white rounded-2xl border border-slate-200 p-5 hover:border-[#FF2E3A] hover:shadow-md transition-all"
              >
                <span className="w-11 h-11 rounded-xl bg-[#DBF6FF] text-sky-800 flex items-center justify-center group-hover:bg-[#FF2E3A] group-hover:text-white transition-colors">
                  <TradeIcon name={c.iconName} className="w-5 h-5" />
                </span>
                <h3 className="font-display font-bold text-slate-900 mt-4">{c.shortName}</h3>
                <p className="text-sm text-slate-500 mt-1">{c.specialistsCount > 0 ? `${c.specialistsCount} ${c.specialistsCount === 1 ? 'especialista' : 'especialistas'}` : 'Próximamente'}</p>
              </button>
            ))}
          </div>
        </Container>
      </section>

      {/* DESTACADOS */}
      <section className="pb-16">
        <Container>
          <h2 className="font-display font-extrabold text-3xl text-slate-900">Especialistas mejor calificados</h2>
          <p className="text-slate-600 mt-2 mb-8">Perfiles con identidad verificada y trabajos comprobables.</p>
          {loading && <p className="text-slate-500">Cargando especialistas…</p>}
          {!loading && featured.length === 0 && (
            <Card className="p-10 text-center">
              <p className="font-display font-bold text-lg text-slate-900">Estamos verificando a los primeros especialistas</p>
              <p className="text-slate-600 mt-2">¿Eres especialista técnico? Sé de los primeros en tener tu perfil verificado.</p>
              <Button className="mt-5" onClick={onRegisterSpecialist}>Crear mi perfil</Button>
            </Card>
          )}
          <div className="grid md:grid-cols-3 gap-6">
            {featured.map((sp) => (
              <Card key={sp.id} className="p-6 flex flex-col">
                <div className="flex items-center gap-4">
                  <Avatar src={sp.avatar} name={sp.name} className="w-16 h-16 text-xl" />
                  <div className="min-w-0">
                    <h3 className="font-display font-bold text-slate-900 leading-tight">{sp.name}</h3>
                    <p className="text-sm text-slate-500 mt-0.5">{sp.primaryTradeLabel} · {sp.city}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 mt-4">
                  {sp.reviewsCount > 0 ? <Rating value={sp.rating} count={sp.reviewsCount} /> : <span className="text-sm text-slate-500">Nuevo en OficioLink</span>}
                  {sp.verified && (
                    <Badge tone="green">
                      <BadgeCheck className="w-3.5 h-3.5" /> Verificado
                    </Badge>
                  )}
                </div>
                <p className="text-sm text-slate-600 mt-4 line-clamp-2">{sp.headline}</p>
                <p className="mt-4 text-sm text-slate-500">
                  Visita desde <strong className="text-slate-900">{formatMXN(sp.baseDiagnosticFeeMXN)}</strong>
                </p>
                <div className="mt-auto pt-5 grid grid-cols-2 gap-2">
                  <Button variant="secondary" onClick={() => onSelectSpecialist(sp)}>
                    Ver perfil
                  </Button>
                  <Button onClick={() => onRequestService(sp)}>Solicitar</Button>
                </div>
              </Card>
            ))}
          </div>
        </Container>
      </section>

      {/* CÓMO FUNCIONA */}
      <section className="py-16 bg-white border-y border-slate-200">
        <Container>
          <h2 className="font-display font-extrabold text-3xl text-slate-900 text-center">Cómo funciona</h2>
          <div className="grid md:grid-cols-3 gap-10 mt-12">
            {[
              { icon: <Camera className="w-6 h-6" />, t: 'Revisa su trabajo', d: 'Portafolio con fotos de antes y después de proyectos reales.' },
              { icon: <FileCheck2 className="w-6 h-6" />, t: 'Pide tu cotización', d: 'Describe el problema y recibe un presupuesto formal con garantía.' },
              { icon: <MessageSquareQuote className="w-6 h-6" />, t: 'Califica el servicio', d: 'Solo quien contrató puede dejar una reseña verificada.' },
            ].map((s, i) => (
              <div key={s.t} className="text-center">
                <span className="mx-auto w-14 h-14 rounded-2xl bg-[#DBF6FF] text-sky-800 flex items-center justify-center">
                  {s.icon}
                </span>
                <p className="text-xs font-bold text-[#FF2E3A] mt-4">PASO {i + 1}</p>
                <h3 className="font-display font-bold text-lg text-slate-900 mt-1">{s.t}</h3>
                <p className="text-slate-600 mt-2 max-w-xs mx-auto">{s.d}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* CTA ESPECIALISTA */}
      <section className="py-16">
        <Container>
          <div className="rounded-3xl bg-[#0F172A] text-white p-8 sm:p-12 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="max-w-xl">
              <h2 className="font-display font-extrabold text-3xl">¿Eres especialista técnico?</h2>
              <p className="text-slate-300 mt-3">
                Verifica tu identidad, publica tu portafolio y convierte cada trabajo terminado en tu mejor carta de
                presentación.
              </p>
            </div>
            <Button size="lg" onClick={onRegisterSpecialist} className="shrink-0">
              Crear mi perfil verificado <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </Container>
      </section>
    </div>
  );
};
