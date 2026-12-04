import React, { useState, useMemo } from 'react';
import { Search, MapPin, BadgeCheck, Clock, Zap, RotateCcw, SearchX } from 'lucide-react';
import { Specialist, TradeCategory, TradeCategoryId } from '../types/oficiolink';
import { TradeIcon } from '../components/TradeIcon';
import { TradeCover } from '../components/TradeCover';
import { Avatar, Badge, Button, Card, Container, PageHeader, Rating, SafeImage, formatMXN } from '../components/ui';

interface ExplorerViewProps {
  categories: TradeCategory[];
  specialists: Specialist[];
  initialTrade: TradeCategoryId;
  initialCity: string;
  initialQuery: string;
  loading: boolean;
  onSelectSpecialist: (specialist: Specialist) => void;
  onRequestService: (specialist: Specialist) => void;
}

const CITIES = ['CDMX', 'Guadalajara', 'Monterrey', 'Puebla', 'Querétaro'];

export const ExplorerView: React.FC<ExplorerViewProps> = ({
  categories,
  specialists,
  initialTrade,
  initialCity,
  initialQuery,
  loading,
  onSelectSpecialist,
  onRequestService,
}) => {
  const [trade, setTrade] = useState<TradeCategoryId>(initialTrade);
  const [city, setCity] = useState(initialCity);
  const [query, setQuery] = useState(initialQuery);
  const [minRating, setMinRating] = useState(0);
  const [onlyVerified, setOnlyVerified] = useState(true);
  const [only247, setOnly247] = useState(false);
  const [sortBy, setSortBy] = useState<'rating' | 'jobs' | 'price'>('rating');

  const reset = () => {
    setTrade('todos');
    setCity('Todas');
    setQuery('');
    setMinRating(0);
    setOnlyVerified(true);
    setOnly247(false);
    setSortBy('rating');
  };

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return specialists
      .filter((sp) => {
        if (trade !== 'todos' && sp.primaryTrade !== trade) return false;
        if (city !== 'Todas' && sp.city !== city) return false;
        if (onlyVerified && !sp.verified) return false;
        if (only247 && !sp.emergency247) return false;
        if (sp.rating < minRating) return false;
        if (q) {
          const hay =
            sp.name.toLowerCase().includes(q) ||
            sp.headline.toLowerCase().includes(q) ||
            sp.secondaryTrades.some((t) => t.toLowerCase().includes(q)) ||
            sp.coverageZones.some((z) => z.toLowerCase().includes(q)) ||
            sp.portfolio.some((p) => p.title.toLowerCase().includes(q));
          if (!hay) return false;
        }
        return true;
      })
      .sort((a, b) =>
        sortBy === 'rating'
          ? b.rating - a.rating
          : sortBy === 'jobs'
            ? b.completedJobs - a.completedJobs
            : a.baseDiagnosticFeeMXN - b.baseDiagnosticFeeMXN
      );
  }, [specialists, trade, city, onlyVerified, only247, minRating, query, sortBy]);

  const sel =
    'h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-800 focus:border-[#FF2E3A] focus:outline-none';

  return (
    <Container className="py-10 ol-fade-up">
      <PageHeader title="Explorar especialistas" subtitle="Compara perfiles verificados, portafolios y reseñas reales." />

      {/* Búsqueda */}
      <div className="relative mb-4">
        <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Busca por falla, oficio o colonia"
          aria-label="Buscar"
          className="w-full h-12 pl-12 pr-4 rounded-xl border border-slate-300 bg-white focus:border-[#FF2E3A] focus:outline-none"
        />
      </div>

      {/* Chips de oficio */}
      <div className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1" role="tablist" aria-label="Oficios">
        {[{ id: 'todos' as TradeCategoryId, shortName: 'Todos', iconName: '' }, ...categories].map((c) => (
          <button
            key={c.id}
            role="tab"
            aria-selected={trade === c.id}
            onClick={() => setTrade(c.id)}
            className={`shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold border transition-colors ${
              trade === c.id
                ? 'bg-[#0F172A] text-white border-[#0F172A]'
                : 'bg-white text-slate-700 border-slate-300 hover:border-slate-400'
            }`}
          >
            {c.iconName && <TradeIcon name={c.iconName} className="w-4 h-4" />}
            {c.shortName}
          </button>
        ))}
      </div>

      {/* Filtros */}
      <div className="mt-4 flex flex-wrap items-center gap-3 p-3 bg-white rounded-xl border border-slate-200">
        <select className={sel} value={city} onChange={(e) => setCity(e.target.value)} aria-label="Ciudad">
          <option value="Todas">Todas las ciudades</option>
          {CITIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select className={sel} value={minRating} onChange={(e) => setMinRating(Number(e.target.value))} aria-label="Calificación mínima">
          <option value={0}>Cualquier calificación</option>
          <option value={4.9}>4.9 o más</option>
          <option value={4.95}>4.95 o más</option>
        </select>
        <select className={sel} value={sortBy} onChange={(e) => setSortBy(e.target.value as 'rating' | 'jobs' | 'price')} aria-label="Ordenar">
          <option value="rating">Mejor calificados</option>
          <option value="jobs">Más trabajos</option>
          <option value="price">Menor costo de visita</option>
        </select>
        <label className="inline-flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={onlyVerified} onChange={(e) => setOnlyVerified(e.target.checked)} className="w-4 h-4 accent-[#FF2E3A]" />
          Solo verificados
        </label>
        <label className="inline-flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={only247} onChange={(e) => setOnly247(e.target.checked)} className="w-4 h-4 accent-[#FF2E3A]" />
          Urgencias 24/7
        </label>
        <button onClick={reset} className="ml-auto inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900">
          <RotateCcw className="w-4 h-4" /> Limpiar
        </button>
      </div>

      <p className="mt-6 mb-4 text-sm text-slate-600">
        <strong className="text-slate-900">{results.length}</strong>{' '}
        {results.length === 1 ? 'especialista encontrado' : 'especialistas encontrados'}
      </p>

      {loading ? (
        <p className="text-slate-500 py-12 text-center">Cargando especialistas…</p>
      ) : results.length === 0 ? (
        <Card className="p-12 text-center">
          <SearchX className="w-10 h-10 text-slate-400 mx-auto" />
          <h3 className="font-display font-bold text-xl text-slate-900 mt-4">Sin resultados</h3>
          <p className="text-slate-600 mt-2">{specialists.length === 0 ? 'Aún no hay especialistas verificados en el directorio.' : 'Prueba quitando algún filtro o buscando otra palabra.'}</p>
          <Button className="mt-6" onClick={reset}>Limpiar filtros</Button>
        </Card>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-6">
          {results.map((sp) => {
            const cover = sp.portfolio[0];
            return (
              <Card key={sp.id} className="overflow-hidden flex flex-col hover:shadow-md transition-shadow">
                <button onClick={() => onSelectSpecialist(sp)} className="block text-left" aria-label={`Ver perfil de ${sp.name}`}>
                  <SafeImage
                    src={cover?.afterImage}
                    alt={cover?.title ?? sp.name}
                    className="w-full h-40"
                    fallback={<TradeCover trade={sp.primaryTrade} title={cover?.title} className="w-full h-40" />}
                  />
                </button>
                <div className="p-5 flex flex-col flex-1">
                  <div className="flex items-start gap-3">
                    <Avatar src={sp.avatar} name={sp.name} className="w-12 h-12" />
                    <div className="min-w-0">
                      <h3 className="font-display font-bold text-slate-900 leading-tight">{sp.name}</h3>
                      <p className="text-sm text-slate-500 mt-0.5">{sp.primaryTradeLabel}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-4 text-sm text-slate-600">
                    {sp.reviewsCount > 0 ? <Rating value={sp.rating} count={sp.reviewsCount} /> : <span className="text-slate-500">Nuevo</span>}
                    <span className="inline-flex items-center gap-1"><MapPin className="w-4 h-4" />{sp.city}</span>
                    <span className="inline-flex items-center gap-1"><Clock className="w-4 h-4" />{sp.responseTime}</span>
                  </div>
                  <div className="flex flex-wrap gap-2 mt-3">
                    {sp.verified && <Badge tone="green"><BadgeCheck className="w-3.5 h-3.5" />Verificado</Badge>}
                    {sp.emergency247 && <Badge tone="amber"><Zap className="w-3.5 h-3.5" />24/7</Badge>}
                    <Badge>{sp.completedJobs} trabajos</Badge>
                  </div>
                  <p className="mt-4 text-sm text-slate-500">
                    Visita desde <strong className="text-slate-900">{formatMXN(sp.baseDiagnosticFeeMXN)}</strong>
                  </p>
                  <div className="mt-auto pt-4 grid grid-cols-2 gap-2">
                    <Button variant="secondary" onClick={() => onSelectSpecialist(sp)}>Ver perfil</Button>
                    <Button onClick={() => onRequestService(sp)}>Solicitar</Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </Container>
  );
};
