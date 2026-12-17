import { useCallback, useEffect, useState } from 'react';
import {
  DayPlanMeta,
  RoadTrip,
  RouteModifiers,
  TripStop,
  UnitSystem,
} from '../types/trip';
import { createId } from '../utils/formatters';

const STORAGE_KEY = 'wayfarer_road_trips_v1';
const ACTIVE_ID_KEY = 'wayfarer_active_trip_id_v1';
const MAX_COORD_AGE_MS = 25 * 24 * 60 * 60 * 1000; // Strictly under 30-day ToS cache window

export function createEmptyTrip(title = 'Untitled Road Trip'): RoadTrip {
  const now = Date.now();
  return {
    id: createId('trip'),
    title,
    startDate: '',
    unitSystem: 'imperial',
    modifiers: {
      avoidHighways: false,
      avoidTolls: false,
    },
    dayCount: 2,
    dayMeta: {
      1: { day: 1, title: 'Departure & First Overlooks', summary: '' },
      2: { day: 2, title: 'Scenic Corridor & Finale', summary: '' },
    },
    stops: [],
    updatedAt: now,
  };
}

function loadInitialTrips(): { trips: RoadTrip[]; activeTripId: string } {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as RoadTrip[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        const now = Date.now();
        // Filter out stops whose cached coordinates are older than 25 days to respect ToS caching limits
        const sanitized = parsed.map((trip) => ({
          ...trip,
          stops: Array.isArray(trip.stops)
            ? trip.stops.filter(
                (s) =>
                  typeof s.lat === 'number' &&
                  typeof s.lng === 'number' &&
                  now - (s.cachedAt || now) < MAX_COORD_AGE_MS
              )
            : [],
        }));
        const savedActive = window.localStorage.getItem(ACTIVE_ID_KEY);
        const validActive = sanitized.some((t) => t.id === savedActive)
          ? (savedActive as string)
          : sanitized[0].id;
        return { trips: sanitized, activeTripId: validActive };
      }
    }
  } catch (err) {
    console.warn('Could not read saved road trips from localStorage:', err);
  }
  const initial = createEmptyTrip('Weekend Scenic Route');
  return { trips: [initial], activeTripId: initial.id };
}

export function useTripsStorage() {
  const [{ trips, activeTripId }, setState] = useState(loadInitialTrips);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trips));
      window.localStorage.setItem(ACTIVE_ID_KEY, activeTripId);
    } catch (err) {
      console.warn('Could not persist road trips to localStorage:', err);
    }
  }, [trips, activeTripId]);

  const activeTrip =
    trips.find((t) => t.id === activeTripId) ?? trips[0] ?? createEmptyTrip();

  const updateActiveTrip = useCallback(
    (updater: (trip: RoadTrip) => RoadTrip) => {
      setState((prev) => ({
        ...prev,
        trips: prev.trips.map((t) =>
          t.id === prev.activeTripId
            ? { ...updater(t), updatedAt: Date.now() }
            : t
        ),
      }));
    },
    []
  );

  const selectTrip = useCallback((tripId: string) => {
    setState((prev) => {
      if (!prev.trips.some((t) => t.id === tripId)) return prev;
      return { ...prev, activeTripId: tripId };
    });
  }, []);

  const createTrip = useCallback((trip?: RoadTrip) => {
    const next = trip ?? createEmptyTrip(`Road Trip ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`);
    setState((prev) => ({
      trips: [next, ...prev.trips],
      activeTripId: next.id,
    }));
    return next;
  }, []);

  const duplicateTrip = useCallback((tripId: string) => {
    setState((prev) => {
      const source = prev.trips.find((t) => t.id === tripId);
      if (!source) return prev;
      const copy: RoadTrip = {
        ...source,
        id: createId('trip'),
        title: `${source.title} (Copy)`,
        stops: source.stops.map((s) => ({ ...s, id: createId('stop') })),
        dayMeta: { ...source.dayMeta },
        updatedAt: Date.now(),
      };
      return {
        trips: [copy, ...prev.trips],
        activeTripId: copy.id,
      };
    });
  }, []);

  const deleteTrip = useCallback((tripId: string) => {
    setState((prev) => {
      const remaining = prev.trips.filter((t) => t.id !== tripId);
      if (remaining.length === 0) {
        const fresh = createEmptyTrip('New Scenic Route');
        return { trips: [fresh], activeTripId: fresh.id };
      }
      const nextActive =
        prev.activeTripId === tripId ? remaining[0].id : prev.activeTripId;
      return { trips: remaining, activeTripId: nextActive };
    });
  }, []);

  const addStop = useCallback(
    (stop: Omit<TripStop, 'id' | 'cachedAt'>) => {
      const fullStop: TripStop = {
        ...stop,
        id: createId('stop'),
        cachedAt: Date.now(),
      };
      updateActiveTrip((trip) => {
        const nextDayCount = Math.max(trip.dayCount, fullStop.day);
        const nextDayMeta = { ...trip.dayMeta };
        if (!nextDayMeta[fullStop.day]) {
          nextDayMeta[fullStop.day] = {
            day: fullStop.day,
            title: `Day ${fullStop.day} Highlights`,
            summary: '',
          };
        }
        // Insert after the last stop of the same or earlier day to keep itinerary chronological
        const insertIndex = (() => {
          let lastMatching = -1;
          for (let i = 0; i < trip.stops.length; i++) {
            if (trip.stops[i].day <= fullStop.day) {
              lastMatching = i;
            }
          }
          return lastMatching + 1;
        })();
        const nextStops = [...trip.stops];
        nextStops.splice(insertIndex, 0, fullStop);
        return {
          ...trip,
          dayCount: nextDayCount,
          dayMeta: nextDayMeta,
          stops: nextStops,
        };
      });
      return fullStop;
    },
    [updateActiveTrip]
  );

  const updateStop = useCallback(
    (stopId: string, patch: Partial<TripStop>) => {
      updateActiveTrip((trip) => {
        const nextStops = trip.stops.map((s) =>
          s.id === stopId ? { ...s, ...patch } : s
        );
        const maxDay = nextStops.reduce(
          (acc, s) => Math.max(acc, s.day),
          trip.dayCount
        );
        return {
          ...trip,
          dayCount: maxDay,
          stops: nextStops,
        };
      });
    },
    [updateActiveTrip]
  );

  const removeStop = useCallback(
    (stopId: string) => {
      updateActiveTrip((trip) => ({
        ...trip,
        stops: trip.stops.filter((s) => s.id !== stopId),
      }));
    },
    [updateActiveTrip]
  );

  const reorderStops = useCallback(
    (nextStops: TripStop[]) => {
      updateActiveTrip((trip) => ({
        ...trip,
        stops: nextStops,
      }));
    },
    [updateActiveTrip]
  );

  const updateDayMeta = useCallback(
    (day: number, patch: Partial<DayPlanMeta>) => {
      updateActiveTrip((trip) => ({
        ...trip,
        dayMeta: {
          ...trip.dayMeta,
          [day]: {
            day,
            title: trip.dayMeta[day]?.title ?? `Day ${day}`,
            summary: trip.dayMeta[day]?.summary ?? '',
            ...patch,
          },
        },
      }));
    },
    [updateActiveTrip]
  );

  const addDay = useCallback(() => {
    let createdDay = 1;
    updateActiveTrip((trip) => {
      createdDay = trip.dayCount + 1;
      return {
        ...trip,
        dayCount: createdDay,
        dayMeta: {
          ...trip.dayMeta,
          [createdDay]: {
            day: createdDay,
            title: `Day ${createdDay} Scenic Drive`,
            summary: '',
          },
        },
      };
    });
    return createdDay;
  }, [updateActiveTrip]);

  const setModifiers = useCallback(
    (patch: Partial<RouteModifiers>) => {
      updateActiveTrip((trip) => ({
        ...trip,
        modifiers: { ...trip.modifiers, ...patch },
      }));
    },
    [updateActiveTrip]
  );

  const setUnitSystem = useCallback(
    (unitSystem: UnitSystem) => {
      updateActiveTrip((trip) => ({ ...trip, unitSystem }));
    },
    [updateActiveTrip]
  );

  return {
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
  };
}
