import React from 'react';
import { Copy, Loader2, Map, Plus, Trash2 } from 'lucide-react';
import { STARTER_TEMPLATES } from '../data/starterTemplates';
import { RoadTrip, StarterTemplate } from '../types/trip';

interface SavedTripsViewProps {
  trips: RoadTrip[];
  activeTripId: string;
  loadingTemplateId: string | null;
  templateError: string | null;
  onSelectTrip: (tripId: string) => void;
  onCreateTrip: () => void;
  onDuplicateTrip: (tripId: string) => void;
  onDeleteTrip: (tripId: string) => void;
  onLoadStarterTemplate: (template: StarterTemplate) => void;
}

export const SavedTripsView: React.FC<SavedTripsViewProps> = ({
  trips,
  activeTripId,
  loadingTemplateId,
  templateError,
  onSelectTrip,
  onCreateTrip,
  onDuplicateTrip,
  onDeleteTrip,
  onLoadStarterTemplate,
}) => {
  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Saved Road Trips
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Stored locally in your browser for quick return access.
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateTrip}
          className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          New Blank Trip
        </button>
      </div>

      <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
        {trips.map((trip) => {
          const isCurrent = trip.id === activeTripId;
          const updatedLabel = new Date(trip.updatedAt).toLocaleDateString(
            'en-US',
            { month: 'short', day: 'numeric' }
          );

          return (
            <div
              key={trip.id}
              className={`flex items-center justify-between gap-3 p-3.5 transition-colors ${
                isCurrent ? 'bg-teal-50/50' : 'hover:bg-slate-50'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectTrip(trip.id)}
                className="min-w-0 flex-1 text-left"
              >
                <div className="flex items-center gap-2">
                  <span className="truncate font-display text-sm font-semibold text-slate-900">
                    {trip.title}
                  </span>
                  {isCurrent && (
                    <span className="text-[11px] font-medium text-teal-800 whitespace-nowrap">
                      · Active
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                  <span className="font-mono text-[11px] tabular-nums">
                    {trip.stops.length}{' '}
                    {trip.stops.length === 1 ? 'stop' : 'stops'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[11px] tabular-nums">
                    {trip.dayCount} {trip.dayCount === 1 ? 'day' : 'days'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Updated {updatedLabel}</span>
                </div>
              </button>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => onDuplicateTrip(trip.id)}
                  aria-label={`Duplicate ${trip.title}`}
                  title="Duplicate trip"
                  className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteTrip(trip.id)}
                  aria-label={`Delete ${trip.title}`}
                  title="Delete trip"
                  className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Starter Scenic Routes */}
      <div className="space-y-3">
        <div>
          <h3 className="font-display text-xs font-semibold text-slate-700">
            Starter Scenic Routes
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Creates a new itinerary by looking up live stops via Google Maps
            Places.
          </p>
        </div>

        {templateError && (
          <div
            role="alert"
            className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
          >
            {templateError}
          </div>
        )}

        <div className="space-y-2">
          {STARTER_TEMPLATES.map((template) => {
            const isBusy = loadingTemplateId === template.id;
            return (
              <div
                key={template.id}
                className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Map
                      className="h-3.5 w-3.5 shrink-0 text-teal-800"
                      aria-hidden="true"
                    />
                    <span className="font-display text-sm font-semibold text-slate-900">
                      {template.title}
                    </span>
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

                <button
                  type="button"
                  disabled={loadingTemplateId !== null}
                  onClick={() => onLoadStarterTemplate(template)}
                  className="shrink-0 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-teal-800 hover:border-teal-700 hover:bg-teal-50/50 disabled:opacity-60 whitespace-nowrap"
                >
                  {isBusy ? (
                    <span className="inline-flex items-center gap-1">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Loading
                    </span>
                  ) : (
                    'Load Route'
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
