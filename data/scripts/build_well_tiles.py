#!/usr/bin/env python3
"""
Build PMTiles for wells — split into overview and detail tiers.

Without tippecanoe's --drop-densest-as-needed, we split tiles:
  - Overview (zoom 8-11): category only, for dot coloring. 6.6 MB.
  - Detail (zoom 12-14): full card properties. 28.7 MB.

The map uses two PMTiles sources and switches at zoom 12.
Wells are not visible below zoom 8 (too dense without drop support).
"""

import geopandas as gpd
from freestiler import freestile
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
GEOJSON_DIR = PROJECT_ROOT / "data" / "geojson"
TILES_DIR = PROJECT_ROOT / "data" / "tiles"


def main():
    src = GEOJSON_DIR / "il_wells.geojson"

    print(f"Reading {src.name} ...")
    gdf = gpd.read_file(src)
    print(f"  {len(gdf):,} total features")

    # --- Full properties for detail tiles ---
    keep = ["category", "api", "operator", "status_text",
            "comp_year", "depth_ft", "location", "geometry"]
    detail_gdf = gdf[[c for c in keep if c in gdf.columns]].copy()
    detail_gdf = detail_gdf.rename(columns={
        "status_text": "st", "comp_year": "yr", "depth_ft": "dep",
        "location": "loc", "operator": "op", "category": "cat",
    })

    # --- Minimal properties for overview tiles ---
    overview_gdf = gdf[["category", "geometry"]].copy()
    overview_gdf = overview_gdf.rename(columns={"category": "cat"})

    # --- Build overview (zoom 8-11) ---
    out_overview = TILES_DIR / "il_wells_overview.pmtiles"
    print(f"Building overview tiles (zoom 8-11, category only)...")
    freestile(
        overview_gdf, out_overview,
        layer_name="wells", tile_format="mvt",
        min_zoom=8, max_zoom=11,
        simplification=False, generate_ids=True,
    )
    print(f"  → {out_overview.name}: {out_overview.stat().st_size / (1024*1024):.1f} MB")

    # --- Build detail (zoom 12-14) ---
    out_detail = TILES_DIR / "il_wells.pmtiles"
    print(f"Building detail tiles (zoom 12-14, full properties)...")
    freestile(
        detail_gdf, out_detail,
        layer_name="wells", tile_format="mvt",
        min_zoom=12, max_zoom=14,
        simplification=False, generate_ids=True,
    )
    print(f"  → {out_detail.name}: {out_detail.stat().st_size / (1024*1024):.1f} MB")

    print("\nDone.")


if __name__ == "__main__":
    main()
