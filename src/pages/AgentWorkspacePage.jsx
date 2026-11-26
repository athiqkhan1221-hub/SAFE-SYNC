import React, { useState } from 'react';
import { BarChart3, Bot, Map as MapIcon } from 'lucide-react';
import { useAgentChat } from '../hooks/useAgentChat.js';
import { AgentChatPanel } from '../components/agent/AgentChatPanel.jsx';
import { SafetyMap } from '../components/map/SafetyMap.jsx';
import { RouteComparisonPanel } from '../components/planner/RouteComparisonPanel.jsx';

export function AgentWorkspacePage() {
  const {
    messages,
    isThinking,
    liveActivity,
    mapState,
    agentState,
    backendStatus,
    locatingGps,
    geoError,
    clearGeoError,
    sendMessage,
    grantBrowserGpsAndContinue,
    selectRoute,
    startNewJourney,
  } = useAgentChat();

  const [rightTab, setRightTab] = useState('map'); // 'map' | 'evidence'
  const [mobilePane, setMobilePane] = useState('chat'); // 'chat' | 'map' | 'evidence'

  const loadingStage = isThinking ? 'auditing' : 'idle';
  const hasRoutes = (mapState.routes || []).length > 0;

  return (
    <main className="animate-fade-slide-up mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
      {/* Mobile View Switcher */}
      <div className="mb-4 grid grid-cols-3 gap-1.5 rounded-xl border border-[#1558c9]/30 bg-[#070b14] p-1 lg:hidden">
        <button
          type="button"
          onClick={() => setMobilePane('chat')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium ${
            mobilePane === 'chat'
              ? 'bg-[#1558c9] text-[#f3f7ff]'
              : 'text-[#9eb5de]'
          }`}
        >
          <Bot className="h-3.5 w-3.5" />
          <span>Agent</span>
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('map')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium ${
            mobilePane === 'map'
              ? 'bg-[#1558c9] text-[#f3f7ff]'
              : 'text-[#9eb5de]'
          }`}
        >
          <MapIcon className="h-3.5 w-3.5" />
          <span>Map</span>
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('evidence')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium ${
            mobilePane === 'evidence'
              ? 'bg-[#1558c9] text-[#f3f7ff]'
              : 'text-[#9eb5de]'
          }`}
        >
          <BarChart3 className="h-3.5 w-3.5" />
          <span>Evidence</span>
        </button>
      </div>

      {/* Main Conversational Agent + Supporting Map Split */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Primary Conversational Agent Interface */}
        <div
          className={`lg:col-span-6 xl:col-span-5 ${
            mobilePane === 'chat' ? 'block' : 'hidden lg:block'
          }`}
        >
          <AgentChatPanel
            messages={messages}
            isThinking={isThinking}
            liveActivity={liveActivity}
            agentState={agentState}
            backendStatus={backendStatus}
            locatingGps={locatingGps}
            geoError={geoError}
            onClearGeoError={clearGeoError}
            onSendMessage={(text) => sendMessage(text)}
            onGrantBrowserGps={grantBrowserGpsAndContinue}
            onNewJourney={startNewJourney}
          />
        </div>

        {/* Supporting Agent-Controlled Map & Evidence Workspace */}
        <div
          className={`space-y-4 lg:col-span-6 xl:col-span-7 ${
            mobilePane !== 'chat' ? 'block' : 'hidden lg:block'
          }`}
        >
          {/* Desktop Switcher between Map and Route Comparison */}
          <div className="hidden items-center justify-between rounded-xl border border-[#1558c9]/25 bg-[#070b14] px-3 py-2 lg:flex">
            <span className="text-xs font-medium text-[#c8dcff]">
              Agent-Controlled Map &amp; Evidence Surface
            </span>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setRightTab('map')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                  rightTab === 'map'
                    ? 'bg-[#1558c9] text-[#f3f7ff]'
                    : 'text-[#9eb5de] hover:text-white'
                }`}
              >
                <MapIcon className="h-3.5 w-3.5" />
                <span>Interactive Map</span>
              </button>
              <button
                type="button"
                onClick={() => setRightTab('evidence')}
                disabled={!hasRoutes}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-medium transition-colors disabled:opacity-40 ${
                  rightTab === 'evidence'
                    ? 'bg-[#1558c9] text-[#f3f7ff]'
                    : 'text-[#9eb5de] hover:text-white'
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                <span>Route Comparison ({mapState.routes.length})</span>
              </button>
            </div>
          </div>

          {/* Map View */}
          {(mobilePane === 'map' || rightTab === 'map') && (
            <SafetyMap
              startLocation={mapState.startLocation}
              destination={mapState.destination}
              routes={mapState.routes}
              corridorFacilities={mapState.corridorFacilities}
              selectedRouteId={mapState.selectedRouteId}
              focusCategory={mapState.focusCategory}
              onSelectRoute={selectRoute}
              loadingStage={loadingStage}
              overpassResult={mapState.overpassResult}
            />
          )}

          {/* Evidence Comparison View */}
          {(mobilePane === 'evidence' || rightTab === 'evidence') &&
            hasRoutes &&
            mapState.comparison && (
              <RouteComparisonPanel
                comparison={mapState.comparison}
                selectedRouteId={mapState.selectedRouteId}
                onSelectRoute={selectRoute}
                onRetryAudit={() =>
                  sendMessage('The facility or route check failed. Please try again.')
                }
                overpassResult={mapState.overpassResult}
                loadingStage={loadingStage}
              />
            )}
        </div>
      </div>
    </main>
  );
}
