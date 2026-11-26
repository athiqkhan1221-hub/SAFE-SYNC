import React, { useEffect, useRef, useState } from 'react';
import { Check, Crosshair, Loader2, MapPin, Search, X } from 'lucide-react';
import { searchPlaces } from '../../services/geocodingService';

export function LocationInput({
  id,
  label,
  placeholder,
  value,
  onSelect,
  onClear,
  showGpsButton = false,
  onUseCurrentLocation,
  locatingGps = false,
}) {
  const [draftQuery, setDraftQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const containerRef = useRef(null);
  const debounceRef = useRef(null);
  const abortRef = useRef(null);

  const query = value ? value.shortLabel : draftQuery;

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleOutsideClick(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Debounced Nominatim place search when user is typing an unresolved query
  useEffect(() => {
    if (value) return;

    const trimmed = draftQuery.trim();
    if (trimmed.length < 2) return;

    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;

      setSearching(true);
      setSearchError(null);
      try {
        const found = await searchPlaces(trimmed, {
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setResults(found);
        setDropdownOpen(true);
        if (found.length === 0) {
          setSearchError(
            'No matching places found. Try a street, landmark, city, or "lat, lng".'
          );
        }
      } catch (err) {
        if (err?.name === 'AbortError') return;
        setSearchError(err?.message || 'Unable to search locations.');
        setResults([]);
        setDropdownOpen(true);
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 420);

    return () => {
      clearTimeout(debounceRef.current);
    };
  }, [draftQuery, value]);

  const handleInputChange = (e) => {
    const nextVal = e.target.value;
    setDraftQuery(nextVal);
    if (value) {
      onClear();
    }
    if (nextVal.trim().length < 2) {
      clearTimeout(debounceRef.current);
      if (abortRef.current) abortRef.current.abort();
      setResults([]);
      setSearchError(null);
      setSearching(false);
      setDropdownOpen(false);
    }
  };

  const handleSelectItem = (item) => {
    setDraftQuery(item.shortLabel);
    setDropdownOpen(false);
    setSearchError(null);
    onSelect(item);
  };

  const handleClearClick = () => {
    clearTimeout(debounceRef.current);
    if (abortRef.current) abortRef.current.abort();
    setDraftQuery('');
    setResults([]);
    setSearchError(null);
    setSearching(false);
    setDropdownOpen(false);
    onClear();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && dropdownOpen && results.length > 0) {
      e.preventDefault();
      handleSelectItem(results[0]);
    } else if (e.key === 'Escape') {
      setDropdownOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      <div className="flex items-center justify-between">
        <label
          htmlFor={id}
          className="text-xs font-medium tracking-wide text-[#c8dcff]"
        >
          {label}
        </label>
        {value && (
          <span className="inline-flex items-center gap-1 text-[10px] text-[#7aa8f5]">
            <Check className="h-3 w-3" />
            <span>
              {value.lat.toFixed(4)}, {value.lng.toFixed(4)}
            </span>
          </span>
        )}
      </div>

      <div className="relative flex items-center gap-2">
        <div className="relative flex-1">
          <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7aa8f5]" />
          <input
            id={id}
            type="text"
            value={query}
            onChange={handleInputChange}
            onFocus={() => {
              if (!value && (results.length > 0 || searchError)) {
                setDropdownOpen(true);
              }
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            autoComplete="off"
            className="w-full rounded-xl border border-[#1558c9]/35 bg-[#030407] py-2.5 pl-9 pr-9 text-sm text-[#f3f7ff] placeholder-[#667fab] transition-colors focus:border-[#1558c9] focus:outline-none focus:ring-2 focus:ring-[#1558c9]/25"
          />

          <div className="absolute right-2.5 top-1/2 -translate-y-1/2">
            {searching ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#7aa8f5]" />
            ) : query ? (
              <button
                type="button"
                onClick={handleClearClick}
                aria-label={`Clear ${label}`}
                className="rounded-md p-0.5 text-[#9eb5de] transition-colors hover:bg-[#1558c9]/20 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <Search className="h-3.5 w-3.5 text-[#667fab]" />
            )}
          </div>
        </div>

        {showGpsButton && (
          <button
            type="button"
            onClick={onUseCurrentLocation}
            disabled={locatingGps}
            title="Use browser GPS location"
            aria-label="Use current GPS location"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#1558c9]/45 bg-[#070b14] px-3 py-2.5 text-xs font-medium text-[#c8dcff] transition-all hover:border-[#1558c9] hover:bg-[#1558c9]/20 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {locatingGps ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#7aa8f5]" />
            ) : (
              <Crosshair className="h-4 w-4 text-[#7aa8f5]" />
            )}
            <span className="hidden sm:inline">
              {locatingGps ? 'Locating...' : 'Current'}
            </span>
          </button>
        )}
      </div>

      {/* Autocomplete Dropdown */}
      {dropdownOpen && !value && (results.length > 0 || searchError) && (
        <div
          role="listbox"
          className="absolute left-0 right-0 z-40 mt-1 max-h-60 overflow-y-auto rounded-xl border border-[#1558c9]/50 bg-[#070b14] p-1.5 shadow-[0_18px_42px_rgba(3,4,7,0.95)]"
        >
          {searchError && results.length === 0 ? (
            <div className="px-3 py-2.5 text-xs text-[#9eb5de]">
              {searchError}
            </div>
          ) : (
            results.map((item) => (
              <button
                key={item.id}
                type="button"
                role="option"
                onClick={() => handleSelectItem(item)}
                className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-[#1558c9]/20"
              >
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7aa8f5]" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-[#f3f7ff]">
                    {item.shortLabel}
                  </p>
                  <p className="truncate text-[11px] text-[#667fab]">
                    {item.label}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
