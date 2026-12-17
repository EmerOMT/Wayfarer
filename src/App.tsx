import React, { useCallback, useEffect, useState } from 'react';
import { APIProvider, useMapsLibrary } from '@vis.gl/react-google-maps';
import { Map as MapIcon, List, Plus } from 'lucide-react';
import { DayNotesView } from './components/DayNotesView';
import { LegBreakdownView } from './components/LegBreakdownView';
import { PlaceSearchInput } from './components/PlaceSearchInput';
import { MapFocusRequest, RoadTripMap } from './components/RoadTripMap';
import { SavedTripsView } from './components/SavedTripsView';
import { SortableItinerary } from './components/SortableItinerary';
import { createEmptyTrip, useTripsStorage } from './hooks/useTripsStorage';
import {
  ComputedRouteState,
  DayPlanMeta,
  RoadTrip,
  SidebarTab,
  StarterTemplate,
  TripStop,
} from './types/trip';
import {
  createId,
  formatDistance,
  formatDuration,
  notifyIfQuotaError,
} from './utils/formatters';

const API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string) || '';

const INITIAL_ROUTE_STATE: ComputedRouteState = {
  legs: [],
  totalDistanceMeters: 0,
  totalDurationMillis: 0,
  loading: false,
  error: null,
};

const NAV_TABS: Array<{ id: SidebarTab; label: string }> = [
  { id: 'plan', label: 'Route Plan' },
  { id: 'notes', label: 'Day Notes' },
  { id: 'legs', label: 'Leg Breakdown' },
  { id: 'trips', label: 'Saved Trips' },
];

interface PlannerWorkspaceProps {
  activeTab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
  onNewTripReady: (fn: () => void) => void;
}

const PlannerWorkspace: React.FC<PlannerWorkspaceProps> = ({
  activeTab,
  onTabChange,
  onNewTripReady,
}) => {
  const placesLib = useMapsLibrary('places');

  const {
    trips,
    activeTrip,
    selectTrip,
    createTrip,
    duplicateTrip,
    deleteTrip,
    updateActiveTrip,
    addStop,
    updateStop,
    removeStop,
    reorderStops,
    updateDayMeta,
    addDay,
    setModifiers,
    setUnitSystem,
  } = useTripsStorage();

  const [dayFilter, setDayFilter] = useState<number | 'all'>('all');
  const [targetAddDay, setTargetAddDay] = useState<number>(1);
  const [activeStopId, setActiveStopId] = useState<string | null>(null);
  const [expandedStopId, setExpandedStopId] = useState<string | null>(null);
  const [highlightedLegIndex, setHighlightedLegIndex] = useState<number | null>(
    null
  );
  const [focusRequest, setFocusRequest] = useState<MapFocusRequest | null>(null);
  const [routeState, setRouteState] =
    useState<ComputedRouteState>(INITIAL_ROUTE_STATE);
  const [loadingTemplateId, setLoadingTemplateId] = useState<string | null>(
    null
  );
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [mobilePane, setMobilePane] = useState<'itinerary' | 'map'>('itinerary');

  // Keep targetAddDay valid when switching trips or filtering days
  useEffect(() => {
    if (dayFilter !== 'all') {
      setTargetAddDay(dayFilter);
    } else if (targetAddDay > activeTrip.dayCount) {
      setTargetAddDay(activeTrip.dayCount);
    }
  }, [dayFilter, activeTrip.dayCount, targetAddDay]);

  // Reset transient selections when switching active trip
  useEffect(() => {
    setDayFilter('all');
    setActiveStopId(null);
    setExpandedStopId(null);
    setHighlightedLegIndex(null);
    setFocusRequest({ id: Date.now(), type: 'fitAll' });
  }, [activeTrip.id]);

  const handleCreateNewTrip = useCallback(() => {
    createTrip();
    onTabChange('plan');
    setMobilePane('itinerary');
  }, [createTrip, onTabChange]);

  useEffect(() => {
    onNewTripReady(handleCreateNewTrip);
  }, [handleCreateNewTrip, onNewTripReady]);

  const handleAddStop = useCallback(
    (stopData: Omit<TripStop, 'id' | 'cachedAt'>) => {
      const created = addStop(stopData);
      setActiveStopId(created.id);
      setFocusRequest({ id: Date.now(), type: 'stop', stopId: created.id });
    },
    [addStop]
  );

  const handleFocusStop = useCallback((stopId: string) => {
    setActiveStopId(stopId);
    setFocusRequest({ id: Date.now(), type: 'stop', stopId });
  }, []);

  const handleFocusLeg = useCallback((legIndex: number) => {
    setHighlightedLegIndex(legIndex);
    setFocusRequest({ id: Date.now(), type: 'leg', legIndex });
  }, []);

  const handleEditStopNotesFromMap = useCallback(
    (stopId: string) => {
      setActiveStopId(stopId);
      setExpandedStopId(stopId);
      onTabChange('plan');
      setMobilePane('itinerary');
    },
    [onTabChange]
  );

  const handleAddDay = useCallback(() => {
    const newDay = addDay();
    setTargetAddDay(newDay);
  }, [addDay]);

  // Resolve starter road-trip templates live via Places API (New) searchByText
  const handleLoadStarterTemplate = useCallback(
    async (template: StarterTemplate) => {
      if (!placesLib) {
        setTemplateError('Google Maps Places library is still loading. Please try again.');
        return;
      }

      setLoadingTemplateId(template.id);
      setTemplateError(null);

      try {
        const resolvedStops: TripStop[] = [];
        for (const item of template.stopQueries) {
          const { places } = await placesLib.Place.searchByText({
            textQuery: item.query,
            fields: [
              'id',
              'displayName',
              'formattedAddress',
              'location',
              'googleMapsURI',
            ],
            maxResultCount: 1,
          });
          const place = places?.[0];
          if (place?.location) {
            resolvedStops.push({
              id: createId('stop'),
              placeId: place.id,
              name: place.displayName || item.query,
              address: place.formattedAddress || '',
              lat: place.location.lat(),
              lng: place.location.lng(),
              day: item.day,
              category: item.category,
              stayMinutes: item.stayMinutes,
              bestTime: item.bestTime,
              note: item.note,
              googleMapsURI: place.googleMapsURI ?? undefined,
              cachedAt: Date.now(),
            });
          }
        }

        if (resolvedStops.length === 0) {
          setTemplateError(
            'Could not resolve stops for that route right now. Try searching for stops manually.'
          );
          return;
        }

        const dayMeta: Record<number, DayPlanMeta> = {};
        for (let d = 1; d <= template.dayCount; d++) {
          dayMeta[d] = {
            day: d,
            title: template.dayTitles[d] ?? `Day ${d} Highlights`,
            summary: '',
          };
        }

        const populatedTrip: RoadTrip = {
          ...createEmptyTrip(template.title),
          dayCount: template.dayCount,
          dayMeta,
          stops: resolvedStops,
        };

        // Replace current empty trip or create a new saved trip
        if (activeTrip.stops.length === 0) {
          updateActiveTrip(() => ({
            ...populatedTrip,
            id: activeTrip.id,
          }));
        } else {
          createTrip(populatedTrip);
        }

        onTabChange('plan');
        setDayFilter('all');
        setFocusRequest({ id: Date.now(), type: 'fitAll' });
      } catch (err: unknown) {
        notifyIfQuotaError(err);
        console.error('Failed to resolve starter template:', err);
        setTemplateError(
          'Unable to load sample route locations. Please try searching for stops directly.'
        );
      } finally {
        setLoadingTemplateId(null);
      }
    },
    [placesLib, activeTrip.id, activeTrip.stops.length, updateActiveTrip, createTrip, onTabChange]
  );

  const days = Array.from({ length: activeTrip.dayCount }, (_, i) => i + 1);

  return (
    <div className="flex flex-1 flex-col overflow-hidden lg:flex-row">
      {/* Mobile Pane Switcher (compact, non-sticky, below header) */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2 lg:hidden">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setMobilePane('itinerary')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap ${
              mobilePane === 'itinerary'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            Itinerary ({activeTrip.stops.length})
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('map')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap ${
              mobilePane === 'map'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600'
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" />
            Interactive Map
          </button>
        </div>

        {routeState.totalDistanceMeters > 0 && (
          <span className="font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
            {formatDuration(routeState.totalDurationMillis)} ·{' '}
            {formatDistance(
              routeState.totalDistanceMeters,
              activeTrip.unitSystem
            )}
          </span>
        )}
      </div>

      {/* Left Itinerary & Field Notes Workspace */}
      <aside
        className={`${
          mobilePane === 'map' ? 'hidden lg:flex' : 'flex'
        } h-full w-full flex-col border-r border-slate-200 bg-slate-50 lg:w-[460px] xl:w-[500px] lg:shrink-0`}
      >
        {/* Trip Title, Totals & Units Strip */}
        <div className="border-b border-slate-200 bg-white px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <input
              type="text"
              value={activeTrip.title}
              onChange={(e) =>
                updateActiveTrip((t) => ({ ...t, title: e.target.value }))
              }
              aria-label="Road trip title"
              className="min-w-0 flex-1 truncate rounded border border-transparent bg-transparent px-1 py-0.5 font-display text-base font-bold tracking-tight text-slate-900 hover:border-slate-200 focus:border-teal-700 focus:bg-white focus:outline-none"
            />

            <div
              role="group"
              aria-label="Distance units"
              className="flex shrink-0 items-center rounded-md bg-slate-100 p-0.5 text-[11px] font-medium"
            >
              <button
                type="button"
                onClick={() => setUnitSystem('imperial')}
                className={`rounded px-2 py-0.5 transition-colors whitespace-nowrap ${
                  activeTrip.unitSystem === 'imperial'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                mi
              </button>
              <button
                type="button"
                onClick={() => setUnitSystem('metric')}
                className={`rounded px-2 py-0.5 transition-colors whitespace-nowrap ${
                  activeTrip.unitSystem === 'metric'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                km
              </button>
            </div>
          </div>

          {/* Unboxed Trip Metrics Summary */}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-xs text-slate-500">
            <span className="font-mono font-medium tabular-nums text-slate-900">
              {routeState.totalDurationMillis > 0
                ? formatDuration(routeState.totalDurationMillis)
                : '0m'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-700">
              {formatDistance(
                routeState.totalDistanceMeters,
                activeTrip.unitSystem
              )}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {activeTrip.stops.length}{' '}
              {activeTrip.stops.length === 1 ? 'stop' : 'stops'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {activeTrip.dayCount}{' '}
              {activeTrip.dayCount === 1 ? 'day' : 'days'}
            </span>
          </div>

          {/* Search Bar & Day Controls (shown on Route Plan tab) */}
          {activeTab === 'plan' && (
            <div className="mt-3 space-y-2.5">
              <PlaceSearchInput
                dayCount={activeTrip.dayCount}
                selectedDay={targetAddDay}
                onSelectedDayChange={setTargetAddDay}
                onAddStop={handleAddStop}
              />

              {/* Day Filter Tabs + Add Day */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                  <button
                    type="button"
                    onClick={() => setDayFilter('all')}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      dayFilter === 'all'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    All Days
                  </button>
                  {days.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDayFilter(d)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        dayFilter === d
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      Day {d}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={handleAddDay}
                    title="Add another trip day"
                    className="inline-flex items-center gap-0.5 rounded-md px-2 py-1 text-xs font-medium text-teal-800 hover:bg-teal-50 whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Day
                  </button>
                </div>
              </div>

              {/* Route Preference Checkboxes */}
              <div className="flex items-center gap-4 pt-0.5 text-xs text-slate-600">
                <label className="inline-flex cursor-pointer items-center gap-1.5 select-none">
                  <input
                    type="checkbox"
                    checked={activeTrip.modifiers.avoidHighways}
                    onChange={(e) =>
                      setModifiers({ avoidHighways: e.target.checked })
                    }
                    className="h-3.5 w-3.5 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                  />
                  <span>Avoid highways</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 select-none">
                  <input
                    type="checkbox"
                    checked={activeTrip.modifiers.avoidTolls}
                    onChange={(e) =>
                      setModifiers({ avoidTolls: e.target.checked })
                    }
                    className="h-3.5 w-3.5 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                  />
                  <span>Avoid tolls</span>
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Scrollable Tab Viewport */}
        <div className="flex-1 overflow-y-auto px-4 pt-3.5">
          {activeTab === 'plan' && (
            <SortableItinerary
              stops={activeTrip.stops}
              dayCount={activeTrip.dayCount}
              dayMeta={activeTrip.dayMeta}
              startDate={activeTrip.startDate}
              dayFilter={dayFilter}
              unitSystem={activeTrip.unitSystem}
              routeState={routeState}
              activeStopId={activeStopId}
              expandedStopId={expandedStopId}
              highlightedLegIndex={highlightedLegIndex}
              loadingTemplateId={loadingTemplateId}
              onReorderStops={reorderStops}
              onUpdateStop={updateStop}
              onRemoveStop={(stopId) => {
                if (activeStopId === stopId) setActiveStopId(null);
                if (expandedStopId === stopId) setExpandedStopId(null);
                removeStop(stopId);
              }}
              onFocusStop={handleFocusStop}
              onToggleExpandStop={(stopId) =>
                setExpandedStopId((prev) => (prev === stopId ? null : stopId))
              }
              onHoverLeg={setHighlightedLegIndex}
              onFocusLeg={handleFocusLeg}
              onLoadStarterTemplate={(tpl) => void handleLoadStarterTemplate(tpl)}
            />
          )}

          {activeTab === 'notes' && (
            <DayNotesView
              trip={activeTrip}
              routeState={routeState}
              onUpdateStartDate={(startDate) =>
                updateActiveTrip((t) => ({ ...t, startDate }))
              }
              onUpdateDayMeta={updateDayMeta}
              onUpdateStop={updateStop}
              onFocusStop={handleFocusStop}
              onAddDay={handleAddDay}
            />
          )}

          {activeTab === 'legs' && (
            <LegBreakdownView
              trip={activeTrip}
              routeState={routeState}
              highlightedLegIndex={highlightedLegIndex}
              onHoverLeg={setHighlightedLegIndex}
              onFocusLeg={handleFocusLeg}
            />
          )}

          {activeTab === 'trips' && (
            <SavedTripsView
              trips={trips}
              activeTripId={activeTrip.id}
              loadingTemplateId={loadingTemplateId}
              templateError={templateError}
              onSelectTrip={(id) => {
                selectTrip(id);
                onTabChange('plan');
              }}
              onCreateTrip={handleCreateNewTrip}
              onDuplicateTrip={duplicateTrip}
              onDeleteTrip={deleteTrip}
              onLoadStarterTemplate={(tpl) => void handleLoadStarterTemplate(tpl)}
            />
          )}
        </div>

        {/* Quiet Legal Footer */}
        <footer className="border-t border-slate-200 bg-white px-4 py-2 text-[11px] text-slate-400">
          Maps &amp; routes powered by Google Maps Platform ·{' '}
          <a
            href="https://cloud.google.com/maps-platform/terms?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-slate-600"
          >
            Terms
          </a>
        </footer>
      </aside>

      {/* Right Interactive Google Map */}
      <main
        className={`${
          mobilePane === 'itinerary' ? 'hidden lg:block' : 'block'
        } relative flex-1 h-full min-h-[420px]`}
      >
        <RoadTripMap
          stops={activeTrip.stops}
          modifiers={activeTrip.modifiers}
          unitSystem={activeTrip.unitSystem}
          activeStopId={activeStopId}
          highlightedLegIndex={highlightedLegIndex}
          activeDayTarget={targetAddDay}
          focusRequest={focusRequest}
          routeState={routeState}
          onRouteStateChange={setRouteState}
          onSelectStop={setActiveStopId}
          onEditStopNotes={handleEditStopNotesFromMap}
          onAddPoiStop={handleAddStop}
        />
      </main>
    </div>
  );
};

export default function App() {
  const [activeTab, setActiveTab] = useState<SidebarTab>('plan');
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [newTripHandler, setNewTripHandler] = useState<() => void>(
    () => () => {}
  );

  useEffect(() => {
    const handleQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  const registerNewTrip = useCallback((fn: () => void) => {
    setNewTripHandler(() => fn);
  }, []);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-50 text-slate-900">
      {/* Demo Key Quota Banner (Section 8, Case A) */}
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Strict 3-Zone Top Bar Contract */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-8 border-b border-slate-200 bg-white px-5">
        {/* Zone 1: Single-element brand wordmark */}
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          Wayfarer
        </span>

        {/* Zone 2: 4 clean single-line text navigation links */}
        <nav
          aria-label="Workspace views"
          className="flex items-center gap-5 overflow-x-auto sm:gap-7"
        >
          {NAV_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none ${
                  isActive
                    ? 'text-slate-900'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {tab.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-0 right-0 h-0.5 bg-teal-800"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary CTA */}
        <button
          type="button"
          onClick={newTripHandler}
          className="rounded-lg bg-teal-800 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2"
        >
          New Trip
        </button>
      </header>

      {/* Main Maps Provider + Split Workspace */}
      {API_KEY ? (
        <APIProvider apiKey={API_KEY} libraries={['places', 'routes', 'marker']}>
          <PlannerWorkspace
            activeTab={activeTab}
            onTabChange={setActiveTab}
            onNewTripReady={registerNewTrip}
          />
        </APIProvider>
      ) : (
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="max-w-md rounded-lg border border-slate-200 bg-white p-6 text-center">
            <h1 className="font-display text-base font-semibold text-slate-900">
              Google Maps API key required
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Set <code className="font-mono text-slate-800">VITE_GOOGLE_MAPS_API_KEY</code>{' '}
              in your environment to load the interactive Google Map, place
              autocomplete, and route leg summaries.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
