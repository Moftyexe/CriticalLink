import type { FeatureCollection } from "geojson";
import type { DataOrigin } from "../../types/contracts";

export type LegendSwatch = "fill" | "line" | "dash" | "dot" | "ring";

/** A display layer. Built by feature modules from domain data; rendered by OperationalMap. */
export interface MapLayerSpec {
  id: string;
  label: string;
  group: string;
  /** Classification shown next to the layer toggle. "assessment" = coloured by backend status. */
  origin: DataOrigin | "assessment";
  data: FeatureCollection;
  type: "fill" | "line" | "circle";
  paint: Record<string, unknown>;
  /** Optional outline drawn for fill layers. */
  outline?: Record<string, unknown>;
  legend: { swatch: LegendSwatch; color: string };
  defaultVisible?: boolean;
  /** Clicking a feature with an `evidenceId` or `actionId` property calls onFeatureClick. */
  interactive?: boolean;
  note?: string;
  hideInLegend?: boolean;
}

/** An HTML callout pinned to a coordinate. Used to state a backend finding where it applies on the map. */
export interface MapLabel {
  id: string;
  coordinates: [number, number];
  title: string;
  detail?: string;
  tone: "orange" | "teal" | "blue" | "slate";
  /** Clicking the label opens this evidence record. */
  evidenceId?: string;
}

export interface FeatureClick {
  layerId: string;
  properties: Record<string, unknown>;
}
