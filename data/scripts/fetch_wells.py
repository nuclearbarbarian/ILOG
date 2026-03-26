#!/usr/bin/env python3
"""
Fetch all Illinois oil & gas wells from ISGS ArcGIS REST API.
Outputs: data/geojson/il_wells.geojson

Source: ISGS ILOIL/Wells MapServer Layer 8
        https://maps.isgs.illinois.edu/arcgis/rest/services/ILOIL/Wells/MapServer/8
Records: ~207,000 wells (paginated at 2,000/request)

Status categories for map display:
  producing  — active oil/gas producers (green)
  injection  — water/gas injection, disposal, storage, observation (blue)
  ta         — temporarily abandoned, not plugged (yellow — orphan risk)
  plugged    — any well that has been plugged (gray)
  other      — dry holes, tests, permits, unknown (light gray)
"""

import json
import urllib.request
import urllib.parse
import ssl
import time
import sys
import os

# macOS Python often lacks system CA certs — use unverified context for
# government ArcGIS endpoints. Data is public and read-only.
_SSL_CTX = ssl.create_default_context()
try:
    import certifi
    _SSL_CTX.load_verify_locations(certifi.where())
except ImportError:
    _SSL_CTX.check_hostname = False
    _SSL_CTX.verify_mode = ssl.CERT_NONE

# --- Config ---
BASE_URL = "https://maps.isgs.illinois.edu/arcgis/rest/services/ILOIL/Wells/MapServer/8/query"
PAGE_SIZE = 2000
OUT_FIELDS = [
    "API_NUMBER", "COMPANY_NAME", "STATUS", "STATUS_TEXT",
    "TOTAL_DEPTH", "LATITUDE", "LONGITUDE", "COMP_DATE",
    "PERMIT_DATE", "LOCATION", "TDFMTEXT", "FARM_NAME"
]
OUTPUT_PATH = os.path.join(os.path.dirname(__file__), "..", "geojson", "il_wells.geojson")


def categorize(status_text):
    """Map ISGS STATUS_TEXT to a display category."""
    if not status_text:
        return "other"
    t = status_text.lower()

    # Plugged takes priority — check first
    if "plugged" in t or "administratively" in t:
        return "plugged"

    # Producing
    if any(k in t for k in ["oil producer", "gas producer", "combination oil",
                             "coal bed methane", "coal mine methane"]):
        return "producing"

    # Injection / service
    if any(k in t for k in ["injection", "disposal", "storage", "observation",
                             "corrosion protection"]):
        return "injection"

    # Temporarily abandoned (not plugged — checked above)
    if "temporarily abandoned" in t:
        return "ta"

    # Everything else: dry holes, tests, permits, unknown, etc.
    return "other"


def epoch_to_year(epoch_ms):
    """Convert epoch milliseconds to year, or None."""
    if epoch_ms is None:
        return None
    try:
        return time.gmtime(epoch_ms / 1000).tm_year
    except (ValueError, OSError):
        return None


def fetch_page(offset):
    """Fetch one page of wells as GeoJSON."""
    params = urllib.parse.urlencode({
        "where": "1=1",
        "outFields": ",".join(OUT_FIELDS),
        "outSR": 4326,
        "f": "geojson",
        "resultRecordCount": PAGE_SIZE,
        "resultOffset": offset,
    })
    url = f"{BASE_URL}?{params}"
    req = urllib.request.Request(url, headers={"User-Agent": "ILOG-Dashboard/1.0"})

    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=30, context=_SSL_CTX) as resp:
                return json.loads(resp.read())
        except Exception as e:
            if attempt < 2:
                print(f"  Retry {attempt + 1} after error: {e}", file=sys.stderr)
                time.sleep(2 * (attempt + 1))
            else:
                raise


def process_feature(feat):
    """Simplify feature properties for the dashboard."""
    props = feat.get("properties", {})
    geom = feat.get("geometry")

    # Skip features with no geometry
    if not geom or not geom.get("coordinates"):
        return None
    coords = geom["coordinates"]
    if coords[0] is None or coords[1] is None:
        return None

    status_text = props.get("STATUS_TEXT") or ""
    category = categorize(status_text)
    comp_year = epoch_to_year(props.get("COMP_DATE"))
    permit_year = epoch_to_year(props.get("PERMIT_DATE"))

    return {
        "type": "Feature",
        "geometry": {
            "type": "Point",
            "coordinates": [round(coords[0], 6), round(coords[1], 6)]
        },
        "properties": {
            "api": props.get("API_NUMBER"),
            "operator": props.get("COMPANY_NAME"),
            "status": props.get("STATUS"),
            "status_text": status_text,
            "category": category,
            "depth_ft": props.get("TOTAL_DEPTH"),
            "comp_year": comp_year,
            "permit_year": permit_year,
            "location": props.get("LOCATION"),
            "formation": props.get("TDFMTEXT"),
            "farm": props.get("FARM_NAME"),
        }
    }


def main():
    print("Fetching Illinois wells from ISGS...", file=sys.stderr)

    all_features = []
    offset = 0
    categories = {}

    while True:
        print(f"  Fetching offset {offset}...", end="", file=sys.stderr, flush=True)
        page = fetch_page(offset)
        features = page.get("features", [])
        print(f" {len(features)} features", file=sys.stderr)

        if not features:
            break

        for feat in features:
            processed = process_feature(feat)
            if processed:
                cat = processed["properties"]["category"]
                categories[cat] = categories.get(cat, 0) + 1
                all_features.append(processed)

        offset += PAGE_SIZE

        # Rate limit: ~0.5s between requests
        time.sleep(0.5)

    # Summary
    print(f"\nTotal features: {len(all_features)}", file=sys.stderr)
    for cat, count in sorted(categories.items(), key=lambda x: -x[1]):
        print(f"  {cat}: {count:,}", file=sys.stderr)

    # Write GeoJSON
    geojson = {
        "type": "FeatureCollection",
        "features": all_features
    }

    os.makedirs(os.path.dirname(OUTPUT_PATH), exist_ok=True)
    with open(OUTPUT_PATH, "w") as f:
        json.dump(geojson, f)

    size_mb = os.path.getsize(OUTPUT_PATH) / (1024 * 1024)
    print(f"\nWrote {OUTPUT_PATH} ({size_mb:.1f} MB)", file=sys.stderr)


if __name__ == "__main__":
    main()
