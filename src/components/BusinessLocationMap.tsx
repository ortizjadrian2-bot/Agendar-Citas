import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ExternalLink, MapPin } from 'lucide-react';
import type { AppLanguage } from '../types';

interface BusinessLocationMapProps {
  businessName: string;
  address: string;
  googleMapsUrl?: string;
  language: AppLanguage;
}

interface LatLng {
  lat: number;
  lon: number;
}

const CACHE_PREFIX = 'turno_geo_v1:';

function readCachedCoords(address: string): LatLng | null {
  try {
    const raw = window.localStorage.getItem(`${CACHE_PREFIX}${address.trim().toLowerCase()}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LatLng;
    if (typeof parsed.lat === 'number' && typeof parsed.lon === 'number') return parsed;
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeCachedCoords(address: string, coords: LatLng): void {
  try {
    window.localStorage.setItem(
      `${CACHE_PREFIX}${address.trim().toLowerCase()}`,
      JSON.stringify(coords)
    );
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Interactive 100% free OpenStreetMap location map powered by Leaflet (BSD-2).
 * Geocodes the business address once via Nominatim and caches the coordinates in localStorage.
 */
export function BusinessLocationMap({
  businessName,
  address,
  googleMapsUrl,
  language,
}: BusinessLocationMapProps) {
  const isPt = language === 'pt-BR';
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const [coords, setCoords] = useState<LatLng | null>(() => readCachedCoords(address));

  useEffect(() => {
    const trimmed = address.trim();
    if (!trimmed) return;
    const cached = readCachedCoords(trimmed);
    if (cached) {
      setCoords(cached);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();

    fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(trimmed)}`,
      {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      }
    )
      .then((res) => (res.ok ? res.json() : []))
      .then((rows: Array<{ lat?: string; lon?: string }>) => {
        if (cancelled || !Array.isArray(rows) || rows.length === 0) return;
        const lat = Number(rows[0].lat);
        const lon = Number(rows[0].lon);
        if (Number.isFinite(lat) && Number.isFinite(lon)) {
          const next = { lat, lon };
          writeCachedCoords(trimmed, next);
          setCoords(next);
        }
      })
      .catch(() => {
        // Silent fallback when offline or Nominatim rate-limited
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [address]);

  useEffect(() => {
    if (!coords || !containerRef.current) return;

    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const map = L.map(containerRef.current, {
      center: [coords.lat, coords.lon],
      zoom: 16,
      scrollWheelZoom: false,
      attributionControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    const pinIcon = L.divIcon({
      className: 'turno-leaflet-pin',
      html: `<div style="width:28px;height:28px;border-radius:9999px;background:#E5B96F;border:3px solid #090A0F;box-shadow:0 4px 12px rgba(0,0,0,0.45);"></div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });

    L.marker([coords.lat, coords.lon], { icon: pinIcon })
      .addTo(map)
      .bindPopup(`<strong>${businessName.replace(/</g, '&lt;')}</strong><br/>${address.replace(/</g, '&lt;')}`);

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [coords, businessName, address]);

  if (!coords) return null;

  const directionsHref =
    googleMapsUrl ||
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${coords.lat},${coords.lon}`)}`;

  return (
    <div className="mt-4 overflow-hidden niche-card-radius border border-[var(--niche-border)] bg-[var(--niche-surface)]">
      <div ref={containerRef} className="h-[220px] sm:h-[260px] w-full z-0" />
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-t border-[var(--niche-border)] text-xs">
        <span className="inline-flex items-center gap-1.5 text-[var(--niche-text-muted)] truncate">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--niche-accent)]" aria-hidden="true" />
          <span className="truncate">{address}</span>
        </span>
        <a
          href={directionsHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-semibold text-[var(--niche-accent)] hover:underline whitespace-nowrap shrink-0"
        >
          <span>{isPt ? 'Como chegar' : 'Cómo llegar'}</span>
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}
