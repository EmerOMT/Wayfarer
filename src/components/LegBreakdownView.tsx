import React from 'react';
import { AlertTriangle, Route } from 'lucide-react';
import { ComputedRouteState, RoadTrip } from '../types/trip';
import {
  formatDistance,
  formatDuration,
  getDayColor,
} from '../utils/formatters';

interface LegBreakdownViewProps {
  trip: RoadTrip;
  routeState: ComputedRouteState;
  highlightedLegIndex: number | null;
  onHoverLeg: (legIndex: number | null) => void;
  onFocusLeg: (legIndex: number) => void;
}

const LONG_DRIVE_THRESHOLD_MS = 5 * 60 * 60 * 1000; // 5 hours

export const LegBreakdownView: React.FC<LegBreakdownViewProps> = ({
  trip,
  routeState,
  highlightedLegIndex,
  onHoverLeg,
  onFocusLeg,
}) => {
  if (trip.stops.length < 2) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6 text-center">
        <Route className="mx-auto h-5 w-5 text-slate-400" aria-hidden="true" />
        <h2 className="mt-2 font-display text-sm font-semibold text-slate-900">
          Add at least two stops
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">
          Once your itinerary has two or more stops, every leg&apos;s driving
          duration, mileage, and daily driving pace will appear here.
        </p>
      </div>
    );
  }

  let runningDuration = 0;
  let runningDistance = 0;

  // Compute day-by-day driving load
  const dayTotals: Array<{
    day: number;
    title: string;
    legCount: number;
    durationMillis: number;
    distanceMeters: number;
  }> = [];

  for (let d = 1; d <= trip.dayCount; d++) {
    let dur = 0;
    let dist = 0;
    let legCount = 0;
    routeState.legs.forEach((leg, idx) => {
      const arrivalStop = trip.stops[idx + 1];
      if (arrivalStop && arrivalStop.day === d) {
        dur += leg.durationMillis;
        dist += leg.distanceMeters;
        legCount += 1;
      }
    });
    dayTotals.push({
      day: d,
      title: trip.dayMeta[d]?.title || `Day ${d}`,
      legCount,
      durationMillis: dur,
      distanceMeters: dist,
    });
  }

  const maxDayDuration = Math.max(
    1,
    ...dayTotals.map((d) => d.durationMillis)
  );

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h2 className="font-display text-sm font-semibold text-slate-900">
          Drive-Time Leg Breakdown
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Click any leg to highlight and frame that highway stretch on the map.
        </p>
      </div>

      {/* Precision Leg Table */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-500">
              <th className="px-3 py-2.5">Leg</th>
              <th className="px-2 py-2.5 text-right">Drive</th>
              <th className="px-2 py-2.5 text-right">Dist</th>
              <th className="px-3 py-2.5 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {routeState.legs.map((leg, idx) => {
              const fromStop = trip.stops[idx];
              const toStop = trip.stops[idx + 1];
              runningDuration += leg.durationMillis;
              runningDistance += leg.distanceMeters;
              const isHighlighted = highlightedLegIndex === leg.legIndex;
              const toColor = getDayColor(toStop?.day ?? 1);

              return (
                <tr
                  key={`${leg.fromStopId}_${leg.toStopId}_${idx}`}
                  onMouseEnter={() => onHoverLeg(leg.legIndex)}
                  onMouseLeave={() => onHoverLeg(null)}
                  onClick={() => onFocusLeg(leg.legIndex)}
                  className={`cursor-pointer transition-colors ${
                    isHighlighted ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-1.5 font-medium text-slate-900">
                      <span className="font-mono text-[11px] text-slate-400">
                        {idx + 1}→{idx + 2}
                      </span>
                      <span className="truncate max-w-[165px]">
                        {fromStop?.name ?? 'Origin'}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                      <span
                        className="font-medium"
                        style={{ color: toColor.hex }}
                      >
                        Day {toStop?.day ?? 1}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate max-w-[155px]">
                        to {toStop?.name ?? 'Destination'}
                      </span>
                    </div>
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono font-medium tabular-nums text-slate-900 whitespace-nowrap">
                    {formatDuration(leg.durationMillis)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                    {formatDistance(leg.distanceMeters, trip.unitSystem)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                    {formatDuration(runningDuration)}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-slate-200 bg-slate-50 font-medium text-slate-900">
              <td className="px-3 py-2.5">
                All {routeState.legs.length}{' '}
                {routeState.legs.length === 1 ? 'leg' : 'legs'}
              </td>
              <td className="px-2 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                {formatDuration(routeState.totalDurationMillis)}
              </td>
              <td className="px-2 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                {formatDistance(routeState.totalDistanceMeters, trip.unitSystem)}
              </td>
              <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                {formatDistance(runningDistance, trip.unitSystem)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Day-by-Day Driving Pace Breakdown */}
      <div className="space-y-3">
        <h3 className="font-display text-xs font-semibold text-slate-700">
          Daily Driving Pace
        </h3>

        <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {dayTotals.map((dayRow) => {
            const color = getDayColor(dayRow.day);
            const widthPct = Math.round(
              (dayRow.durationMillis / maxDayDuration) * 100
            );
            const isLongDrive = dayRow.durationMillis > LONG_DRIVE_THRESHOLD_MS;

            return (
              <div key={dayRow.day} className="p-3">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="min-w-0">
                    <span
                      className="font-display text-xs font-semibold"
                      style={{ color: color.hex }}
                    >
                      Day {dayRow.day}
                    </span>
                    <span className="ml-2 truncate text-xs text-slate-600">
                      {dayRow.title}
                    </span>
                  </div>
                  <div className="shrink-0 font-mono text-xs tabular-nums text-slate-800 whitespace-nowrap">
                    {formatDuration(dayRow.durationMillis)}
                    <span className="text-slate-400"> · </span>
                    {formatDistance(dayRow.distanceMeters, trip.unitSystem)}
                  </div>
                </div>

                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full transition-all duration-200"
                    style={{
                      width: `${dayRow.durationMillis > 0 ? Math.max(6, widthPct) : 0}%`,
                      backgroundColor: isLongDrive ? '#D97706' : color.hex,
                    }}
                  />
                </div>

                {isLongDrive && (
                  <div className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium text-amber-800">
                    <AlertTriangle className="h-3 w-3 shrink-0" />
                    Long drive day — consider splitting a stop onto the next day.
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
