export interface DetectedLocation {
  displayName: string;
  city: string;
  state: string;
  country: string;
  latitude?: number;
  longitude?: number;
  /** 'gps' = device fix, 'ip' = approximate network guess, 'none' = failed
   * (no coordinates; callers must keep the previous location). */
  source: 'gps' | 'ip' | 'none';
  /** Why GPS wasn't used, when it wasn't (permission denied, timeout, not
   * HTTPS…). Shown to the user so they can fix it. */
  error?: string;
  /** Accuracy radius of a device fix, in metres. Desktops locate by Wi-Fi
   * and can be off by kilometres, so this is shown to the user. */
  accuracyM?: number;
}

/** "±40 m" / "±3 km" for display. */
export function formatAccuracy(m?: number): string {
  if (m === undefined || !Number.isFinite(m)) return '';
  return m < 1000 ? `±${Math.round(m)} m` : `±${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`;
}

/** Reverse-geocodes a GPS fix via BigDataCloud's free, keyless client
 * endpoint. Never throws and never discards the fix: if the lookup fails the
 * coordinates are kept with a neutral label. */
export async function reverseGeocodePoint(lat: number, lng: number): Promise<DetectedLocation> {
  try {
    const geo = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`,
    ).then((r) => (r.ok ? r.json() : null));
    const city = geo?.city || geo?.locality;
    if (city) {
      const state = geo?.principalSubdivision || '';
      const country = geo?.countryName || '';
      return { displayName: state ? `${city}, ${state}` : city, city, state, country, latitude: lat, longitude: lng, source: 'gps' };
    }
  } catch { /* fall through */ }
  return { displayName: 'Current location', city: 'Current location', state: '', country: '', latitude: lat, longitude: lng, source: 'gps' };
}

/** Approximate location from the visitor's IP. Only counts as a result when
 * it actually returns coordinates (ipapi.co answers rate-limited requests
 * with an error body, which used to be read as "Bangalore"). */
async function ipLookup(error?: string): Promise<DetectedLocation> {
  try {
    const ipRes = await fetch('https://ipapi.co/json/').then((r) => (r.ok ? r.json() : null));
    const latitude = typeof ipRes?.latitude === 'number' ? ipRes.latitude : undefined;
    const longitude = typeof ipRes?.longitude === 'number' ? ipRes.longitude : undefined;
    const city = ipRes?.city;
    if (city && latitude !== undefined && longitude !== undefined && !ipRes?.error) {
      const state = ipRes?.region || '';
      const country = ipRes?.country_name || '';
      return { displayName: state ? `${city}, ${state}` : city, city, state, country, latitude, longitude, source: 'ip', error };
    }
  } catch { /* fall through */ }
  return { displayName: '', city: '', state: '', country: '', source: 'none', error: error || 'Could not detect your location.' };
}

function gpsErrorMessage(err: GeolocationPositionError): string {
  switch (err.code) {
    case err.PERMISSION_DENIED:
      return 'Location permission is blocked in your browser. Allow it from the address bar to use GPS.';
    case err.POSITION_UNAVAILABLE:
      return 'Your device could not determine its position.';
    case err.TIMEOUT:
      return 'Getting a GPS fix took too long.';
    default:
      return 'GPS is unavailable.';
  }
}

/**
 * Best-effort location detection used everywhere on the site (Home's
 * Near You, the header picker, /location, search "Near me", the filter
 * sidebar): the device's GPS first, an approximate IP-based location if GPS
 * isn't available, and an explicit failure otherwise.
 *
 * Previously a total failure returned a hardcoded Bangalore location *with
 * coordinates*, so a visitor anywhere else silently got "Near Bangalore"
 * results presented as their own location. Never throws.
 */
export async function detectCurrentLocation(): Promise<DetectedLocation> {
  if (typeof window === 'undefined') {
    return { displayName: '', city: '', state: '', country: '', source: 'none', error: 'Not available' };
  }
  // Browsers only allow GPS on HTTPS (or localhost).
  if (!window.isSecureContext) {
    return ipLookup('GPS needs a secure (HTTPS) connection.');
  }
  if (!('geolocation' in navigator)) {
    return ipLookup('This browser does not support GPS.');
  }

  const getPosition = (options: PositionOptions) =>
    new Promise<GeolocationPosition>((resolve, reject) =>
      navigator.geolocation.getCurrentPosition(resolve, reject, options),
    );

  let position: GeolocationPosition | null = null;
  let failure: GeolocationPositionError | null = null;
  try {
    // High accuracy first (real GPS on phones). maximumAge 0: the button is
    // "use my location now", so never reuse a stale cached fix.
    position = await getPosition({ enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
  } catch (err) {
    failure = err as GeolocationPositionError;
    // On desktops a high-accuracy request often just times out; the
    // normal-accuracy (Wi-Fi) fix usually comes back quickly. Don't retry
    // a permission denial.
    if (failure.code !== failure.PERMISSION_DENIED) {
      try {
        position = await getPosition({ enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 });
      } catch (err2) {
        failure = err2 as GeolocationPositionError;
      }
    }
  }

  if (position) {
    const loc = await reverseGeocodePoint(position.coords.latitude, position.coords.longitude);
    return { ...loc, accuracyM: position.coords.accuracy };
  }
  return ipLookup(failure ? gpsErrorMessage(failure) : undefined);
}

/** The fields the Redux location store keeps (drops `source` / `error`). */
export function toLocationData(loc: DetectedLocation, radiusKm: number) {
  return {
    displayName: loc.displayName,
    city: loc.city,
    state: loc.state,
    country: loc.country,
    latitude: loc.latitude,
    longitude: loc.longitude,
    radiusKm,
  };
}
