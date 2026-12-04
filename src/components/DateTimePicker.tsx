import React, { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Clock } from 'lucide-react';

interface DateTimePickerProps {
  /** Fecha y hora elegidas (ISO) o null */
  value: string | null;
  onChange: (iso: string | null) => void;
}

const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const pad = (n: number) => String(n).padStart(2, '0');

const SLOTS: { label: string; times: string[] }[] = [
  { label: 'Mañana', times: ['07:00', '07:30', '08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30'] },
  { label: 'Tarde', times: ['12:00', '12:30', '13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30', '17:00', '17:30', '18:00', '18:30'] },
  { label: 'Noche', times: ['19:00', '19:30', '20:00', '20:30', '21:00', '21:30'] },
];

function format12(time: string): string {
  const [h, m] = time.split(':').map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${pad(m)} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}

/** Reloj analógico que refleja la hora elegida. */
const AnalogClock: React.FC<{ time: string | null }> = ({ time }) => {
  const [h, m] = (time ?? '12:00').split(':').map(Number);
  const hourDeg = ((h % 12) + m / 60) * 30;
  const minDeg = m * 6;
  return (
    <svg viewBox="0 0 64 64" className="w-14 h-14 shrink-0" role="img" aria-label={time ? `Reloj: ${format12(time)}` : 'Reloj sin hora elegida'}>
      <circle cx="32" cy="32" r="29" fill="white" stroke="#CBD5E1" strokeWidth="2" />
      {Array.from({ length: 12 }, (_, i) => (
        <line key={i} x1="32" y1="6" x2="32" y2={i % 3 === 0 ? 11 : 9} stroke="#94A3B8" strokeWidth={i % 3 === 0 ? 2 : 1} transform={`rotate(${i * 30} 32 32)`} />
      ))}
      <g opacity={time ? 1 : 0.25}>
        <line x1="32" y1="32" x2="32" y2="17" stroke="#0F172A" strokeWidth="3" strokeLinecap="round" transform={`rotate(${hourDeg} 32 32)`} />
        <line x1="32" y1="32" x2="32" y2="10" stroke="#FF2E3A" strokeWidth="2" strokeLinecap="round" transform={`rotate(${minDeg} 32 32)`} />
      </g>
      <circle cx="32" cy="32" r="2.5" fill="#0F172A" />
    </svg>
  );
};

export const DateTimePicker: React.FC<DateTimePickerProps> = ({ value, onChange }) => {
  const today = useMemo(() => startOfDay(new Date()), []);
  const maxDay = useMemo(() => new Date(today.getFullYear() + 1, today.getMonth(), today.getDate() - 1), [today]);

  const initial = value ? new Date(value) : null;
  const [day, setDay] = useState<Date | null>(initial ? startOfDay(initial) : null);
  const [time, setTime] = useState<string | null>(initial ? `${pad(initial.getHours())}:${pad(initial.getMinutes())}` : null);
  const [month, setMonth] = useState<Date>(new Date((initial ?? today).getFullYear(), (initial ?? today).getMonth(), 1));

  const emit = (d: Date | null, t: string | null) => {
    if (!d || !t) return onChange(null);
    const [h, m] = t.split(':').map(Number);
    onChange(new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).toISOString());
  };

  const slotPast = (d: Date | null, t: string) => {
    if (!d || !sameDay(d, new Date())) return false;
    const [h, m] = t.split(':').map(Number);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).getTime() <= Date.now();
  };

  const pickDay = (d: Date) => {
    setDay(d);
    const keep = time && !slotPast(d, time) ? time : null;
    setTime(keep);
    emit(d, keep);
  };

  const pickTime = (t: string) => {
    setTime(t);
    emit(day, t);
  };

  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7; // semana que empieza en lunes
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [
    ...Array.from({ length: offset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1)),
  ];

  const canPrev = month.getFullYear() > today.getFullYear() || month.getMonth() > today.getMonth();
  const canNext = new Date(month.getFullYear(), month.getMonth() + 1, 1) <= maxDay;

  const goTo = (d: Date) => {
    setMonth(new Date(d.getFullYear(), d.getMonth(), 1));
    pickDay(d);
  };

  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const summary =
    day && time
      ? `${new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(day)} · ${format12(time)}`
      : null;

  return (
    <div className="rounded-xl border border-slate-300 bg-white p-4">
      <div className="flex flex-wrap gap-2 mb-3">
        <button type="button" onClick={() => goTo(today)} className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${day && sameDay(day, today) ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}>Hoy</button>
        <button type="button" onClick={() => goTo(tomorrow)} className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${day && sameDay(day, tomorrow) ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}>Mañana</button>
      </div>

      <div className="grid md:grid-cols-[auto_1fr] gap-5">
        {/* Calendario */}
        <div className="w-full md:w-64" role="group" aria-label="Calendario">
          <div className="flex items-center justify-between mb-2">
            <button type="button" aria-label="Mes anterior" disabled={!canPrev} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-30"><ChevronLeft className="w-4 h-4" /></button>
            <p className="text-sm font-semibold text-slate-900 capitalize inline-flex items-center gap-1.5"><CalendarDays className="w-4 h-4 text-slate-400" />{MONTHS[month.getMonth()]} {month.getFullYear()}</p>
            <button type="button" aria-label="Mes siguiente" disabled={!canNext} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-30"><ChevronRight className="w-4 h-4" /></button>
          </div>
          <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-slate-400 mb-1">
            {WEEKDAYS.map((w, i) => <span key={i}>{w}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {cells.map((d, i) => {
              if (!d) return <span key={`b${i}`} />;
              const disabled = d < today || d > maxDay;
              const selected = !!day && sameDay(d, day);
              const isToday = sameDay(d, today);
              return (
                <button
                  key={d.toISOString()}
                  type="button"
                  disabled={disabled}
                  aria-pressed={selected}
                  aria-label={new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d)}
                  onClick={() => pickDay(d)}
                  className={`h-9 rounded-lg text-sm font-medium transition-colors ${
                    selected ? 'bg-[#FF2E3A] text-white' : disabled ? 'text-slate-300 cursor-not-allowed' : isToday ? 'border border-[#FF2E3A] text-[#E0212D] hover:bg-red-50' : 'text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  {d.getDate()}
                </button>
              );
            })}
          </div>
        </div>

        {/* Reloj y horarios */}
        <div role="group" aria-label="Horario">
          <div className="flex items-center gap-3 mb-3">
            <AnalogClock time={time} />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-500 inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" />Hora</p>
              <p className="text-lg font-display font-bold text-slate-900">{time ? format12(time) : 'Elige una hora'}</p>
            </div>
          </div>
          {!day ? (
            <p className="text-sm text-slate-500">Primero elige un día en el calendario.</p>
          ) : (
            <div className="space-y-3">
              {SLOTS.map((g) => (
                <div key={g.label}>
                  <p className="text-[11px] font-semibold text-slate-400 mb-1">{g.label.toUpperCase()}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {g.times.map((t) => {
                      const past = slotPast(day, t);
                      return (
                        <button
                          key={t}
                          type="button"
                          disabled={past}
                          aria-pressed={time === t}
                          onClick={() => pickTime(t)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${
                            time === t ? 'bg-[#FF2E3A] text-white border-[#FF2E3A]' : past ? 'text-slate-300 border-slate-100 cursor-not-allowed' : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {format12(t)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <p className={`mt-4 text-sm ${summary ? 'font-semibold text-slate-900' : 'text-slate-500'}`} aria-live="polite">
        {summary ? `Cita sugerida: ${summary}` : 'Elige un día y una hora para la visita.'}
      </p>
    </div>
  );
};
