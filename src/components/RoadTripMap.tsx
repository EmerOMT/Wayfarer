import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  MapMouseEvent,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  ExternalLink,
  Layers,
  Loader2,
  Maximize2,
  NotebookPen,
  Plus,
  RotateCw,
  X,
} from 'lucide-react';
import {
  ComputedRouteState,
  LegSummary,
  RouteModifiers,
  TripStop,
  UnitSystem,
} from '../types/trip';
import {
  formatDistance,
  formatDuration,
  formatStayMinutes,
  getDayColor,
  notifyIfQuotaError,
} from '../utils/formatters';

type ComputeRoutesPromise = ReturnType<
  typeof google.maps.routes.Route.computeRoutes
>;

export interface MapFocusRequest {
  id: number;
  type: 'stop' | 'leg' | 'fitAll';
  stopId?: string;
  legIndex?: number;
}

interface RoadTripMapProps {
  stops: TripStop[];
  modifiers: RouteModifiers;
  unitSystem: UnitSystem;
  activeStopId: string | null;
  highlightedLegIndex: number | null;
  activeDayTarget: number;
  focusRequest: MapFocusRequest | null;
  routeState: ComputedRouteState;
  onRouteStateChange: (state: ComputedRouteState) => void;
  onSelectStop: (stopId: string | null) => void;
  onEditStopNotes: (stopId: string) => void;
  onAddPoiStop: (stop: Omit<TripStop, 'id' | 'cachedAt'>) => void;
}

interface ClickedPoiPreview {
  placeId: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  googleMapsURI?: string;
}

interface StopMarkerProps {
  stop: TripStop;
  index: number;
  isSelected: boolean;
  onSelect: (stopId: string) => void;
  onClose: () => void;
  onEditNotes: (stopId: string) => void;
}

const StopMarker: React.FC<StopMarkerProps> = ({
  stop,
  index,
  isSelected,
  onSelect,
  onClose,
  onEditNotes,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const color = getDayColor(stop.day);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: stop.lat, lng: stop.lng }}
        title={`${index + 1}. ${stop.name}`}
        zIndex={isSelected ? 50 : 10 + index}
        onClick={() => onSelect(stop.id)}
      >
        <div
          className={`flex items-center justify-center rounded-full border-2 border-white font-mono text-xs font-semibold text-white shadow-md transition-transform duration-150 ${
            isSelected ? 'h-9 w-9 scale-110 ring-2 ring-slate-900/25' : 'h-7 w-7 hover:scale-110'
          }`}
          style={{ backgroundColor: color.hex }}
        >
          {index + 1}
        </div>
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow
          anchor={marker}
          maxWidth={290}
          onCloseClick={onClose}
          headerContent={
            <div className="pr-2 font-display text-sm font-semibold text-slate-900">
              {index + 1}. {stop.name}
            </div>
          }
        >
          <div className="space-y-2 pt-1 text-slate-700">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
              <span className="font-medium text-slate-800">Day {stop.day}</span>
              <span aria-hidden="true">·</span>
              <span>{stop.category}</span>
              <span aria-hidden="true">·</span>
              <span>{formatStayMinutes(stop.stayMinutes)}</span>
            </div>

            {stop.address && (
              <p className="text-xs leading-relaxed text-slate-500">
                {stop.address}
              </p>
            )}

            {stop.note ? (
              <p className="border-t border-slate-100 pt-2 text-xs leading-relaxed text-slate-700">
                {stop.note}
              </p>
            ) : (
              <p className="border-t border-slate-100 pt-2 text-xs italic text-slate-400">
                No scenic stop notes yet.
              </p>
            )}

            <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-2">
              <button
                type="button"
                onClick={() => onEditNotes(stop.id)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 hover:text-teal-950 whitespace-nowrap"
              >
                <NotebookPen className="h-3.5 w-3.5" />
                Edit notes
              </button>
              {stop.googleMapsURI && (
                <a
                  href={stop.googleMapsURI}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap"
                >
                  Google Maps
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

interface RouteEngineProps {
  stops: TripStop[];
  modifiers: RouteModifiers;
  highlightedLegIndex: number | null;
  focusRequest: MapFocusRequest | null;
  retryTick: number;
  onRouteStateChange: (state: ComputedRouteState) => void;
}

const RouteEngine: React.FC<RouteEngineProps> = ({
  stops,
  modifiers,
  highlightedLegIndex,
  focusRequest,
  retryTick,
  onRouteStateChange,
}) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const coreLib = useMapsLibrary('core');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const highlightPolylineRef = useRef<google.maps.Polyline | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const lastViewportRef = useRef<google.maps.LatLngBounds | null>(null);
  const legsRef = useRef<LegSummary[]>([]);
  const inFlightRef = useRef<{
    key: string;
    promise: ComputeRoutesPromise;
  } | null>(null);

  const stopsRef = useRef(stops);
  const onRouteStateChangeRef = useRef(onRouteStateChange);

  useEffect(() => {
    stopsRef.current = stops;
    onRouteStateChangeRef.current = onRouteStateChange;
  });

  // Primitive key serialization so object/array identities never trigger infinite route loops
  const stopsKey = stops
    .map((s) => `${s.id}:${s.lat.toFixed(5)},${s.lng.toFixed(5)}`)
    .join('|');
  const avoidHighways = modifiers.avoidHighways;
  const avoidTolls = modifiers.avoidTolls;

  useEffect(() => {
    if (stopsRef.current.length < 2) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      if (highlightPolylineRef.current) {
        highlightPolylineRef.current.setMap(null);
        highlightPolylineRef.current = null;
      }
      lastFetchedKeyRef.current = null;
      lastViewportRef.current = null;
      legsRef.current = [];
      inFlightRef.current = null;
      onRouteStateChangeRef.current({
        legs: [],
        totalDistanceMeters: 0,
        totalDurationMillis: 0,
        loading: false,
        error: null,
      });

      if (map && stopsRef.current.length === 1) {
        const only = stopsRef.current[0];
        map.panTo({ lat: only.lat, lng: only.lng });
        if ((map.getZoom() ?? 4) < 9) {
          map.setZoom(10);
        }
      }
      return;
    }

    if (!routesLib || !map) return;

    const requestKey = `${stopsKey}::h=${avoidHighways}::t=${avoidTolls}::r=${retryTick}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const currentStops = stopsRef.current;
      const originStop = currentStops[0];
      const destStop = currentStops[currentStops.length - 1];
      const middleStops = currentStops.slice(1, -1);

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: { lat: originStop.lat, lng: originStop.lng },
        destination: { lat: destStop.lat, lng: destStop.lng },
        ...(middleStops.length > 0
          ? {
              intermediates: middleStops.map((s) => ({
                location: { lat: s.lat, lng: s.lng },
              })),
            }
          : {}),
        travelMode: 'DRIVING',
        ...(avoidHighways || avoidTolls
          ? {
              routeModifiers: {
                avoidHighways,
                avoidTolls,
              },
            }
          : {}),
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onRouteStateChangeRef.current({
      legs: legsRef.current,
      totalDistanceMeters: legsRef.current.reduce(
        (acc, l) => acc + l.distanceMeters,
        0
      ),
      totalDurationMillis: legsRef.current.reduce(
        (acc, l) => acc + l.durationMillis,
        0
      ),
      loading: true,
      error: null,
    });

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;

        if (!routes || routes.length === 0) {
          legsRef.current = [];
          onRouteStateChangeRef.current({
            legs: [],
            totalDistanceMeters: 0,
            totalDurationMillis: 0,
            loading: false,
            error: 'No drivable route found between these stops.',
          });
          return;
        }

        const primaryRoute = routes[0];
        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#0F766E',
            strokeOpacity: 0.9,
            strokeWeight: 5,
            zIndex: 1,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          lastViewportRef.current = primaryRoute.viewport;
          map.fitBounds(primaryRoute.viewport, {
            top: 56,
            right: 56,
            bottom: 56,
            left: 56,
          });
        }

        const currentStops = stopsRef.current;
        const parsedLegs: LegSummary[] = (primaryRoute.legs ?? []).map(
          (leg, idx) => {
            const rawPath = leg.path ?? [];
            const literalPath: google.maps.LatLngLiteral[] = rawPath.map(
              (pt) => ({
                lat: pt.lat,
                lng: pt.lng,
              })
            );
            return {
              legIndex: idx,
              fromStopId: currentStops[idx]?.id ?? `stop_${idx}`,
              toStopId: currentStops[idx + 1]?.id ?? `stop_${idx + 1}`,
              distanceMeters: leg.distanceMeters ?? 0,
              durationMillis: leg.durationMillis ?? 0,
              path: literalPath.length > 0 ? literalPath : undefined,
            };
          }
        );

        legsRef.current = parsedLegs;

        onRouteStateChangeRef.current({
          legs: parsedLegs,
          totalDistanceMeters:
            primaryRoute.distanceMeters ??
            parsedLegs.reduce((acc, l) => acc + l.distanceMeters, 0),
          totalDurationMillis:
            primaryRoute.durationMillis ??
            parsedLegs.reduce((acc, l) => acc + l.durationMillis, 0),
          loading: false,
          error: null,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        notifyIfQuotaError(err);
        console.error('Route computation failed:', err);
        onRouteStateChangeRef.current({
          legs: [],
          totalDistanceMeters: 0,
          totalDurationMillis: 0,
          loading: false,
          error:
            err instanceof Error
              ? err.message
              : 'Unable to calculate route for these stops.',
        });
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, stopsKey, avoidHighways, avoidTolls, retryTick]);

  // Highlight selected leg on the map using an overlay polyline stored in useRef
  useEffect(() => {
    if (highlightPolylineRef.current) {
      highlightPolylineRef.current.setMap(null);
      highlightPolylineRef.current = null;
    }

    if (!map || highlightedLegIndex === null) return;
    const leg = legsRef.current[highlightedLegIndex];
    if (!leg || !leg.path || leg.path.length < 2) return;

    const overlay = new google.maps.Polyline({
      path: leg.path,
      strokeColor: '#1D4ED8',
      strokeOpacity: 1,
      strokeWeight: 7,
      zIndex: 5,
      map,
    });
    highlightPolylineRef.current = overlay;

    return () => {
      overlay.setMap(null);
      if (highlightPolylineRef.current === overlay) {
        highlightPolylineRef.current = null;
      }
    };
  }, [map, highlightedLegIndex, stopsKey]);

  // Handle explicit focus requests (Fit Route, Focus Stop, Focus Leg)
  useEffect(() => {
    if (!map || !focusRequest) return;

    if (focusRequest.type === 'fitAll') {
      if (lastViewportRef.current) {
        map.fitBounds(lastViewportRef.current, {
          top: 56,
          right: 56,
          bottom: 56,
          left: 56,
        });
      } else if (coreLib && stopsRef.current.length > 0) {
        const bounds = new coreLib.LatLngBounds();
        stopsRef.current.forEach((s) => bounds.extend({ lat: s.lat, lng: s.lng }));
        map.fitBounds(bounds, 56);
      }
      return;
    }

    if (focusRequest.type === 'stop' && focusRequest.stopId) {
      const target = stopsRef.current.find((s) => s.id === focusRequest.stopId);
      if (target) {
        map.panTo({ lat: target.lat, lng: target.lng });
        if ((map.getZoom() ?? 4) < 11) {
          map.setZoom(11);
        }
      }
      return;
    }

    if (
      focusRequest.type === 'leg' &&
      focusRequest.legIndex != null &&
      coreLib
    ) {
      const leg = legsRef.current[focusRequest.legIndex];
      const bounds = new coreLib.LatLngBounds();
      if (leg?.path && leg.path.length > 0) {
        leg.path.forEach((pt) => bounds.extend(pt));
        map.fitBounds(bounds, 64);
      } else {
        const from = stopsRef.current[focusRequest.legIndex];
        const to = stopsRef.current[focusRequest.legIndex + 1];
        if (from && to) {
          bounds.extend({ lat: from.lat, lng: from.lng });
          bounds.extend({ lat: to.lat, lng: to.lng });
          map.fitBounds(bounds, 64);
        }
      }
    }
  }, [map, coreLib, focusRequest]);

  // Remove imperative polylines on unmount
  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      if (highlightPolylineRef.current) {
        highlightPolylineRef.current.setMap(null);
        highlightPolylineRef.current = null;
      }
    };
  }, []);

  return null;
};

export const RoadTripMap: React.FC<RoadTripMapProps> = ({
  stops,
  modifiers,
  unitSystem,
  activeStopId,
  highlightedLegIndex,
  activeDayTarget,
  focusRequest,
  routeState,
  onRouteStateChange,
  onSelectStop,
  onEditStopNotes,
  onAddPoiStop,
}) => {
  const placesLib = useMapsLibrary('places');
  const [mapTypeId, setMapTypeId] = useState<'roadmap' | 'terrain' | 'hybrid'>(
    'terrain'
  );
  const [retryTick, setRetryTick] = useState(0);
  const [localFocusRequest, setLocalFocusRequest] =
    useState<MapFocusRequest | null>(null);
  const [clickedPoi, setClickedPoi] = useState<ClickedPoiPreview | null>(null);
  const [loadingPoi, setLoadingPoi] = useState(false);

  const effectiveFocusRequest =
    localFocusRequest &&
    (!focusRequest || localFocusRequest.id > focusRequest.id)
      ? localFocusRequest
      : focusRequest;

  const handleMapClick = useCallback(
    async (event: MapMouseEvent) => {
      const placeId = event.detail.placeId;
      if (!placeId || !placesLib) {
        onSelectStop(null);
        setClickedPoi(null);
        return;
      }

      // Suppress the native Google Maps POI balloon so our Wayfarer add-stop card takes focus
      event.stop();
      setLoadingPoi(true);
      setClickedPoi(null);

      try {
        const place = new placesLib.Place({ id: placeId });
        await place.fetchFields({
          fields: ['id', 'displayName', 'formattedAddress', 'location', 'googleMapsURI'],
        });
        if (place.location) {
          setClickedPoi({
            placeId: place.id,
            name: place.displayName || 'Selected Place',
            address: place.formattedAddress || '',
            lat: place.location.lat(),
            lng: place.location.lng(),
            googleMapsURI: place.googleMapsURI ?? undefined,
          });
        }
      } catch (err: unknown) {
        notifyIfQuotaError(err);
        console.error('Failed to fetch clicked POI details:', err);
      } finally {
        setLoadingPoi(false);
      }
    },
    [placesLib, onSelectStop]
  );

  const handleConfirmAddPoi = () => {
    if (!clickedPoi) return;
    onAddPoiStop({
      placeId: clickedPoi.placeId,
      name: clickedPoi.name,
      address: clickedPoi.address,
      lat: clickedPoi.lat,
      lng: clickedPoi.lng,
      day: activeDayTarget,
      category: 'Overlook',
      stayMinutes: 45,
      bestTime: 'Anytime',
      note: '',
      googleMapsURI: clickedPoi.googleMapsURI,
    });
    setClickedPoi(null);
  };

  return (
    <div className="relative h-full w-full min-h-[420px] bg-slate-100">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        defaultCenter={{ lat: 38.5, lng: -97.5 }}
        defaultZoom={4}
        mapTypeId={mapTypeId}
        gestureHandling="greedy"
        streetViewControl={false}
        mapTypeControl={false}
        fullscreenControl={false}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        onClick={(e) => void handleMapClick(e)}
        className="h-full w-full"
      >
        <RouteEngine
          stops={stops}
          modifiers={modifiers}
          highlightedLegIndex={highlightedLegIndex}
          focusRequest={effectiveFocusRequest}
          retryTick={retryTick}
          onRouteStateChange={onRouteStateChange}
        />

        {stops.map((stop, idx) => (
          <StopMarker
            key={stop.id}
            stop={stop}
            index={idx}
            isSelected={activeStopId === stop.id}
            onSelect={(id) => {
              setClickedPoi(null);
              onSelectStop(id);
            }}
            onClose={() => onSelectStop(null)}
            onEditNotes={onEditStopNotes}
          />
        ))}
      </GoogleMap>

      {/* Top-right Map Style & Fit Route Controls */}
      <div className="pointer-events-none absolute right-4 top-4 z-10 flex items-center gap-2">
        <div className="pointer-events-auto flex items-center rounded-lg border border-slate-200 bg-white/95 p-1 shadow-sm backdrop-blur-sm">
          <Layers className="ml-2 mr-1.5 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          {(['roadmap', 'terrain', 'hybrid'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setMapTypeId(mode)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                mapTypeId === mode
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>

        {stops.length > 0 && (
          <button
            type="button"
            onClick={() =>
              setLocalFocusRequest({ id: Date.now(), type: 'fitAll' })
            }
            className="pointer-events-auto inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-xs font-medium text-slate-800 shadow-sm backdrop-blur-sm transition-colors hover:bg-white whitespace-nowrap shrink-0"
          >
            <Maximize2 className="h-3.5 w-3.5 text-slate-500" />
            Fit Route
          </button>
        )}
      </div>

      {/* Top-left Route Calculation Status / Error Strip */}
      {(routeState.loading || routeState.error) && (
        <div className="pointer-events-none absolute left-4 top-4 z-10 max-w-md">
          {routeState.loading && (
            <div className="pointer-events-auto inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-xs font-medium text-slate-700 shadow-sm backdrop-blur-sm">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-700" />
              Calculating driving legs...
            </div>
          )}
          {!routeState.loading && routeState.error && (
            <div
              role="alert"
              className="pointer-events-auto flex items-center gap-3 rounded-lg border border-rose-200 bg-white px-3.5 py-2.5 text-xs text-rose-800 shadow-sm"
            >
              <span>{routeState.error}</span>
              <button
                type="button"
                onClick={() => setRetryTick((t) => t + 1)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <RotateCw className="h-3 w-3" />
                Retry
              </button>
            </div>
          )}
        </div>
      )}

      {/* Bottom-left Highlighted Leg Strip */}
      {highlightedLegIndex !== null &&
        routeState.legs[highlightedLegIndex] &&
        !clickedPoi && (
          <div className="pointer-events-none absolute bottom-5 left-4 z-10">
            <div className="pointer-events-auto flex items-center gap-3 rounded-lg border border-slate-200 bg-white/95 px-3.5 py-2 text-xs text-slate-700 shadow-sm backdrop-blur-sm">
              <span className="font-medium text-slate-900">
                Leg {highlightedLegIndex + 1}
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="font-mono tabular-nums font-medium text-blue-800">
                {formatDuration(
                  routeState.legs[highlightedLegIndex].durationMillis
                )}
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="font-mono tabular-nums text-slate-600">
                {formatDistance(
                  routeState.legs[highlightedLegIndex].distanceMeters,
                  unitSystem
                )}
              </span>
            </div>
          </div>
        )}

      {/* Bottom-center Clicked Map POI Quick-Add Card */}
      {(loadingPoi || clickedPoi) && (
        <div className="pointer-events-none absolute bottom-5 left-1/2 z-20 w-[min(92%,420px)] -translate-x-1/2">
          <div className="pointer-events-auto rounded-lg border border-slate-200 bg-white p-3.5 shadow-lg">
            {loadingPoi ? (
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <Loader2 className="h-4 w-4 animate-spin text-teal-700" />
                Loading place details...
              </div>
            ) : (
              clickedPoi && (
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-display text-sm font-semibold text-slate-900">
                      {clickedPoi.name}
                    </div>
                    {clickedPoi.address && (
                      <div className="mt-0.5 truncate text-xs text-slate-500">
                        {clickedPoi.address}
                      </div>
                    )}
                    <div className="mt-2.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleConfirmAddPoi}
                        className="inline-flex items-center gap-1.5 rounded-md bg-teal-800 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-teal-900 whitespace-nowrap shrink-0"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add to Day {activeDayTarget}
                      </button>
                      <button
                        type="button"
                        onClick={() => setClickedPoi(null)}
                        className="rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 whitespace-nowrap shrink-0"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setClickedPoi(null)}
                    aria-label="Close place preview"
                    className="rounded p-1 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
};
