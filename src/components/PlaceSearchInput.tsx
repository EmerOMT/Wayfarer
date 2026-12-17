import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { Loader2, MapPin, Plus, RotateCw, Search, X } from 'lucide-react';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
import { ScenicCategory, TripStop } from '../types/trip';
import { notifyIfQuotaError } from '../utils/formatters';

interface PlaceSearchInputProps {
  dayCount: number;
  selectedDay: number;
  onSelectedDayChange: (day: number) => void;
  onAddStop: (stop: Omit<TripStop, 'id' | 'cachedAt'>) => void;
}

export const PlaceSearchInput: React.FC<PlaceSearchInputProps> = ({
  dayCount,
  selectedDay,
  onSelectedDayChange,
  onAddStop,
}) => {
  const placesLib = useMapsLibrary('places');
  const [inputValue, setInputValue] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [isFetchingDetails, setIsFetchingDetails] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const { suggestions, isLoading, error, retry, resetSession } =
    useAutocompleteSuggestions(inputValue);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [suggestions.length]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;

      setIsFetchingDetails(true);
      setDetailError(null);

      try {
        const place = suggestion.placePrediction.toPlace();
        await place.fetchFields({
          fields: [
            'id',
            'displayName',
            'formattedAddress',
            'location',
            'googleMapsURI',
            'primaryType',
          ],
        });

        const loc = place.location;
        if (!loc) {
          setDetailError('Selected place has no map coordinates.');
          setIsFetchingDetails(false);
          return;
        }

        const primaryType = (place.primaryType ?? '').toLowerCase();
        let inferredCategory: ScenicCategory = 'Overlook';
        if (primaryType.includes('park') || primaryType.includes('nature')) {
          inferredCategory = 'National Park';
        } else if (
          primaryType.includes('restaurant') ||
          primaryType.includes('cafe') ||
          primaryType.includes('bakery')
        ) {
          inferredCategory = 'Food & Coffee';
        } else if (
          primaryType.includes('hotel') ||
          primaryType.includes('lodging') ||
          primaryType.includes('campground')
        ) {
          inferredCategory = 'Overnight Stay';
        } else if (primaryType.includes('beach') || primaryType.includes('coast')) {
          inferredCategory = 'Coastal Pullout';
        } else if (primaryType.includes('trail') || primaryType.includes('hiking')) {
          inferredCategory = 'Trailhead';
        } else if (primaryType.includes('locality') || primaryType.includes('museum')) {
          inferredCategory = 'Historic Town';
        }

        onAddStop({
          placeId: place.id,
          name:
            place.displayName ||
            suggestion.placePrediction.mainText?.text ||
            suggestion.placePrediction.text.text,
          address:
            place.formattedAddress ||
            suggestion.placePrediction.secondaryText?.text ||
            '',
          lat: loc.lat(),
          lng: loc.lng(),
          day: selectedDay,
          category: inferredCategory,
          stayMinutes: inferredCategory === 'Overnight Stay' ? 720 : 45,
          bestTime: 'Anytime',
          note: '',
          googleMapsURI: place.googleMapsURI ?? undefined,
        });

        setInputValue('');
        setIsOpen(false);
        resetSession();
      } catch (err: unknown) {
        notifyIfQuotaError(err);
        console.error('Place detail fetch failed:', err);
        setDetailError('Could not load details for that place.');
      } finally {
        setIsFetchingDetails(false);
      }
    },
    [placesLib, selectedDay, onAddStop, resetSession]
  );

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || suggestions.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % suggestions.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlightedIndex(
        (prev) => (prev - 1 + suggestions.length) % suggestions.length
      );
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const target = suggestions[highlightedIndex];
      if (target) {
        void handleSelectSuggestion(target);
      }
    } else if (event.key === 'Escape') {
      setIsOpen(false);
    }
  };

  const showDropdown =
    isOpen &&
    inputValue.trim().length >= 2 &&
    (suggestions.length > 0 || isLoading || Boolean(error));

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-stretch gap-2">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="text"
            value={inputValue}
            onChange={(e) => {
              setInputValue(e.target.value);
              setDetailError(null);
              setIsOpen(true);
            }}
            onFocus={() => setIsOpen(true)}
            onKeyDown={handleKeyDown}
            disabled={!placesLib || isFetchingDetails}
            placeholder={
              placesLib
                ? 'Search a city, viewpoint, or park to add...'
                : 'Loading place search...'
            }
            aria-label="Search for a road-trip stop"
            className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15 disabled:bg-slate-50"
          />
          {(isLoading || isFetchingDetails) && (
            <Loader2
              className="absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-teal-700"
              aria-hidden="true"
            />
          )}
          {!isLoading && !isFetchingDetails && inputValue.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setInputValue('');
                setDetailError(null);
                resetSession();
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <select
          aria-label="Target day for added stop"
          value={selectedDay}
          onChange={(e) => onSelectedDayChange(Number(e.target.value))}
          className="h-10 shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
        >
          {Array.from({ length: dayCount }, (_, i) => i + 1).map((d) => (
            <option key={d} value={d}>
              Add to Day {d}
            </option>
          ))}
        </select>
      </div>

      {detailError && (
        <p role="alert" className="mt-1.5 text-xs text-rose-700">
          {detailError}
        </p>
      )}

      {showDropdown && (
        <div className="absolute left-0 right-0 top-full z-30 mt-1.5 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
          {error ? (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 px-3.5 py-3 text-xs text-rose-800"
            >
              <span>Unable to fetch place suggestions right now.</span>
              <button
                type="button"
                onClick={retry}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <RotateCw className="h-3 w-3" />
                Retry
              </button>
            </div>
          ) : suggestions.length === 0 && isLoading ? (
            <div className="px-3.5 py-3 text-xs text-slate-500">
              Searching places...
            </div>
          ) : (
            <>
              <ul
                role="listbox"
                aria-label="Place suggestions"
                className="max-h-64 divide-y divide-slate-100 overflow-y-auto"
              >
                {suggestions.map((suggestion, idx) => {
                  const pred = suggestion.placePrediction;
                  if (!pred) return null;
                  const main = pred.mainText?.text ?? pred.text.text;
                  const secondary = pred.secondaryText?.text ?? '';
                  const isActive = idx === highlightedIndex;

                  return (
                    <li key={pred.placeId || pred.text.text} role="option" aria-selected={isActive}>
                      <button
                        type="button"
                        onMouseEnter={() => setHighlightedIndex(idx)}
                        onClick={() => void handleSelectSuggestion(suggestion)}
                        className={`flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors ${
                          isActive ? 'bg-slate-50' : 'bg-white hover:bg-slate-50'
                        }`}
                      >
                        <MapPin
                          className="mt-0.5 h-4 w-4 shrink-0 text-teal-700"
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium text-slate-900">
                            {main}
                          </div>
                          {secondary && (
                            <div className="truncate text-xs text-slate-500">
                              {secondary}
                            </div>
                          )}
                        </div>
                        <Plus
                          className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
                          aria-hidden="true"
                        />
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="flex items-center justify-end border-t border-slate-100 bg-slate-50/70 px-3 py-1.5 text-[11px] text-slate-400">
                Powered by Google
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
