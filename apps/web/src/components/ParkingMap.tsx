'use client';

import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export interface MapSpaceItem {
  id: string;
  title: string;
  society_name: string;
  locality: string;
  hourly_rate_inr: number;
  parking_type: string;
  lat: number;
  lng: number;
  distance_meters?: number;
}

export function ParkingMap({
  spaces,
  durationHours,
  userCoords,
  onSelectSpace,
}: {
  spaces: MapSpaceItem[];
  durationHours: number;
  userCoords?: { lat: number; lng: number } | null;
  onSelectSpace: (id: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current).setView([28.605, 77.345], 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    markersRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markersRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = markersRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    if (spaces.length === 0) return;

    const bounds = L.latLngBounds([]);

    if (userCoords) {
      const meIcon = L.divIcon({
        className: 'user-location-pin',
        html: `<div style="width:16px;height:16px;border-radius:9999px;background:#2563eb;border:3px solid #fff;box-shadow:0 0 0 6px rgba(37,99,235,0.28);"></div>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });
      L.marker([userCoords.lat, userCoords.lng], { icon: meIcon })
        .bindPopup('<strong>You are here</strong>')
        .addTo(layer);
      bounds.extend([userCoords.lat, userCoords.lng]);
    }

    spaces.forEach((space) => {
      const total = space.hourly_rate_inr * durationHours;
      const etaMins = space.distance_meters
        ? Math.max(3, Math.round((space.distance_meters / 1000 / 22) * 60))
        : null;

      const icon = L.divIcon({
        className: 'parking-price-pin',
        html: `<div style="background:#0052A5;color:#fff;padding:4px 8px;border-radius:9999px;font-size:12px;font-weight:700;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.25);white-space:nowrap;">₹${total}</div>`,
        iconSize: [52, 26],
        iconAnchor: [26, 13],
      });

      const marker = L.marker([space.lat, space.lng], { icon }).addTo(layer);
      const popupEl = document.createElement('div');
      popupEl.style.minWidth = '200px';
      popupEl.innerHTML = `
        <div style="font-family:system-ui,sans-serif;">
          <div style="font-size:11px;font-weight:600;color:#15803d;">${space.parking_type} • ₹${space.hourly_rate_inr}/hr${etaMins ? ` • ~${etaMins} min drive` : ''}</div>
          <div style="font-size:13px;font-weight:700;color:#0f172a;margin:2px 0;">${space.title}</div>
          <div style="font-size:11px;color:#475569;margin-bottom:8px;">${space.society_name}, ${space.locality}</div>
          <div style="display:flex;gap:6px;">
            <button id="map-reserve-${space.id}" style="flex:1;background:#0052A5;color:#fff;border:none;border-radius:8px;padding:6px 10px;font-size:12px;font-weight:600;cursor:pointer;">
              Reserve ₹${total}
            </button>
            <a href="https://www.google.com/maps/dir/?api=1&destination=${space.lat},${space.lng}" target="_blank" rel="noreferrer" style="background:#f1f5f9;color:#0f172a;border-radius:8px;padding:6px 8px;font-size:11px;font-weight:600;text-decoration:none;">
              Live Traffic
            </a>
          </div>
        </div>
      `;

      marker.bindPopup(popupEl);
      marker.on('popupopen', () => {
        const btn = document.getElementById(`map-reserve-${space.id}`);
        if (btn) {
          btn.onclick = () => onSelectSpace(space.id);
        }
      });

      bounds.extend([space.lat, space.lng]);
    });

    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
  }, [spaces, durationHours, onSelectSpace]);

  return (
    <div
      ref={containerRef}
      className="h-[420px] w-full rounded-2xl border border-slate-200 shadow-sm z-10"
    />
  );
}
