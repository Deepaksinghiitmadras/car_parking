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
}

export function ParkingMap({
  spaces,
  durationHours,
  onSelectSpace,
}: {
  spaces: MapSpaceItem[];
  durationHours: number;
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

    spaces.forEach((space) => {
      const total = space.hourly_rate_inr * durationHours;
      const icon = L.divIcon({
        className: 'parking-price-pin',
        html: `<div style="background:#1d4ed8;color:#fff;padding:4px 8px;border-radius:9999px;font-size:12px;font-weight:700;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3);white-space:nowrap;">₹${total}</div>`,
        iconSize: [52, 26],
        iconAnchor: [26, 13],
      });

      const marker = L.marker([space.lat, space.lng], { icon }).addTo(layer);
      const popupEl = document.createElement('div');
      popupEl.style.minWidth = '190px';
      popupEl.innerHTML = `
        <div style="font-family:system-ui,sans-serif;">
          <div style="font-size:11px;font-weight:600;color:#059669;">${space.parking_type} • ₹${space.hourly_rate_inr}/hr</div>
          <div style="font-size:13px;font-weight:700;color:#0f172a;margin:2px 0;">${space.title}</div>
          <div style="font-size:11px;color:#475569;margin-bottom:8px;">${space.society_name}, ${space.locality}</div>
          <button id="map-reserve-${space.id}" style="width:100%;background:#2563eb;color:#fff;border:none;border-radius:8px;padding:6px 10px;font-size:12px;font-weight:600;cursor:pointer;">
            Reserve for ₹${total}
          </button>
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
