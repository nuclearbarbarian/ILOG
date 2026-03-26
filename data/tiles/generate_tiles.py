"""
Generate PMTiles vector tile archives from heavy GeoJSON files.

Converts:
  - il_oil_gas_fields.geojson (3.3 MB) → il_fields.pmtiles
  - il_pipelines_gas.geojson  (531 KB) → il_pipelines_gas.pmtiles

Run from the project root:
    python3 data/tiles/generate_tiles.py

Requires: pip3 install freestiler
"""

import geopandas as gpd
from freestiler import freestile
from pathlib import Path
import sys

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
GEOJSON_DIR = PROJECT_ROOT / "data" / "geojson"
TILES_DIR = PROJECT_ROOT / "data" / "tiles"


def build_fields():
    """Oil/gas/storage fields — 3.3 MB GeoJSON → PMTiles."""
    src = GEOJSON_DIR / "il_oil_gas_fields.geojson"
    out = TILES_DIR / "il_fields.pmtiles"

    print(f"Reading {src.name} ...")
    gdf = gpd.read_file(src)
    print(f"  {len(gdf)} features, columns: {list(gdf.columns)}")

    print(f"Writing {out.name} ...")
    freestile(
        gdf,
        out,
        layer_name="fields",
        tile_format="mvt",
        min_zoom=6,
        max_zoom=14,
        simplification=True,
        generate_ids=True,
    )

    size_kb = out.stat().st_size / 1024
    print(f"  → {out.name}: {size_kb:.0f} KB")


def build_gas_pipelines():
    """Natural gas pipelines — 531 KB GeoJSON → PMTiles."""
    src = GEOJSON_DIR / "il_pipelines_gas.geojson"
    out = TILES_DIR / "il_pipelines_gas.pmtiles"

    print(f"Reading {src.name} ...")
    gdf = gpd.read_file(src)
    print(f"  {len(gdf)} features, columns: {list(gdf.columns)}")

    print(f"Writing {out.name} ...")
    freestile(
        gdf,
        out,
        layer_name="gas_pipelines",
        tile_format="mvt",
        min_zoom=6,
        max_zoom=14,
        simplification=True,
        generate_ids=True,
    )

    size_kb = out.stat().st_size / 1024
    print(f"  → {out.name}: {size_kb:.0f} KB")


def build_wells():
    """Oil & gas wells — 207K points → PMTiles with aggressive thinning."""
    src = GEOJSON_DIR / "il_wells.geojson"
    out = TILES_DIR / "il_wells.pmtiles"

    print(f"Reading {src.name} ...")
    gdf = gpd.read_file(src)
    print(f"  {len(gdf)} features, columns: {list(gdf.columns)}")

    # Keep only properties needed for map display and card
    keep_cols = [
        "api", "operator", "status", "status_text", "category",
        "depth_ft", "comp_year", "permit_year", "location",
        "formation", "farm", "geometry"
    ]
    gdf = gdf[[c for c in keep_cols if c in gdf.columns]]

    print(f"Writing {out.name} ...")
    freestile(
        gdf,
        out,
        layer_name="wells",
        tile_format="mvt",
        min_zoom=6,
        max_zoom=14,
        simplification=False,    # points don't simplify
        generate_ids=True,
    )

    size_mb = out.stat().st_size / (1024 * 1024)
    print(f"  → {out.name}: {size_mb:.1f} MB")


if __name__ == "__main__":
    print("=== Generating PMTiles ===\n")

    target = sys.argv[1] if len(sys.argv) > 1 else "all"

    if target in ("all", "fields"):
        build_fields()
        print()
    if target in ("all", "pipelines"):
        build_gas_pipelines()
        print()
    if target in ("all", "wells"):
        build_wells()
        print()

    print("Done.")
