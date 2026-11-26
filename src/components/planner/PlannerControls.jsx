import React from 'react';
import {
  ArrowUpDown,
  Loader2,
  MoonStar,
  Navigation,
  RotateCcw,
  Sun,
} from 'lucide-react';
import { LocationInput } from './LocationInput';
import { ErrorBanner } from '../common/ErrorBanner';

export function PlannerControls({
  startLocation,
  setStartLocation,
  destination,
  setDestination,
  travelMode,
  setTravelMode,
  onUseCurrentLocation,
  locatingGps,
  geoError,
  onClearGeoError,
  onSwap,
  onFindRoutes,
  onReset,
  loadingStage,
  isLoading,
  routeError,
  onClearRouteError,
}) {
  const handleSubmit = (e) => {
    e.preventDefault();
    onFindRoutes();
  };

  const buttonLabel =
    loadingStage === 'routing'
      ? 'Calculating OSRM Routes...'
      : loadingStage === 'auditing'
        ? 'Auditing OpenStreetMap Facilities...'
        : 'Find Safe Routes';

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-2xl border border-[#1558c9]/30 bg-[#070b14] p-4 sm:p-5 shadow-[0_14px_40px_rgba(3,4,7,0.75)]"
    >
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-headline text-base font-bold tracking-wide text-[#f3f7ff]">
            Route Parameters
          </h2>
          <p className="text-xs text-[#9eb5de]/80">
            Search globally or enter coordinates (lat, lng)
          </p>
        </div>

        {(startLocation || destination) && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 rounded-lg border border-[#1558c9]/30 px-2.5 py-1 text-xs text-[#9eb5de] transition-colors hover:border-[#1558c9] hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Location Inputs */}
      <div className="space-y-3">
        <LocationInput
          id="start-location-input"
          label="Starting Location"
          placeholder="Search starting point or use GPS..."
          value={startLocation}
          onSelect={setStartLocation}
          onClear={() => setStartLocation(null)}
          showGpsButton
          onUseCurrentLocation={onUseCurrentLocation}
          locatingGps={locatingGps}
        />

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onSwap}
            disabled={!startLocation && !destination}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1558c9]/25 bg-[#030407] px-2.5 py-1 text-[11px] font-medium text-[#9eb5de] transition-colors hover:border-[#1558c9] hover:text-[#f3f7ff] disabled:opacity-40"
          >
            <ArrowUpDown className="h-3 w-3 text-[#7aa8f5]" />
            <span>Swap Locations</span>
          </button>
        </div>

        <LocationInput
          id="destination-input"
          label="Destination"
          placeholder="Search destination address or landmark..."
          value={destination}
          onSelect={setDestination}
          onClear={() => setDestination(null)}
        />
      </div>

      {/* Day / Night Travel Selection */}
      <div className="space-y-1.5">
        <span className="block text-xs font-medium tracking-wide text-[#c8dcff]">
          Travel Time Context
        </span>
        <div
          role="radiogroup"
          aria-label="Travel time context"
          className="grid grid-cols-2 gap-2 rounded-xl border border-[#1558c9]/25 bg-[#030407] p-1"
        >
          <button
            type="button"
            role="radio"
            aria-checked={travelMode === 'day'}
            onClick={() => setTravelMode('day')}
            className={`inline-flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-medium transition-all ${travelMode === 'day'
                ? 'bg-[#1558c9] text-[#f3f7ff] shadow-[0_0_16px_rgba(21,88,201,0.4)]'
                : 'text-[#9eb5de] hover:text-[#f3f7ff]'
              }`}
          >
            <Sun className="h-3.5 w-3.5" />
            <span>Day Mode</span>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={travelMode === 'night'}
            onClick={() => setTravelMode('night')}
            className={`inline-flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-medium transition-all ${travelMode === 'night'
                ? 'bg-[#1558c9] text-[#f3f7ff] shadow-[0_0_16px_rgba(21,88,201,0.4)]'
                : 'text-[#9eb5de] hover:text-[#f3f7ff]'
              }`}
          >
            <MoonStar className="h-3.5 w-3.5" />
            <span>Night Mode</span>
          </button>
        </div>
        <p className="text-[11px] leading-snug text-[#667fab]">
          {travelMode === 'night'
            ? 'Night Mode increases weight for mapped streetlights and public facilities; incomplete OSM lighting data does not establish actual illumination.'
            : 'Day Mode balances mapped civic/emergency facilities alongside route distance and travel efficiency.'}
        </p>
      </div>

      {/* Errors */}
      <ErrorBanner
        title="Location Access Notice"
        message={geoError}
        onDismiss={onClearGeoError}
      />
      <ErrorBanner
        title="Route Calculation Notice"
        message={routeError}
        onDismiss={onClearRouteError}
        actionLabel={startLocation && destination ? 'Retry' : null}
        onAction={onFindRoutes}
      />

      {/* Submit CTA */}
      <button
        type="submit"
        disabled={isLoading || !startLocation || !destination}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1558c9] px-5 py-3 text-sm font-semibold text-[#f3f7ff] shadow-[0_0_24px_rgba(21,88,201,0.4)] transition-all hover:bg-[#1e66e0] disabled:cursor-not-allowed disabled:bg-[#1558c9]/35 disabled:text-[#9eb5de] disabled:shadow-none"
      >
        {isLoading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Navigation className="h-4 w-4" />
        )}
        <span>{buttonLabel}</span>
      </button>
    </form>
  );
}
