"""Read-only, curated EMSR860 scenario projection from preserved assets."""
import json
from pathlib import Path

from core.spatial import LineStringGeometry, PolygonOrMultiPolygonGeometry
from pydantic import BaseModel

from .decisions import Candidate

ROOT = Path(__file__).resolve().parents[1]
SCENARIO_ID = "emsr860-leinster-replay"
SOURCE_URL = "https://mapping.emergency.copernicus.eu/activations/EMSR860/"


class Scenario(BaseModel):
    id: str
    title: str
    source_url: str
    catalogue_activation_date: str
    observed_at: None = None
    reference_classification: str
    aois: dict
    candidates: list[Candidate]
    limitations: list[str]


def load_scenario() -> Scenario:
    aois = json.loads((ROOT / "EMSR860-aois.geojson").read_text(encoding="utf-8"))
    for feature in aois["features"]:
        PolygonOrMultiPolygonGeometry.model_validate(feature["geometry"])
        feature["id"] = feature["properties"]["name"].split(" - ", 1)[0]
    # Endpoints and priorities projected from docker/init/008 SQL, lines 69–80.
    candidates = []
    for id, name, priority, origin, source_line in (
        ("kilkenny-aid", "Kilkenny supply to Wexford", 1, [-7.2521, 52.6541], 69),
        ("carlow-relay", "Carlow mutual-aid relay", 2, [-6.9268, 52.8306], 78),
    ):
        line = {"type": "LineString", "coordinates": [origin, [-6.4633, 52.3369]]}
        candidates.append(Candidate(
            id=id, name=name, geometry=LineStringGeometry.model_validate(line),
            attributes={
                "staging_priority": priority, "classification": "synthetic_illustrative_corridor",
                "source_ref": f"docker/init/008-emsr860-disaster-network.sql:{source_line}",
            },
        ))
    return Scenario(
        id=SCENARIO_ID, title="EMSR860 Leinster humanitarian replay",
        source_url=SOURCE_URL, catalogue_activation_date="2026-01-27",
        reference_classification="historical_copernicus_area_of_interest",
        aois=aois, candidates=candidates,
        limitations=[
            "AOIs define mapping scope. Flood extent is unknown in this replay.",
            "Hubs and corridors are simulated. Lines are illustrative endpoint connectors.",
            "Service or route availability, travel time and physical access are unverified.",
        ],
    )

