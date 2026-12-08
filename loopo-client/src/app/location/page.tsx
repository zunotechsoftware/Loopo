'use client';

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import MainLayout from '@/components/layout/MainLayout';
import {
  MapPin,
  Navigation,
  Check,
  ArrowRight,
  Search,
  Sliders,
  Compass,
  Map as MapIcon,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import { setLocationData, showToast } from '@/redux/slices/uiSlice';
import { ROUTES } from '@/routes/routes';
import { detectCurrentLocation, toLocationData, reverseGeocodePoint, formatAccuracy } from '@/utils/detectLocation';

// Leaflet touches `window` at import time, so it can only ever run in the
// browser - loading it during SSR/static generation throws immediately.
const LocationPickerMap = dynamic(() => import('@/components/ui/LocationPickerMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs font-bold">
      Loading map...
    </div>
  ),
});

export default function LocationPage() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const currentLocation = useAppSelector((state) => state.ui.location);

  const popularCities = [
    { name: 'Bangalore, Karnataka', lat: 12.9716, lng: 77.5946 },
    { name: 'Mumbai, Maharashtra', lat: 19.0760, lng: 72.8777 },
    { name: 'Delhi, NCR', lat: 28.7041, lng: 77.1025 },
    { name: 'Hyderabad, Telangana', lat: 17.3850, lng: 78.4867 },
    { name: 'Chennai, Tamil Nadu', lat: 13.0827, lng: 80.2707 },
    { name: 'Pune, Maharashtra', lat: 18.5204, lng: 73.8567 },
    { name: 'Kolkata, West Bengal', lat: 22.5726, lng: 88.3639 },
    { name: 'Ahmedabad, Gujarat', lat: 23.0225, lng: 72.5714 },
  ];

  const popularLocalities = [
    'Indiranagar, Bangalore',
    'Koramangala, Bangalore',
    'Whitefield, Bangalore',
    'HSR Layout, Bangalore',
    'Bandra West, Mumbai',
    'Andheri East, Mumbai',
    'Connaught Place, Delhi',
    'Gachibowli, Hyderabad',
  ];

  const currentLocationData = useAppSelector((state) => state.ui.locationData);
  const cityCoords = (name: string) => popularCities.find((c) => c.name === name);

  const [selectedCity, setSelectedCity] = useState(currentLocation || 'Bangalore, Karnataka');
  const [searchQuery, setSearchQuery] = useState('');
  const [radiusKm, setRadiusKm] = useState(currentLocationData.radiusKm || 15);
  const [isDetectingGps, setIsDetectingGps] = useState(false);
  // Real coordinates backing the current selection - kept in sync so Save
  // always has something to feed the backend's radius search with, not
  // just a display string it can't compute a "nearby" query from.
  const [coords, setCoords] = useState<{ lat: number; lng: number } | undefined>(
    currentLocationData.latitude !== undefined && currentLocationData.longitude !== undefined
      ? { lat: currentLocationData.latitude, lng: currentLocationData.longitude }
      : cityCoords(selectedCity)
      ? { lat: cityCoords(selectedCity)!.lat, lng: cityCoords(selectedCity)!.lng }
      : undefined
  );

  // A pin dropped on the map: name it via reverse geocoding but always keep
  // the pinned coordinates. Previously a failed lookup replaced the pin
  // with hardcoded Bangalore coordinates.
  const applyPinnedLocation = async (lat: number, lng: number) => {
    const loc = await reverseGeocodePoint(lat, lng);
    setSelectedCity(loc.displayName);
    setCoords({ lat, lng });
    dispatch(setLocationData(toLocationData(loc, radiusKm)));
    dispatch(showToast(`📍 Location set: ${loc.displayName}`));
  };

  // Uses the shared detector (GPS -> reverse geocode, falling back to an
  // IP lookup that still returns approximate coordinates). The old inline
  // version dropped the IP result's coordinates, so "Near me" stayed off.
  const handleDetectGps = async () => {
    setUserTouched(true);
    setIsDetectingGps(true);
    try {
      const loc = await detectCurrentLocation();
      if (loc.source === 'none') {
        dispatch(showToast(`${loc.error || 'Could not detect your location.'} Pick a city or drop a pin on the map instead.`));
        return;
      }
      setSelectedCity(loc.displayName);
      setCoords(loc.latitude !== undefined && loc.longitude !== undefined ? { lat: loc.latitude, lng: loc.longitude } : undefined);
      dispatch(setLocationData(toLocationData(loc, radiusKm)));
      dispatch(showToast(
        loc.source === 'gps'
          ? `📍 ${(loc.accuracyM ?? 0) > 5000 ? 'Approximate device location' : 'GPS location'}: ${loc.displayName} (${formatAccuracy(loc.accuracyM)})`
          : `Approximate location: ${loc.displayName}. ${loc.error || ''}`,
      ));
    } finally {
      setIsDetectingGps(false);
    }
  };

  // The saved location is restored from localStorage after the first render,
  // so on a direct visit this page's initial state was always the Bangalore
  // default. Follow the store until the user picks something here.
  const [userTouched, setUserTouched] = useState(false);
  useEffect(() => {
    if (userTouched) return;
    setSelectedCity(currentLocationData.displayName);
    if (currentLocationData.latitude !== undefined && currentLocationData.longitude !== undefined) {
      setCoords({ lat: currentLocationData.latitude, lng: currentLocationData.longitude });
    }
    if (currentLocationData.radiusKm) setRadiusKm(currentLocationData.radiusKm);
  }, [currentLocationData, userTouched]);


  // Clicking or dragging the pin on the real map - sets the real
  // coordinates immediately (for instant visual feedback) and reverse-
  // geocodes them the same way GPS detection does, so the city/state shown
  // and the coordinates actually saved always agree with where the pin
  // really is, not just whatever was last picked from a city list.
  const handleMapPick = async (lat: number, lng: number) => {
    setUserTouched(true);
    setCoords({ lat, lng });
    await applyPinnedLocation(lat, lng);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const finalLoc = selectedCity;
    const [cityPart, statePart] = selectedCity.split(',').map((s) => s.trim());
    dispatch(setLocationData({
      displayName: finalLoc,
      city: cityPart,
      state: statePart,
      country: 'India',
      latitude: coords?.lat,
      longitude: coords?.lng,
      radiusKm,
    }));
    dispatch(showToast(`Marketplace location updated to ${finalLoc}`));
    router.push(ROUTES.HOME);
  };

  const filteredLocalities = popularLocalities.filter((loc) =>
    loc.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Real place search (OpenStreetMap Nominatim, free, no key). The box used
  // to filter only a hardcoded list of Bangalore/Mumbai/Delhi/Hyderabad
  // localities, so any other town (e.g. Cuddalore) or a pincode found
  // nothing. Debounced to respect Nominatim's 1 request/second policy.
  const [placeResults, setPlaceResults] = useState<{ name: string; label: string; lat: number; lng: number }[]>([]);
  const [placeLoading, setPlaceLoading] = useState(false);
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 3) {
      setPlaceResults([]);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setPlaceLoading(true);
      try {
        const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6&countrycodes=in&q=${encodeURIComponent(q)}`;
        const rows: any[] = await fetch(url, { signal: ctrl.signal, headers: { 'Accept-Language': 'en' } }).then((r) => (r.ok ? r.json() : []));
        setPlaceResults(
          rows.map((r) => {
            const a = r.address || {};
            const place = a.suburb || a.neighbourhood || a.village || a.town || a.city || a.county || r.name || q;
            const city = a.city || a.town || a.county || a.state_district || '';
            const state = a.state || '';
            const name = [place, place !== city ? city : '', state].filter(Boolean).join(', ');
            return { name, label: r.display_name as string, lat: Number(r.lat), lng: Number(r.lon) };
          }).filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng)),
        );
      } catch {
        /* aborted or offline */
      } finally {
        setPlaceLoading(false);
      }
    }, 700);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [searchQuery]);

  const pickPlace = (p: { name: string; lat: number; lng: number }) => {
    setUserTouched(true);
    setSelectedCity(p.name);
    setCoords({ lat: p.lat, lng: p.lng });
    setSearchQuery('');
    setPlaceResults([]);
  };

  return (
    <MainLayout>
      <div className="space-y-6 max-w-4xl mx-auto animate-in fade-in duration-200">
        {/* Header Title Banner */}
        <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold shrink-0">
              <MapPin className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-black text-slate-900">Set Marketplace Location</h1>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                Filter nearby listings, products, and verified sellers around your area.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDetectGps}
            disabled={isDetectingGps}
            className="px-4 py-2.5 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 font-bold text-xs rounded-xl flex items-center gap-2 transition-all shrink-0"
          >
            {isDetectingGps ? (
              <Loader2 className="w-4 h-4 text-emerald-600 animate-spin" />
            ) : (
              <Navigation className="w-4 h-4 text-emerald-600" />
            )}
            <span>{isDetectingGps ? 'Locating...' : 'Use Current GPS Location'}</span>
          </button>
        </div>

        {/* Main 2-Column Section */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Interactive Map View */}
          <div className="lg:col-span-6 space-y-4">
            <div className="bg-slate-900 rounded-3xl p-4 border border-slate-800 space-y-3 shadow-md text-white">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <MapIcon className="w-4 h-4 text-emerald-400" />
                  <span className="text-xs font-bold">Interactive Location Pin Map</span>
                </div>
                <span className="text-[10px] font-bold bg-emerald-500/20 text-emerald-400 px-2.5 py-0.5 rounded-full border border-emerald-500/30">
                  {radiusKm} km radius
                </span>
              </div>

              {/* Real interactive map (Leaflet + OpenStreetMap, no API key
                  needed) - click anywhere or drag the pin to set your real
                  coordinates, reverse-geocoded live via the same BigDataCloud
                  lookup GPS detection uses. */}
              <div className="relative aspect-[4/3] rounded-2xl overflow-hidden border border-slate-800">
                {coords && (
                  <LocationPickerMap
                    lat={coords.lat}
                    lng={coords.lng}
                    radiusKm={radiusKm}
                    onPick={handleMapPick}
                  />
                )}

                <div className="absolute bottom-3 left-3 right-3 bg-slate-900/90 backdrop-blur-md px-3 py-2 rounded-xl text-[11px] font-bold text-slate-300 flex items-center justify-between border border-slate-800 pointer-events-none z-[1000]">
                  <span className="line-clamp-1">Pin Location: {selectedCity}</span>
                  <span className="text-[10px] text-emerald-400 font-extrabold shrink-0">Click or drag pin to adjust</span>
                </div>
              </div>

              {/* Radius Distance Slider */}
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                  <span>Search Radius</span>
                  <span className="text-emerald-400 font-extrabold">{radiusKm} km</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={50}
                  step={1}
                  value={radiusKm}
                  onChange={(e) => { setUserTouched(true); setRadiusKm(Number(e.target.value)); }}
                  className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                />
                <div className="flex justify-between text-[10px] text-slate-500 font-semibold">
                  <span>2 km (Local)</span>
                  <span>15 km (City)</span>
                  <span>50 km (Metro)</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Search Input & City Directory */}
          <div className="lg:col-span-6 space-y-4">
            <form onSubmit={handleSave} className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-4">
              {/* Search locality input */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Search Locality or Pincode</label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Enter locality (e.g. Indiranagar, Koramangala, 560038)"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:border-emerald-500 focus:bg-white transition-all"
                  />
                </div>
              </div>

              {/* Locality Quick Suggestions */}
              {searchQuery.trim().length >= 3 && (placeLoading || placeResults.length > 0) && (
                <div className="bg-slate-50 p-2 rounded-2xl border border-slate-200 max-h-48 overflow-y-auto space-y-1">
                  {placeLoading && placeResults.length === 0 && (
                    <div className="p-2 text-xs text-slate-400 flex items-center gap-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Searching places…
                    </div>
                  )}
                  {placeResults.map((p) => (
                    <div
                      key={`${p.lat},${p.lng}`}
                      onClick={() => pickPlace(p)}
                      className="p-2 hover:bg-emerald-50 rounded-xl text-xs cursor-pointer flex items-start gap-2"
                    >
                      <MapPin className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-700">{p.name}</div>
                        <div className="text-[10px] text-slate-400 line-clamp-1">{p.label}</div>
                      </div>
                    </div>
                  ))}
                  <div className="text-[9px] text-slate-400 px-2 pt-1">Search by OpenStreetMap</div>
                </div>
              )}

              {searchQuery && placeResults.length === 0 && !placeLoading && filteredLocalities.length > 0 && (
                <div className="bg-slate-50 p-2 rounded-2xl border border-slate-200 max-h-36 overflow-y-auto space-y-1">
                  {filteredLocalities.map((loc) => (
                    <div
                      key={loc}
                      onClick={() => {
                        setUserTouched(true);
                        setSelectedCity(loc);
                        setSearchQuery('');
                        const cityGuess = loc.split(',').pop()?.trim();
                        const match = popularCities.find((c) => c.name.startsWith(cityGuess || '\0'));
                        if (match) setCoords({ lat: match.lat, lng: match.lng });
                      }}
                      className="p-2 hover:bg-emerald-50 rounded-xl text-xs font-bold text-slate-700 cursor-pointer flex items-center gap-2"
                    >
                      <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{loc}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Popular Cities List */}
              <div className="space-y-2 pt-2">
                <label className="text-xs font-bold text-slate-700">Select Major Metro City</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                  {popularCities.map((city) => {
                    const isSel = selectedCity === city.name;
                    return (
                      <button
                        key={city.name}
                        type="button"
                        onClick={() => { setUserTouched(true); setSelectedCity(city.name); setCoords({ lat: city.lat, lng: city.lng }); }}
                        className={`p-3 rounded-xl border text-left text-xs font-semibold flex items-center justify-between transition-all ${
                          isSel
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-900 font-bold ring-2 ring-emerald-500/20'
                            : 'border-slate-200 hover:border-slate-300 text-slate-700 bg-white'
                        }`}
                      >
                        <div>
                          <div className="line-clamp-1">{city.name}</div>
                        </div>
                        {isSel && <Check className="w-4 h-4 text-emerald-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Submit CTA */}
              <button
                type="submit"
                className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md shadow-emerald-500/20 flex items-center justify-center gap-2 transition-all mt-4"
              >
                <span>Save Location & Explore Marketplace</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </MainLayout>
  );
}
