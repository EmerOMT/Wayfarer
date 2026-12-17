import React from 'react';
import {
  DndContext,
  DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  GripVertical,
  Loader2,
  MapPin,
  NotebookPen,
  Trash2,
} from 'lucide-react';
import { STARTER_TEMPLATES } from '../data/starterTemplates';
import {
  ComputedRouteState,
  DayPlanMeta,
  LegSummary,
  SCENIC_CATEGORIES,
  ScenicCategory,
  StarterTemplate,
  TripStop,
  UnitSystem,
} from '../types/trip';
import {
  formatDateForDay,
  formatDistance,
  formatDuration,
  formatStayMinutes,
  getDayColor,
} from '../utils/formatters';

interface SortableItineraryProps {
  stops: TripStop[];
  dayCount: number;
  dayMeta: Record<number, DayPlanMeta>;
  startDate: string;
  dayFilter: number | 'all';
  unitSystem: UnitSystem;
  routeState: ComputedRouteState;
  activeStopId: string | null;
  expandedStopId: string | null;
  highlightedLegIndex: number | null;
  loadingTemplateId: string | null;
  onReorderStops: (nextStops: TripStop[]) => void;
  onUpdateStop: (stopId: string, patch: Partial<TripStop>) => void;
  onRemoveStop: (stopId: string) => void;
  onFocusStop: (stopId: string) => void;
  onToggleExpandStop: (stopId: string) => void;
  onHoverLeg: (legIndex: number | null) => void;
  onFocusLeg: (legIndex: number) => void;
  onLoadStarterTemplate: (template: StarterTemplate) => void;
}

interface SortableStopRowProps {
  stop: TripStop;
  globalIndex: number;
  dayCount: number;
  isSelected: boolean;
  isExpanded: boolean;
  showDayHeader: boolean;
  dayHeaderTitle: string;
  dayHeaderDate: string | null;
  dayStopCount: number;
  dayDriveMillis: number;
  dayDistanceMeters: number;
  unitSystem: UnitSystem;
  legAfter?: LegSummary;
  routeLoading: boolean;
  isLegHighlighted: boolean;
  onUpdateStop: (stopId: string, patch: Partial<TripStop>) => void;
  onRemoveStop: (stopId: string) => void;
  onFocusStop: (stopId: string) => void;
  onToggleExpandStop: (stopId: string) => void;
  onHoverLeg: (legIndex: number | null) => void;
  onFocusLeg: (legIndex: number) => void;
}

const STAY_OPTIONS = [
  { value: 15, label: '15m quick pullout' },
  { value: 30, label: '30m scenic stop' },
  { value: 45, label: '45m stop' },
  { value: 60, label: '1h visit' },
  { value: 90, label: '1h 30m explore' },
  { value: 120, label: '2h stop' },
  { value: 180, label: '3h half-day' },
  { value: 720, label: 'Overnight stay' },
];

const BEST_TIME_OPTIONS = [
  'Anytime',
  'Sunrise',
  'Morning',
  'Midday',
  'Afternoon',
  'Sunset',
  'Evening',
];

const SortableStopRow: React.FC<SortableStopRowProps> = ({
  stop,
  globalIndex,
  dayCount,
  isSelected,
  isExpanded,
  showDayHeader,
  dayHeaderTitle,
  dayHeaderDate,
  dayStopCount,
  dayDriveMillis,
  dayDistanceMeters,
  unitSystem,
  legAfter,
  routeLoading,
  isLegHighlighted,
  onUpdateStop,
  onRemoveStop,
  onFocusStop,
  onToggleExpandStop,
  onHoverLeg,
  onFocusLeg,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: stop.id });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 40 : undefined,
  };

  const dayColor = getDayColor(stop.day);

  return (
    <div ref={setNodeRef} style={style}>
      {showDayHeader && (
        <div className="mb-2 mt-4 first:mt-0 flex items-baseline justify-between gap-2 border-b border-slate-200 pb-1.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="font-display text-xs font-semibold tracking-tight"
                style={{ color: dayColor.hex }}
              >
                Day {stop.day}
              </span>
              {dayHeaderDate && (
                <>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="text-xs text-slate-500">{dayHeaderDate}</span>
                </>
              )}
            </div>
            {dayHeaderTitle && (
              <p className="truncate text-xs text-slate-600">{dayHeaderTitle}</p>
            )}
          </div>
          <div className="shrink-0 font-mono text-[11px] tabular-nums text-slate-500 whitespace-nowrap">
            {dayStopCount} {dayStopCount === 1 ? 'stop' : 'stops'}
            {dayDriveMillis > 0 && (
              <>
                {' · '}
                {formatDuration(dayDriveMillis)}
                {' · '}
                {formatDistance(dayDistanceMeters, unitSystem)}
              </>
            )}
          </div>
        </div>
      )}

      <div
        className={`group rounded-lg border bg-white transition-colors ${
          isDragging
            ? 'border-teal-700 shadow-lg opacity-95'
            : isSelected
            ? 'border-slate-900 bg-slate-50/40'
            : 'border-slate-200 hover:border-slate-300'
        }`}
      >
        <div className="flex items-start gap-2.5 p-3">
          {/* Drag Handle */}
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`Drag to reorder ${stop.name}`}
            className="mt-0.5 flex h-7 w-5 shrink-0 cursor-grab items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
          >
            <GripVertical className="h-4 w-4" />
          </button>

          {/* Stop Sequence Circle */}
          <button
            type="button"
            onClick={() => onFocusStop(stop.id)}
            title="Focus stop on map"
            className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-xs font-semibold text-white transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-1"
            style={{ backgroundColor: dayColor.hex }}
          >
            {globalIndex + 1}
          </button>

          {/* Primary Content */}
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <button
                type="button"
                onClick={() => onFocusStop(stop.id)}
                className="min-w-0 text-left focus-visible:outline-none"
              >
                <div className="truncate font-display text-sm font-semibold text-slate-900 group-hover:text-teal-900">
                  {stop.name}
                </div>
                {stop.address && (
                  <div className="mt-0.5 truncate text-xs text-slate-500">
                    {stop.address}
                  </div>
                )}
              </button>

              {/* Inline Day selector & actions */}
              <div className="flex shrink-0 items-center gap-1">
                <select
                  aria-label={`Assign day for ${stop.name}`}
                  value={stop.day}
                  onChange={(e) =>
                    onUpdateStop(stop.id, { day: Number(e.target.value) })
                  }
                  className="h-7 rounded border border-slate-200 bg-white px-1.5 text-[11px] font-medium text-slate-700 hover:border-slate-300 focus:border-teal-700 focus:outline-none"
                >
                  {Array.from({ length: dayCount }, (_, i) => i + 1).map((d) => (
                    <option key={d} value={d}>
                      Day {d}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => onRemoveStop(stop.id)}
                  aria-label={`Remove ${stop.name}`}
                  className="flex h-7 w-7 items-center justify-center rounded text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Clean unboxed metadata row */}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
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

              <button
                type="button"
                onClick={() => onToggleExpandStop(stop.id)}
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 hover:text-teal-950 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:underline"
              >
                <NotebookPen className="h-3.5 w-3.5" />
                {stop.note ? 'Scenic note' : 'Add note'}
                {isExpanded ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            {/* Collapsed note excerpt */}
            {!isExpanded && stop.note && (
              <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
                {stop.note}
              </p>
            )}
          </div>
        </div>

        {/* Expanded Inline Scenic Stop Notes Editor */}
        {isExpanded && (
          <div className="border-t border-slate-100 bg-slate-50/60 px-3.5 py-3">
            <div className="grid grid-cols-3 gap-2">
              <label className="block">
                <span className="block text-[11px] font-medium text-slate-500">
                  Stop type
                </span>
                <select
                  value={stop.category}
                  onChange={(e) =>
                    onUpdateStop(stop.id, {
                      category: e.target.value as ScenicCategory,
                    })
                  }
                  className="mt-1 h-8 w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-800 focus:border-teal-700 focus:outline-none"
                >
                  {SCENIC_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="block text-[11px] font-medium text-slate-500">
                  Planned stay
                </span>
                <select
                  value={stop.stayMinutes}
                  onChange={(e) =>
                    onUpdateStop(stop.id, {
                      stayMinutes: Number(e.target.value),
                    })
                  }
                  className="mt-1 h-8 w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-800 focus:border-teal-700 focus:outline-none"
                >
                  {STAY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="block text-[11px] font-medium text-slate-500">
                  Best light
                </span>
                <select
                  value={stop.bestTime || 'Anytime'}
                  onChange={(e) =>
                    onUpdateStop(stop.id, { bestTime: e.target.value })
                  }
                  className="mt-1 h-8 w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-800 focus:border-teal-700 focus:outline-none"
                >
                  {BEST_TIME_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="mt-2.5 block">
              <span className="block text-[11px] font-medium text-slate-500">
                Scenic stop notes, turnouts &amp; photo tips
              </span>
              <textarea
                rows={3}
                value={stop.note}
                onChange={(e) =>
                  onUpdateStop(stop.id, { note: e.target.value })
                }
                placeholder="Write parking tips, scenic viewpoints, trailheads, or local food stops..."
                className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
              />
            </label>
          </div>
        )}
      </div>

      {/* Drive-Time Leg Summary Connector between Stop N and Stop N+1 */}
      {(legAfter || routeLoading) && (
        <div className="relative ml-7 flex items-center py-1.5 pl-4">
          <div
            aria-hidden="true"
            className={`absolute bottom-0 left-0 top-0 w-px ${
              isLegHighlighted ? 'bg-blue-600' : 'bg-slate-200'
            }`}
          />
          {legAfter ? (
            <button
              type="button"
              onMouseEnter={() => onHoverLeg(legAfter.legIndex)}
              onMouseLeave={() => onHoverLeg(null)}
              onClick={() => onFocusLeg(legAfter.legIndex)}
              className={`inline-flex items-center gap-2 rounded-md px-2 py-1 text-xs transition-colors whitespace-nowrap ${
                isLegHighlighted
                  ? 'bg-blue-50 text-blue-900'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="font-mono text-[11px] font-medium tabular-nums text-slate-800">
                {formatDuration(legAfter.durationMillis)}
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="font-mono text-[11px] tabular-nums">
                {formatDistance(legAfter.distanceMeters, unitSystem)}
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="text-[11px] text-slate-500">
                Leg {legAfter.legIndex + 1}
              </span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2 py-1 text-[11px] text-slate-400">
              <Loader2 className="h-3 w-3 animate-spin" />
              Updating drive time...
            </span>
          )}
        </div>
      )}
    </div>
  );
};

export const SortableItinerary: React.FC<SortableItineraryProps> = ({
  stops,
  dayCount,
  dayMeta,
  startDate,
  dayFilter,
  unitSystem,
  routeState,
  activeStopId,
  expandedStopId,
  highlightedLegIndex,
  loadingTemplateId,
  onReorderStops,
  onUpdateStop,
  onRemoveStop,
  onFocusStop,
  onToggleExpandStop,
  onHoverLeg,
  onFocusLeg,
  onLoadStarterTemplate,
}) => {
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const visibleEntries = stops
    .map((stop, globalIndex) => ({ stop, globalIndex }))
    .filter(({ stop }) => dayFilter === 'all' || stop.day === dayFilter);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = stops.findIndex((s) => s.id === active.id);
    const newIndex = stops.findIndex((s) => s.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(stops, oldIndex, newIndex);
    // If dragged next to stops of a different day in "All Days" view, adopt the target stop's day
    if (dayFilter === 'all') {
      const targetNeighborDay = stops[newIndex].day;
      const movedStop = reordered[newIndex];
      if (movedStop.day !== targetNeighborDay) {
        reordered[newIndex] = { ...movedStop, day: targetNeighborDay };
      }
    }
    onReorderStops(reordered);
  };

  // Precompute per-day stop counts & driving subtotals
  const dayStats: Record<
    number,
    { count: number; durationMillis: number; distanceMeters: number }
  > = {};
  stops.forEach((stop, idx) => {
    if (!dayStats[stop.day]) {
      dayStats[stop.day] = { count: 0, durationMillis: 0, distanceMeters: 0 };
    }
    dayStats[stop.day].count += 1;
    const outgoingLeg = routeState.legs[idx];
    const nextStop = stops[idx + 1];
    if (outgoingLeg && nextStop) {
      // Attribute a leg to the arrival stop's day (or departure day if same day)
      const targetDay = nextStop.day;
      if (!dayStats[targetDay]) {
        dayStats[targetDay] = { count: 0, durationMillis: 0, distanceMeters: 0 };
      }
      dayStats[targetDay].durationMillis += outgoingLeg.durationMillis;
      dayStats[targetDay].distanceMeters += outgoingLeg.distanceMeters;
    }
  });

  if (stops.length === 0) {
    return (
      <div className="space-y-5 py-2">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex items-start gap-3">
            <Compass
              className="mt-0.5 h-5 w-5 shrink-0 text-teal-800"
              aria-hidden="true"
            />
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Start charting your route
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Search for your first destination above, or click any landmark
                directly on the Google Map to add it to your itinerary. Drag
                stops anytime to reorder legs and recalculate drive times.
              </p>
            </div>
          </div>
        </div>

        <div>
          <h3 className="font-display text-xs font-semibold text-slate-500">
            Load a sample scenic route
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Resolves live locations and drive times via Google Maps Platform.
          </p>

          <div className="mt-2.5 space-y-2">
            {STARTER_TEMPLATES.map((template) => {
              const isBusy = loadingTemplateId === template.id;
              return (
                <button
                  key={template.id}
                  type="button"
                  disabled={loadingTemplateId !== null}
                  onClick={() => onLoadStarterTemplate(template)}
                  className="flex w-full items-start justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5 text-left transition-colors hover:border-teal-700/60 hover:bg-slate-50/70 disabled:opacity-60"
                >
                  <div className="min-w-0">
                    <div className="font-display text-sm font-semibold text-slate-900">
                      {template.title}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                      <span>{template.region}</span>
                      <span aria-hidden="true">·</span>
                      <span>{template.dayCount} days</span>
                      <span aria-hidden="true">·</span>
                      <span>{template.stopQueries.length} stops</span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {template.description}
                    </p>
                  </div>

                  <span className="mt-0.5 shrink-0 text-xs font-medium text-teal-800 whitespace-nowrap">
                    {isBusy ? (
                      <span className="inline-flex items-center gap-1">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Loading
                      </span>
                    ) : (
                      'Load route'
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (visibleEntries.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-5 text-center">
        <MapPin className="mx-auto h-5 w-5 text-slate-400" aria-hidden="true" />
        <p className="mt-2 font-display text-sm font-semibold text-slate-900">
          No stops scheduled for Day {dayFilter}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Use the search bar above to add a stop to Day {dayFilter}, or switch
          back to All Days.
        </p>
      </div>
    );
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
    >
      <SortableContext
        items={visibleEntries.map((e) => e.stop.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="space-y-0.5 pb-6">
          {visibleEntries.map(({ stop, globalIndex }, visibleIdx) => {
            const prevVisible = visibleEntries[visibleIdx - 1];
            const showDayHeader =
              dayFilter === 'all' &&
              (!prevVisible || prevVisible.stop.day !== stop.day);

            const hasNextGlobalStop = globalIndex < stops.length - 1;
            const legAfter = hasNextGlobalStop
              ? routeState.legs[globalIndex]
              : undefined;
            const stats = dayStats[stop.day] ?? {
              count: 1,
              durationMillis: 0,
              distanceMeters: 0,
            };

            return (
              <SortableStopRow
                key={stop.id}
                stop={stop}
                globalIndex={globalIndex}
                dayCount={dayCount}
                isSelected={activeStopId === stop.id}
                isExpanded={expandedStopId === stop.id}
                showDayHeader={showDayHeader}
                dayHeaderTitle={dayMeta[stop.day]?.title ?? ''}
                dayHeaderDate={formatDateForDay(startDate, stop.day)}
                dayStopCount={stats.count}
                dayDriveMillis={stats.durationMillis}
                dayDistanceMeters={stats.distanceMeters}
                unitSystem={unitSystem}
                legAfter={legAfter}
                routeLoading={hasNextGlobalStop && routeState.loading && !legAfter}
                isLegHighlighted={
                  legAfter != null && highlightedLegIndex === legAfter.legIndex
                }
                onUpdateStop={onUpdateStop}
                onRemoveStop={onRemoveStop}
                onFocusStop={onFocusStop}
                onToggleExpandStop={onToggleExpandStop}
                onHoverLeg={onHoverLeg}
                onFocusLeg={onFocusLeg}
              />
            );
          })}
        </div>
      </SortableContext>
    </DndContext>
  );
};
