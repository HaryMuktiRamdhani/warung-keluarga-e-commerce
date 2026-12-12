'use client';

import { useEffect, useRef } from 'react';
import 'leaflet/dist/leaflet.css';

interface Props {
  storeLat: number;
  storeLng: number;
  customerLat: number | null;
  customerLng: number | null;
  onSelectLocation: (lat: number, lng: number) => void;
}

export function LocationPickerMap({ storeLat, storeLng, customerLat, customerLng, onSelectLocation }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const markerRef = useRef<any>(null);

  useEffect(() => {
    let cancelled = false;

    async function initMap() {
      const L = (await import('leaflet')).default;
      if (cancelled || !containerRef.current || mapRef.current) return;

      const initialLat = customerLat ?? storeLat;
      const initialLng = customerLng ?? storeLng;

      const map = L.map(containerRef.current).setView([initialLat, initialLng], 15);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
      }).addTo(map);

      // Pin Lokasi Warung (Hijau)
      const storeIcon = L.divIcon({
        className: '',
        html: `<div style="background:#1f5c3f;color:#fff;padding:4px 8px;border-radius:999px;font-size:11px;font-weight:700;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,.35);border:2px solid #fff;">🏪 Warung</div>`,
        iconSize: [74, 28],
        iconAnchor: [37, 14],
      });
      L.marker([storeLat, storeLng], { icon: storeIcon }).addTo(map);

      // Pin Lokasi Customer (Merah - bisa digeser)
      const customerIcon = L.divIcon({
        className: '',
        html: `<div style="background:#e11d48;color:#fff;padding:4px 8px;border-radius:999px;font-size:11px;font-weight:700;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,.35);border:2px solid #fff;">📍 Lokasi Anda</div>`,
        iconSize: [94, 28],
        iconAnchor: [47, 14],
      });

      const marker = L.marker([initialLat, initialLng], { draggable: true, icon: customerIcon }).addTo(map);
      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        onSelectLocation(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
      });

      map.on('click', (e: any) => {
        marker.setLatLng(e.latlng);
        onSelectLocation(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
      });

      mapRef.current = map;
      markerRef.current = marker;
    }

    initMap();
    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update posisi marker ketika customer klik tombol "Gunakan GPS Saya"
  useEffect(() => {
    if (mapRef.current && markerRef.current && customerLat != null && customerLng != null) {
      markerRef.current.setLatLng([customerLat, customerLng]);
      mapRef.current.setView([customerLat, customerLng], 16);
    }
  }, [customerLat, customerLng]);

  return <div ref={containerRef} className="h-56 w-full rounded-xl border border-line z-0" />;
}