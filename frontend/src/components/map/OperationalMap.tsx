import { useEffect, useMemo, useRef, useState } from "react";
import maplibregl, { type GeoJSONSource, type LngLatBoundsLike, type StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Crosshair, Eye, EyeOff, Layers, Map as MapIcon } from "lucide-react";
import type { FeatureClick, MapLabel, MapLayerSpec } from "./types";
import { ORIGIN_META } from "../common/vocabulary";

const BASEMAP_KEY = "criticallink.basemap";

interface OperationalMapProps {
  layers: MapLayerSpec[];
  bounds: [[number, number], [number, number]];
  onFeatureClick?: (click: FeatureClick) => void;
  /** When set, the next map click returns a [lon, lat] position instead of selecting features. */
  pickMode?: boolean;
  onPick?: (coordinates: [number, number]) => void;
  height?: string;
  ariaLabel: string;
  /** Callouts drawn as HTML markers (the raster basemap has no font glyphs for symbol layers). */
  labels?: MapLabel[];
}

function baseStyle(basemap: boolean): StyleSpecification {
  return {
    version: 8,
    sources: basemap
      ? {
          // Keyless dark basemap. (CARTO basemaps now return "API key required" watermark tiles.)
          basemap: {
            type: "raster",
            tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"],
            tileSize: 256,
            maxzoom: 16,
            attribution: "Tiles © Esri — Esri, HERE, Garmin, © OpenStreetMap contributors",
          },
        }
      : {},
    layers: [
      { id: "background", type: "background", paint: { "background-color": "#0a121d" } },
      ...(basemap ? [{ id: "basemap", type: "raster" as const, source: "basemap", paint: { "raster-opacity": 0.9 } }] : []),
    ],
  };
}

function readBasemap(): boolean {
  try {
    const stored = localStorage.getItem(BASEMAP_KEY);
    if (stored) return stored === "on";
  } catch {
    /* ignore */
  }
  return navigator.onLine;
}

/** Shared MapLibre canvas. Works without tiles (offline background) and without WebGL (fallback message). */
export function OperationalMap({ layers, bounds, onFeatureClick, pickMode, onPick, height = "100%", ariaLabel, labels }: OperationalMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [ready, setReady] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [basemap, setBasemap] = useState(readBasemap);
  const [tileError, setTileError] = useState(false);
  const [hidden, setHidden] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(layers.filter((l) => l.defaultVisible === false).map((l) => [l.id, true])),
  );
  const [legendOpen, setLegendOpen] = useState(false);
  const [canvasWidth, setCanvasWidth] = useState(0);
  const handlers = useRef({ onFeatureClick, onPick, pickMode });
  handlers.current = { onFeatureClick, onPick, pickMode };
  const layersRef = useRef(layers);
  layersRef.current = layers;

  // Create the map once per basemap choice.
  useEffect(() => {
    if (!container.current) return;
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: container.current,
        style: baseStyle(basemap),
        bounds: bounds as LngLatBoundsLike,
        // Leave room on the left for the layer legend when it is open on a wide canvas.
        fitBoundsOptions: {
          padding: { top: 24, bottom: 24, right: 56, left: legendOpen && (container.current.clientWidth ?? 0) > 700 ? 290 : 24 },
        },
        attributionControl: { compact: true },
        dragRotate: false,
        pitchWithRotate: false,
      });
    } catch {
      setFailure("Map rendering is unavailable on this device (WebGL). Layer data remains available in the panels.");
      return;
    }
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-left");
    map.on("error", (event) => {
      const message = String((event as { error?: { message?: string } }).error?.message ?? "");
      if (basemap && /tile|fetch|load/i.test(message)) setTileError(true);
    });
    map.on("load", () => setReady(true));
    map.on("resize", () => setCanvasWidth(map.getContainer().clientWidth));

    const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 10, className: "map-popup" });
    map.on("mousemove", (event) => {
      const ids = layersRef.current.filter((l) => l.interactive && map.getLayer(l.id)).map((l) => l.id);
      const features = ids.length ? map.queryRenderedFeatures(event.point, { layers: ids }) : [];
      map.getCanvas().style.cursor = handlers.current.pickMode ? "crosshair" : features.length ? "pointer" : "";
      const top = features[0];
      if (top && !handlers.current.pickMode) {
        const props = top.properties ?? {};
        const spec = layersRef.current.find((l) => l.id === top.layer.id);
        const el = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = String(props.name ?? spec?.label ?? "Feature");
        const sub = document.createElement("span");
        sub.textContent = String(props.subtitle ?? spec?.label ?? "");
        el.append(title, sub);
        popup.setLngLat(event.lngLat).setDOMContent(el).addTo(map);
      } else {
        popup.remove();
      }
    });
    map.on("mouseout", () => popup.remove());
    map.on("click", (event) => {
      if (handlers.current.pickMode && handlers.current.onPick) {
        handlers.current.onPick([Number(event.lngLat.lng.toFixed(5)), Number(event.lngLat.lat.toFixed(5))]);
        return;
      }
      const ids = layersRef.current.filter((l) => l.interactive && map.getLayer(l.id)).map((l) => l.id);
      const [top] = ids.length ? map.queryRenderedFeatures(event.point, { layers: ids }) : [];
      if (top && handlers.current.onFeatureClick) {
        handlers.current.onFeatureClick({ layerId: top.layer.id, properties: top.properties ?? {} });
      }
    });
    return () => {
      popup.remove();
      map.remove();
      mapRef.current = null;
      setReady(false);
    };
    // bounds intentionally excluded: refitting on every render would fight the operator.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basemap]);

  // Sync layer data, paint and visibility.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    for (const spec of layers) {
      const source = map.getSource(spec.id) as GeoJSONSource | undefined;
      if (source) source.setData(spec.data);
      else map.addSource(spec.id, { type: "geojson", data: spec.data });
      const visibility = hidden[spec.id] ? "none" : "visible";
      if (!map.getLayer(spec.id)) {
        map.addLayer({ id: spec.id, type: spec.type, source: spec.id, paint: spec.paint, layout: { visibility } } as maplibregl.AddLayerObject);
        if (spec.outline) {
          map.addLayer({ id: `${spec.id}__outline`, type: "line", source: spec.id, paint: spec.outline, layout: { visibility } } as maplibregl.AddLayerObject);
        }
      } else {
        for (const [key, value] of Object.entries(spec.paint)) map.setPaintProperty(spec.id, key, value);
        map.setLayoutProperty(spec.id, "visibility", visibility);
        if (map.getLayer(`${spec.id}__outline`)) map.setLayoutProperty(`${spec.id}__outline`, "visibility", visibility);
      }
    }
  }, [layers, hidden, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (map) map.getCanvas().style.cursor = pickMode ? "crosshair" : "";
  }, [pickMode]);

  // Callout markers.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !labels?.length) return;
    const markers = labels.map((label) => {
      const el = document.createElement(label.evidenceId ? "button" : "div");
      el.className = `map-callout tone-${label.tone}`;
      el.dataset.testid = `map-label-${label.id}`;
      const title = document.createElement("strong");
      title.textContent = label.title;
      el.append(title);
      if (label.detail) {
        const detail = document.createElement("span");
        detail.textContent = label.detail;
        el.append(detail);
      }
      if (label.evidenceId) {
        const evidenceId = label.evidenceId;
        el.addEventListener("click", (event) => {
          event.stopPropagation();
          handlers.current.onFeatureClick?.({ layerId: "label", properties: { evidenceId } });
        });
      }
      // Open towards the side with more room so callouts stay inside narrow maps.
      const flip = map.project(label.coordinates).x > map.getContainer().clientWidth * 0.55;
      return new maplibregl.Marker({ element: el, anchor: flip ? "bottom-right" : "bottom-left", offset: [flip ? -8 : 8, -8] })
        .setLngLat(label.coordinates)
        .addTo(map);
    });
    return () => markers.forEach((m) => m.remove());
  }, [labels, ready, canvasWidth]);

  const groups = useMemo(() => {
    const map = new Map<string, MapLayerSpec[]>();
    for (const layer of layers.filter((l) => !l.hideInLegend)) map.set(layer.group, [...(map.get(layer.group) ?? []), layer]);
    return [...map.entries()];
  }, [layers]);

  const toggleBasemap = () => {
    const next = !basemap;
    try {
      localStorage.setItem(BASEMAP_KEY, next ? "on" : "off");
    } catch {
      /* ignore */
    }
    setTileError(false);
    setBasemap(next);
  };

  return (
    <div className={`op-map${pickMode ? " picking" : ""}`} style={{ height }}>
      <div ref={container} className="op-map-canvas" role="region" aria-label={ariaLabel} />
      {failure && <div className="op-map-failure">{failure}</div>}
      {pickMode && (
        <div className="op-map-banner">
          <Crosshair size={14} /> Click the map to set the observation location
        </div>
      )}
      <div className="op-map-legend">
        <div className="op-map-legend-head">
          <button type="button" className="icon-btn" onClick={() => setLegendOpen((o) => !o)} aria-expanded={legendOpen}>
            <Layers size={14} /> <span>Layers</span>
          </button>
          <button type="button" className="icon-btn" onClick={toggleBasemap} title="Basemap tiles are fetched from Esri and need internet access">
            <MapIcon size={14} /> <span>{basemap ? "Basemap" : "No basemap"}</span>
          </button>
        </div>
        {tileError && basemap && <p className="op-map-note">Basemap tiles unavailable. Layers are drawn on the offline background.</p>}
        {legendOpen &&
          groups.map(([group, items]) => (
            <div className="legend-group" key={group}>
              <div className="legend-group-title">{group}</div>
              {items.map((layer) => (
                <button
                  type="button"
                  key={layer.id}
                  className={`legend-item${hidden[layer.id] ? " off" : ""}`}
                  onClick={() => setHidden((h) => ({ ...h, [layer.id]: !h[layer.id] }))}
                  title={layer.note ?? (layer.origin === "assessment" ? "Coloured by backend assessment" : ORIGIN_META[layer.origin].description)}
                >
                  <span className={`swatch swatch-${layer.legend.swatch}`} style={{ ["--swatch" as string]: layer.legend.color }} />
                  <span className="legend-label">{layer.label}</span>
                  {hidden[layer.id] ? <EyeOff size={12} /> : <Eye size={12} />}
                </button>
              ))}
            </div>
          ))}
      </div>
    </div>
  );
}
