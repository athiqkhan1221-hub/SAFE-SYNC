import { useCallback, useState } from 'react';
import { reverseGeocode } from '../services/geocodingService';

/**
 * Browser Geolocation API hook with clear, user-facing error handling.
 */
export function useGeolocation() {
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState(null);

  const getCurrentPosition = useCallback(async () => {
    setError(null);

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      const msg =
        'Geolocation is not supported by this browser. Please enter your starting location manually.';
      setError(msg);
      throw new Error(msg);
    }

    setLocating(true);
    try {
      const position = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 12000,
          maximumAge: 60000,
        });
      });

      const { latitude, longitude, accuracy } = position.coords;
      const place = await reverseGeocode(latitude, longitude);

      return {
        lat: latitude,
        lng: longitude,
        accuracy: Math.round(accuracy || 0),
        label: place.label,
        shortLabel: place.shortLabel,
        isCurrentLocation: true,
      };
    } catch (err) {
      let friendlyMessage =
        'Unable to retrieve your GPS location. Please enter your starting point manually.';

      if (err && typeof err.code === 'number') {
        if (err.code === 1) {
          friendlyMessage =
            'Location permission was denied. Enable browser location access or type your starting address manually.';
        } else if (err.code === 2) {
          friendlyMessage =
            'GPS position is currently unavailable. Check device location services or search for your location manually.';
        } else if (err.code === 3) {
          friendlyMessage =
            'Location request timed out. Please try again or enter your starting location manually.';
        }
      }

      setError(friendlyMessage);
      throw new Error(friendlyMessage);
    } finally {
      setLocating(false);
    }
  }, []);

  const clearGeoError = useCallback(() => setError(null), []);

  return { locating, geoError: error, getCurrentPosition, clearGeoError };
}
