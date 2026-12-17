import React, { useState } from 'react';
import { Check, Copy, MapPin, Plus } from 'lucide-react';
import {
  ComputedRouteState,
  DayPlanMeta,
  RoadTrip,
  SCENIC_CATEGORIES,
  ScenicCategory,
  TripStop,
} from '../types/trip';
import {
  formatDateForDay,
  formatDistance,
  formatDuration,
  formatStayMinutes,
  getDayColor,
} from '../utils/formatters';

interface DayNotesViewProps {
  trip: RoadTrip;
  routeState: ComputedRouteState;
  onUpdateStartDate: (startDate: string) => void;
  onUpdateDayMeta: (day: number, patch: Partial<DayPlanMeta>) => void;
  onUpdateStop: (stopId: string, patch: Partial<TripStop>) => void;
  onFocusStop: (stopId: string) => void;
  onAddDay: () => void;
}

export const DayNotesView: React.FC<DayNotesViewProps> = ({
  trip,
  routeState,
  onUpdateStartDate,
  onUpdateDayMeta,
  onUpdateStop,
  onFocusStop,
  onAddDay,
}) => {
  const [copied, setCopied] = useState(false);

  const days = Array.from({ length: trip.dayCount }, (_, i) => i + 1);

  const getDayDrivingMetrics = (day: number) => {
    let durationMillis = 0;
    let distanceMeters = 0;
    trip.stops.forEach((_, idx) => {
      const nextStop = trip.stops[idx + 1];
      const leg = routeState.legs[idx];
      if (leg && nextStop && nextStop.day === day) {
        durationMillis += leg.durationMillis;
        distanceMeters += leg.distanceMeters;
      }
    });
    return { durationMillis, distanceMeters };
  };

  const handleCopyFieldNotes = async () => {
    const lines: string[] = [
      `${trip.title}`,
      `Total: ${formatDuration(routeState.totalDurationMillis)} · ${formatDistance(routeState.totalDistanceMeters, trip.unitSystem)} · ${trip.stops.length} stops`,
      '',
    ];

    days.forEach((day) => {
      const meta = trip.dayMeta[day];
      const dateLabel = formatDateForDay(trip.startDate, day);
      const dayStops = trip.stops.filter((s) => s.day === day);
      const { durationMillis, distanceMeters } = getDayDrivingMetrics(day);

      lines.push(
        `DAY ${day}${dateLabel ? ` (${dateLabel})` : ''}${meta?.title ? ` — ${meta.title}` : ''}`
      );
      if (durationMillis > 0) {
        lines.push(
          `Driving: ${formatDuration(durationMillis)} · ${formatDistance(distanceMeters, trip.unitSystem)}`
        );
      }
      if (meta?.summary) {
        lines.push(meta.summary);
      }
      dayStops.forEach((stop, idx) => {
        lines.push(
          `  ${idx + 1}. ${stop.name} [${stop.category} · ${formatStayMinutes(stop.stayMinutes)}${stop.bestTime && stop.bestTime !== 'Anytime' ? ` · ${stop.bestTime}` : ''}]`
        );
        if (stop.address) lines.push(`     ${stop.address}`);
        if (stop.note) lines.push(`     Notes: ${stop.note}`);
      });
      lines.push('');
    });

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Could not copy itinerary:', err);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Day-by-Day Scenic Notes
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Organize daily themes, pullout tips, and photo timing by day.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopyFieldNotes()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-teal-700" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-slate-400" />
                Copy Notes
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onAddDay}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Day
          </button>
        </div>
      </div>

      {/* Start Date picker */}
      <div className="flex items-center justify-between gap-3 border-y border-slate-200 py-2.5">
        <label
          htmlFor="trip-start-date"
          className="text-xs font-medium text-slate-600"
        >
          Departure date (optional)
        </label>
        <input
          id="trip-start-date"
          type="date"
          value={trip.startDate}
          onChange={(e) => onUpdateStartDate(e.target.value)}
          className="h-8 rounded-md border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-800 focus:border-teal-700 focus:outline-none"
        />
      </div>

      <div className="space-y-6">
        {days.map((day) => {
          const meta = trip.dayMeta[day] ?? {
            day,
            title: `Day ${day}`,
            summary: '',
          };
          const color = getDayColor(day);
          const dateStr = formatDateForDay(trip.startDate, day);
          const dayStops = trip.stops
            .map((stop, globalIndex) => ({ stop, globalIndex }))
            .filter(({ stop }) => stop.day === day);
          const { durationMillis, distanceMeters } = getDayDrivingMetrics(day);

          return (
            <section
              key={day}
              className="space-y-3 border-b border-slate-200 pb-6 last:border-b-0"
            >
              <div className="flex items-baseline justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="font-display text-sm font-bold"
                    style={{ color: color.hex }}
                  >
                    Day {day}
                  </span>
                  {dateStr && (
                    <>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="text-xs text-slate-500">{dateStr}</span>
                    </>
                  )}
                </div>

                <div className="font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                  {dayStops.length} {dayStops.length === 1 ? 'stop' : 'stops'}
                  {durationMillis > 0 && (
                    <>
                      {' · '}
                      {formatDuration(durationMillis)}
                      {' · '}
                      {formatDistance(distanceMeters, trip.unitSystem)}
                    </>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <input
                  type="text"
                  value={meta.title}
                  onChange={(e) =>
                    onUpdateDayMeta(day, { title: e.target.value })
                  }
                  placeholder={`Day ${day} headline (e.g., Coastline Bridges & Redwoods)`}
                  aria-label={`Day ${day} title`}
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 font-display text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none"
                />

                <textarea
                  rows={2}
                  value={meta.summary}
                  onChange={(e) =>
                    onUpdateDayMeta(day, { summary: e.target.value })
                  }
                  placeholder="Daily pacing notes, lodging check-in time, or fuel reminders..."
                  aria-label={`Day ${day} overview notes`}
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-700 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none"
                />
              </div>

              {dayStops.length === 0 ? (
                <p className="py-2 text-xs italic text-slate-400">
                  No stops assigned to Day {day} yet.
                </p>
              ) : (
                <div className="space-y-3 pt-1">
                  {dayStops.map(({ stop, globalIndex }) => (
                    <div
                      key={stop.id}
                      className="rounded-lg border border-slate-200 bg-white p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onFocusStop(stop.id)}
                          className="flex min-w-0 items-start gap-2.5 text-left group"
                        >
                          <span
                            className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-semibold text-white"
                            style={{ backgroundColor: color.hex }}
                          >
                            {globalIndex + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate font-display text-sm font-semibold text-slate-900 group-hover:text-teal-800">
                              {stop.name}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                              <span>{stop.category}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-[11px] tabular-nums">
                                {formatStayMinutes(stop.stayMinutes)}
                              </span>
                              {stop.bestTime && stop.bestTime !== 'Anytime' && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{stop.bestTime}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => onFocusStop(stop.id)}
                          aria-label={`Show ${stop.name} on map`}
                          className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0"
                        >
                          <MapPin className="h-3.5 w-3.5" />
                          Locate
                        </button>
                      </div>

                      <div className="mt-2.5 flex items-center gap-2">
                        <select
                          aria-label={`Category for ${stop.name}`}
                          value={stop.category}
                          onChange={(e) =>
                            onUpdateStop(stop.id, {
                              category: e.target.value as ScenicCategory,
                            })
                          }
                          className="h-7 rounded border border-slate-200 bg-slate-50 px-2 text-xs text-slate-700 focus:border-teal-700 focus:outline-none"
                        >
                          {SCENIC_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>

                      <textarea
                        rows={3}
                        value={stop.note}
                        onChange={(e) =>
                          onUpdateStop(stop.id, { note: e.target.value })
                        }
                        placeholder="Add scenic overlook directions, parking notes, or must-see details..."
                        aria-label={`Scenic notes for ${stop.name}`}
                        className="mt-2 w-full rounded-md border border-slate-200 bg-slate-50/40 px-2.5 py-2 text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-teal-700 focus:bg-white focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
};
