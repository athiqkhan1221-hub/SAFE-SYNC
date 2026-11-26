import React from 'react';
import { Compass, MapPinned, ShieldCheck } from 'lucide-react';
import { useGeolocation } from '../hooks/useGeolocation';
import { useRoutePlanner } from '../hooks/useRoutePlanner';
import { PlannerControls } from '../components/planner/PlannerControls';
import { RouteAlternativesList } from '../components/planner/RouteAlternativesList';
import { RouteComparisonPanel } from '../components/planner/RouteComparisonPanel';
import { AIExplanationPanel } from '../components/planner/AIExplanationPanel';
import { SafetyMap } from '../components/map/SafetyMap';

export function PlannerPage() {
  const { locating, geoError, getCurrentPosition, clearGeoError } =
    useGeolocation();

  const {
    startLocation,
    setStartLocation,
    destination,
    setDestination,
    travelMode,
    setTravelMode,
    selectedRouteId,
    setSelectedRouteId,
    loadingStage,
    isLoading,
    routeError,
    setRouteError,
    hasSearched,
    overpassResult,
    comparison,
    explanation,
    calculateSafeRoutes,
    retryFacilityAudit,
    swapLocations,
    resetPlanner,
  } = useRoutePlanner();

  const handleUseCurrentLocation = async () => {
    try {
      const gpsPlace = await getCurrentPosition();
      setStartLocation(gpsPlace);
    } catch {
      // Error state is handled inside useGeolocation
    }
  };

  const hasRoutes = comparison.routes.length > 0;

  return (
    <main className="animate-fade-slide-up mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      {/* Dashboard Header */}
      <div className="mb-6 flex flex-col justify-between gap-4 border-b border-[#1558c9]/20 pb-5 sm:flex-row sm:items-end">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#7aa8f5]">
            Geographic Safety Navigation Workspace
          </span>
          <h1 className="font-headline mt-1 text-2xl font-bold tracking-wide text-[#f3f7ff] sm:text-3xl">
            SafeRoute Route Planner
          </h1>
        </div>

        <div className="inline-flex items-center gap-2 rounded-xl border border-[#1558c9]/30 bg-[#070b14] px-3.5 py-2 text-xs text-[#9eb5de]">
          <ShieldCheck className="h-4 w-4 text-[#7aa8f5]" />
          <span>Live OSRM Routing &amp; OpenStreetMap Overpass Audit</span>
        </div>
      </div>

      {/* Top Grid: Sidebar Controls + Interactive Map */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-5 xl:col-span-4">
          <PlannerControls
            startLocation={startLocation}
            setStartLocation={setStartLocation}
            destination={destination}
            setDestination={setDestination}
            travelMode={travelMode}
            setTravelMode={setTravelMode}
            onUseCurrentLocation={handleUseCurrentLocation}
            locatingGps={locating}
            geoError={geoError}
            onClearGeoError={clearGeoError}
            onSwap={swapLocations}
            onFindRoutes={() => calculateSafeRoutes()}
            onReset={resetPlanner}
            loadingStage={loadingStage}
            isLoading={isLoading}
            routeError={routeError}
            onClearRouteError={() => setRouteError(null)}
          />

          <RouteAlternativesList
            comparison={comparison}
            selectedRouteId={selectedRouteId}
            onSelectRoute={setSelectedRouteId}
            onRetryAudit={retryFacilityAudit}
            loadingStage={loadingStage}
          />

          {/* Clear Empty State before first search */}
          {!hasSearched && !hasRoutes && (
            <div className="rounded-2xl border border-dashed border-[#1558c9]/35 bg-[#070b14]/60 p-5 text-center">
              <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-[#1558c9]/35 bg-[#1558c9]/15 text-[#7aa8f5]">
                <Compass className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-semibold text-[#f3f7ff]">
                Ready for Route Analysis
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#9eb5de]">
                Select any starting location (or use GPS) and destination above,
                choose Daytime or Nighttime travel, then select{' '}
                <strong className="text-[#c8dcff]">Find Safe Routes</strong> to
                compare OSRM alternatives and mapped OpenStreetMap facilities.
              </p>
            </div>
          )}

          {hasSearched && !isLoading && !hasRoutes && !routeError && (
            <div className="rounded-2xl border border-[#1558c9]/35 bg-[#070b14] p-5 text-center">
              <MapPinned className="mx-auto mb-2 h-5 w-5 text-[#7aa8f5]" />
              <p className="text-xs text-[#9eb5de]">
                No route geometry available for this query. Try adjusting your
                start or destination.
              </p>
            </div>
          )}
        </div>

        {/* Interactive Map Column */}
        <div className="lg:col-span-7 xl:col-span-8">
          <SafetyMap
            startLocation={startLocation}
            destination={destination}
            routes={comparison.routes}
            corridorFacilities={comparison.corridorFacilities}
            selectedRouteId={selectedRouteId}
            onSelectRoute={setSelectedRouteId}
            loadingStage={loadingStage}
            overpassResult={overpassResult}
          />
        </div>
      </div>

      {/* Bottom Intelligence & Comparison Panels */}
      {hasRoutes && (
        <div className="mt-6 space-y-6">
          <AIExplanationPanel
            explanation={explanation}
            loadingStage={loadingStage}
          />

          <RouteComparisonPanel
            comparison={comparison}
            selectedRouteId={selectedRouteId}
            onSelectRoute={setSelectedRouteId}
            onRetryAudit={retryFacilityAudit}
            overpassResult={overpassResult}
            loadingStage={loadingStage}
          />
        </div>
      )}
    </main>
  );
}
