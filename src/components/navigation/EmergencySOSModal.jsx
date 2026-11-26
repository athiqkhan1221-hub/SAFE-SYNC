import React, { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  MapPin,
  PhoneCall,
  Share2,
  Shield,
  Siren,
  X,
} from 'lucide-react';
import { haversineDistanceMeters } from '../../utils/geoUtils.js';

export function EmergencySOSModal({
  open,
  onClose,
  userPosition,
  startLocation,
  corridorFacilities = [],
}) {
  const [copied, setCopied] = useState(false);

  const activeCoords = useMemo(() => {
    if (userPosition && typeof userPosition.lat === 'number') {
      return {
        lat: userPosition.lat,
        lng: userPosition.lng,
        source: 'Live GPS',
      };
    }
    if (startLocation && typeof startLocation.lat === 'number') {
      return {
        lat: startLocation.lat,
        lng: startLocation.lng,
        source: 'Route Origin',
      };
    }
    return null;
  }, [userPosition, startLocation]);

  const nearestSupport = useMemo(() => {
    if (!corridorFacilities || corridorFacilities.length === 0) {
      return { police: null, hospital: null };
    }
    let nearestPolice = null;
    let nearestHospital = null;

    for (const f of corridorFacilities) {
      const dist = activeCoords
        ? Math.round(
            haversineDistanceMeters(activeCoords.lat, activeCoords.lng, f.lat, f.lng)
          )
        : f.minDistanceFromCorridorMeters ?? f.distanceFromRouteMeters ?? null;

      if (f.category === 'police') {
        if (!nearestPolice || (dist !== null && dist < nearestPolice.dist)) {
          nearestPolice = { ...f, dist };
        }
      } else if (f.category === 'hospital' || f.category === 'clinic') {
        if (!nearestHospital || (dist !== null && dist < nearestHospital.dist)) {
          nearestHospital = { ...f, dist };
        }
      }
    }
    return { police: nearestPolice, hospital: nearestHospital };
  }, [corridorFacilities, activeCoords]);

  if (!open) return null;

  const osmLink = activeCoords
    ? `https://www.openstreetmap.org/?mlat=${activeCoords.lat.toFixed(
        5
      )}&mlon=${activeCoords.lng.toFixed(5)}#map=17/${activeCoords.lat.toFixed(
        5
      )}/${activeCoords.lng.toFixed(5)}`
    : null;

  const shareText = activeCoords
    ? `Emergency SOS from SafeRoute AI. My ${activeCoords.source} coordinates: ${activeCoords.lat.toFixed(
        5
      )}, ${activeCoords.lng.toFixed(5)} — Map: ${osmLink}`
    : 'Emergency SOS from SafeRoute AI. Need immediate assistance.';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'SafeRoute AI Emergency SOS',
          text: shareText,
          url: osmLink || undefined,
        });
        return;
      } catch {
        // user cancelled or share unavailable; fallback to copy
      }
    }
    handleCopy();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Emergency SOS Assistance"
      className="fixed inset-0 z-[1200] flex items-center justify-center bg-[#030407]/85 p-4 backdrop-blur-md"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#1558c9] bg-[#070b14] p-5 shadow-[0_24px_70px_rgba(21,88,201,0.35)]">
        <div className="flex items-start justify-between gap-3 border-b border-[#1558c9]/25 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#1558c9] bg-[#1558c9]/25 text-[#f3f7ff]">
              <Siren className="h-5 w-5 text-[#7aa8f5]" />
            </div>
            <div>
              <h2 className="font-headline text-base font-bold text-[#f3f7ff]">
                Emergency SOS
              </h2>
              <p className="text-xs text-[#9eb5de]">
                Quick emergency dial &amp; location sharing
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close SOS panel"
            className="rounded-lg p-1.5 text-[#9eb5de] hover:bg-[#1558c9]/20 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {/* Emergency Dial Numbers */}
          <div className="grid grid-cols-3 gap-2">
            <a
              href="tel:112"
              className="flex flex-col items-center justify-center rounded-xl border border-[#1558c9] bg-[#1558c9] py-2.5 text-center text-xs font-semibold text-[#f3f7ff] transition-colors hover:bg-[#1e66e0]"
            >
              <PhoneCall className="mb-1 h-4 w-4" />
              <span>Call 112</span>
              <span className="text-[10px] font-normal text-[#dce8ff]">
                Emergency
              </span>
            </a>

            <a
              href="tel:100"
              className="flex flex-col items-center justify-center rounded-xl border border-[#1558c9]/45 bg-[#030407] py-2.5 text-center text-xs font-semibold text-[#f3f7ff] transition-colors hover:border-[#1558c9]"
            >
              <Shield className="mb-1 h-4 w-4 text-[#7aa8f5]" />
              <span>Call 100</span>
              <span className="text-[10px] font-normal text-[#9eb5de]">
                Police
              </span>
            </a>

            <a
              href="tel:108"
              className="flex flex-col items-center justify-center rounded-xl border border-[#1558c9]/45 bg-[#030407] py-2.5 text-center text-xs font-semibold text-[#f3f7ff] transition-colors hover:border-[#1558c9]"
            >
              <Building2 className="mb-1 h-4 w-4 text-[#7aa8f5]" />
              <span>Call 108</span>
              <span className="text-[10px] font-normal text-[#9eb5de]">
                Ambulance
              </span>
            </a>
          </div>

          {/* Current Coordinates & Share */}
          <div className="rounded-xl border border-[#1558c9]/30 bg-[#030407] p-3 text-xs">
            <div className="flex items-center gap-1.5 font-medium text-[#c8dcff]">
              <MapPin className="h-3.5 w-3.5 text-[#7aa8f5]" />
              <span>
                {activeCoords
                  ? `${activeCoords.source}: ${activeCoords.lat.toFixed(
                      5
                    )}, ${activeCoords.lng.toFixed(5)}`
                  : 'GPS coordinates unavailable — allow location access or copy message'}
              </span>
            </div>

            <div className="mt-2.5 flex gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#1558c9]/45 bg-[#070b14] px-3 py-2 text-xs font-medium text-[#f3f7ff] hover:border-[#1558c9]"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-[#7aa8f5]" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-[#7aa8f5]" />
                )}
                <span>{copied ? 'Copied' : 'Copy Location'}</span>
              </button>

              <button
                type="button"
                onClick={handleShare}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1558c9] px-3 py-2 text-xs font-semibold text-[#f3f7ff] hover:bg-[#1e66e0]"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Share SOS</span>
              </button>
            </div>
          </div>

          {/* Nearest Mapped Support from OSM */}
          {(nearestSupport.police || nearestSupport.hospital) && (
            <div className="space-y-1.5 rounded-xl border border-[#1558c9]/25 bg-[#030407]/85 p-3 text-xs">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#7aa8f5]">
                Nearest Mapped OSM Support (Hours Unverified)
              </p>
              {nearestSupport.police && (
                <p className="text-[#c8dcff]">
                  Police: <strong className="text-[#f3f7ff]">{nearestSupport.police.name}</strong>
                  {typeof nearestSupport.police.dist === 'number' &&
                    ` (~${nearestSupport.police.dist} m)`}
                </p>
              )}
              {nearestSupport.hospital && (
                <p className="text-[#c8dcff]">
                  Medical: <strong className="text-[#f3f7ff]">{nearestSupport.hospital.name}</strong>
                  {typeof nearestSupport.hospital.dist === 'number' &&
                    ` (~${nearestSupport.hospital.dist} m)`}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
