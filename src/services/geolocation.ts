import { sanitizeUserText } from '../security/xssSanitizer';

export interface DeviceLocation {
  lat: number;
  lng: number;
  /** Precisión estimada en metros */
  accuracy: number;
}

export interface PlaceInfo {
  address: string;
  zone: string;
}

/** Cuadro aproximado de México: fuera de él la ubicación se descarta. */
export function isInMexico(lat: number, lng: number): boolean {
  return lat >= 14 && lat <= 33 && lng >= -119 && lng <= -86;
}

function messageFor(err: GeolocationPositionError): string {
  switch (err.code) {
    case err.PERMISSION_DENIED:
      return 'No diste permiso para usar tu ubicación. Actívalo en tu navegador o escribe la dirección a mano.';
    case err.POSITION_UNAVAILABLE:
      return 'No pudimos determinar tu ubicación. Revisa que el GPS o la red estén activos, o escribe la dirección.';
    case err.TIMEOUT:
      return 'Tardó demasiado en obtener tu ubicación. Inténtalo de nuevo o escribe la dirección.';
    default:
      return 'No se pudo obtener tu ubicación.';
  }
}

/** Lee la posición del dispositivo (el navegador pide permiso al usuario). */
export function getDeviceLocation(): Promise<DeviceLocation> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      return reject(new Error('Tu navegador no permite obtener la ubicación. Escribe la dirección a mano.'));
    }
    if (!window.isSecureContext) {
      return reject(new Error('La ubicación solo funciona en una conexión segura (HTTPS).'));
    }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const lat = Number(p.coords.latitude.toFixed(6));
        const lng = Number(p.coords.longitude.toFixed(6));
        if (!isInMexico(lat, lng)) {
          return reject(new Error('Tu ubicación está fuera de México; OficioLink solo opera en México. Escribe la dirección a mano.'));
        }
        resolve({ lat, lng, accuracy: Math.round(p.coords.accuracy) });
      },
      (err) => reject(new Error(messageFor(err))),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  });
}

const GEOCODER = 'https://nominatim.openstreetmap.org/reverse';

/**
 * Convierte coordenadas en una dirección con OpenStreetMap (Nominatim).
 * Devuelve null si no hay resultado: el usuario siempre puede escribir la dirección.
 */
export async function reverseGeocode(lat: number, lng: number): Promise<PlaceInfo | null> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 8000);
  try {
    const url = `${GEOCODER}?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&accept-language=es`;
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const j = (await res.json()) as { address?: Record<string, string> };
    const a = j.address ?? {};
    const street = [a.road ?? a.pedestrian ?? a.footway ?? a.path, a.house_number].filter(Boolean).join(' ');
    const colonia = a.neighbourhood ?? a.suburb ?? a.quarter;
    const muni = a.city_district ?? a.city ?? a.town ?? a.village ?? a.municipality ?? a.county;
    const address = sanitizeUserText(
      [street, colonia, a.postcode ? `C.P. ${a.postcode}` : null, muni, a.state].filter(Boolean).join(', ')
    );
    if (address.length < 8) return null;
    const zone = sanitizeUserText([colonia, muni].filter(Boolean).join(', '));
    return { address, zone: zone.length >= 3 ? zone : sanitizeUserText(muni ?? a.state ?? 'México') };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export function mapsLink(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}
