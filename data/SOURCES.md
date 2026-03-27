# Data Sources & Vetting Framework

_Last updated: 2026-03-26_

## Source Hierarchy

1. **Primary government/regulatory data** (preferred) — EIA, USGS, IDNR, Census, IEPA, RRC (Texas)
2. **Peer-reviewed research** — ISGS publications, DOE/NETL reports
3. **News reporting** (flag as secondary; note publication and date)
4. **Advocacy/industry sources** (flag affiliation; treat as potentially partial) — FAI, IOGA, IPRB

## Confidence Ratings

| Rating | Meaning | Display |
|--------|---------|---------|
| High | Primary government source, current, complete | No flag needed |
| Medium | Derived, estimated, or from secondary source | Note methodology |
| Low | Advocacy source, outdated, or incomplete | Flag visually |

## Gap & Uncertainty Labels

- `[ESTIMATE]` — Value is estimated, interpolated, or modeled
- `[DATED: YYYY-MM]` — Data older than 36 months
- `[GAP]` — Known missing data; jurisdiction or field not covered
- `[SECONDARY]` — Source is news reporting or advocacy, not primary

## Citation Format

Chicago author-date. Every data file includes:
- `source_url` or publication reference
- `access_date` (ISO 8601)
- `jurisdiction` or scope
- `known_gaps`: list of missing items
- `notes`: anomalies or definitional inconsistencies

## Known Unit-of-Analysis Issues

- **Field polygons (ISGS) ≠ counties (production data)**: Fields cross county boundaries. Do not conflate field-level and county-level data without noting the mismatch.
- **Production data source**: IL does not collect operator-reported production. County figures come from the IL Petroleum Resources Board via purchaser reports. This is a known methodological limitation.
- **USGS reserve estimates**: The 2007 assessment (214M bbl undiscovered) is nearly 20 years old. Flag as `[DATED: 2007-01]`.

---

## Source Registry

### 1. ISGS Oil, Gas, and Gas Storage Fields (2024)
- **Type**: Primary government
- **Confidence**: High
- **URL**: https://clearinghouse.isgs.illinois.edu/data/geology/oil-gas-and-gas-storage-fields-illinois-2024
- **Access date**: 2026-03-25
- **Format**: Shapefile → GeoJSON (1,000 features: 725 oil, 172 gas, 103 gas storage)
- **Known gaps**: Field boundaries are based on available well data; some smaller fields may be approximated
- **Notes**: Suitable for 1:24,000 scale. CRS converted from EPSG:4269 to EPSG:4326. Simplified (0.001° tolerance).

### 2. Illinois Petroleum Resources Board — County Production (2024)
- **Type**: Industry board (state-authorized)
- **Confidence**: Medium
- **URL**: https://illinoispetroleumresourcesboard.org/2025/02/07/illinois-oil-production-increased-slightly-in-2024/
- **Access date**: 2026-03-25
- **Jurisdiction**: Illinois statewide, county-level
- **Known gaps**: Based on purchaser reports, not operator reports. Not all counties reported. Minor producers may be undercounted.
- **Notes**: First YoY increase since 2018. 7,212,196 barrels total.

### 3. EIA Illinois State Energy Profile
- **Type**: Primary federal government
- **Confidence**: High
- **URL**: https://www.eia.gov/state/index.php?sid=IL
- **Access date**: 2026-03-25
- **Known gaps**: State-level only, no county breakdown
- **Notes**: Confirms refining capacity (~1M bbl/day, 4th nationally)

### 4. IDNR Office of Oil & Gas Resource Management
- **Type**: Primary state government
- **Confidence**: High
- **URL**: https://dnr.illinois.gov/oilandgas.html
- **Access date**: 2026-03-25
- **Known gaps**: Orphan well locations not available as point data. Well-level data requires FOIA.
- **Notes**: 30,000+ actively monitored wells, 3,991 in Plugging and Restoration Fund

### 5. FAI State Permitting Playbook Part 2 (November 2025)
- **Type**: Advocacy/think tank [SECONDARY]
- **Confidence**: Medium — flag affiliation (Foundation for American Innovation)
- **Source**: PDF, 137 pages. Illinois section: pages 60-65.
- **Access date**: 2026-03-25
- **Known gaps**: Scorecard grades not clearly extractable from PDF tables
- **Notes**: Covers SEPA (IL has none), CAA, CWA, SESA. Key findings: no PALs in use despite being in SIP; SESA consultation requirement is unusual burden; lifetime permit system is a strength.

### 6. USGS Illinois Basin Oil & Gas Assessment (2007)
- **Type**: Primary federal government
- **Confidence**: Medium — **[DATED: 2007-01]**
- **URL**: https://www.usgs.gov/centers/central-energy-resources-science-center/science/illinois-basin-oil-and-gas-assessments
- **Access date**: 2026-03-25
- **Known gaps**: Nearly 20 years old. Does not reflect subsequent drilling or EOR activity.
- **Notes**: Mean estimates: 214M bbl oil, 4.65 Tcf gas, 24M bbl NGL undiscovered technically recoverable.

### 7. NPR Illinois / WGLT — Orphan Well Liability (Feb 2026)
- **Type**: News reporting [SECONDARY]
- **Confidence**: Medium
- **URL**: https://www.nprillinois.org/illinois/2026-02-09/taxpayers-could-be-on-the-hook-for-millions-in-cleanup-costs-from-oil-and-gas-wells
- **Access date**: 2026-03-25
- **Known gaps**: Liability estimate ($1B+) is from Northwestern/ClientEarth report — advocacy adjacent
- **Notes**: Key data points: 155K wells drilled since 1850s, 4,050 orphan wells, $100K avg plugging cost, $64.8M/yr PRF budget

### 8. US Census Bureau — County Boundaries (2023)
- **Type**: Primary federal government
- **Confidence**: High
- **URL**: https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html
- **Access date**: 2026-03-25
- **Notes**: cb_2023_us_county_500k, filtered to Illinois (FIPS 17), 102 counties

### 9. NETL — Basin Oriented Strategies for CO₂-EOR: Illinois & Michigan Basins (2021)
- **Type**: Primary federal government (DOE/NETL)
- **Confidence**: Medium — combines multiple study methodologies; ranges rather than point estimates
- **URL**: https://netl.doe.gov/sites/default/files/2021-03/Ill-Mich.pdf
- **Access date**: 2026-03-25
- **Notes**: CO₂-EOR recoverable: 0.9–1.3 Bbbl (IL Basin). Bypassed mobile oil: 1–4.1 Bbbl. OOIP: 14.1 Bbbl with ~24% recovered to date. Some figures combine IL + MI basins — IL-specific numbers extracted where available.
- **Known gaps**: Does not separate Illinois-only from Michigan Basin for all categories

### 10. Webb (2019) — Cypress Sandstone ROZ CO₂-EOR Assessment (ISGS/DOE)
- **Type**: Peer-reviewed government research
- **Confidence**: Medium — single-play assessment, not basin-wide
- **URL**: https://www.osti.gov/biblio/1545654
- **Access date**: 2026-03-25
- **Notes**: 27 ROZ prospects in Cypress Sandstone; 144–196 MMbbl recoverable via CO₂-EOR; up to 10.4 Gt CO₂ storage capacity. Play-level estimate only — not additive to NETL basin figures without double-counting risk.

### 11. EIA Refinery Capacity Report (January 2025)
- **Type**: Primary federal government
- **Confidence**: High
- **URL**: https://www.eia.gov/petroleum/refinerycapacity/
- **Access date**: 2026-03-25
- **Notes**: 4 IL refineries, 1,057,500 bbl/cd total atmospheric crude distillation capacity. Coordinates from EPA Facility Registry/GHGRP.

### 12. EIA US Energy Atlas — Crude Oil Trunk Pipelines
- **Type**: Primary federal government
- **Confidence**: High
- **URL**: https://services5.arcgis.com/vNzamREXvX2WcX6d/arcgis/rest/services/EIA_Crude_Oil_Pipeline/FeatureServer
- **Access date**: 2026-03-25
- **Notes**: Clipped to IL bounding box + 0.5° buffer. 20 segments. Trunk lines only — gathering lines not included.
- **Data vintage**: EIA ArcGIS feature service; underlying data updated periodically. No dataset-level publication date available from the service metadata. Access date reflects when data was downloaded; actual pipeline conditions may lag by 1–2 years.

### 13. EIA US Energy Atlas — Petroleum Product Pipelines
- **Type**: Primary federal government
- **Confidence**: High
- **URL**: https://services5.arcgis.com/vNzamREXvX2WcX6d/arcgis/rest/services/US_Petroleum_Product_Pipeline_EIA/FeatureServer
- **Access date**: 2026-03-25
- **Notes**: Clipped to IL bounding box + 0.5° buffer. 58 segments. Major product pipelines.
- **Data vintage**: Same caveat as source #12. EIA ArcGIS services do not publish a dataset-level last-updated date.

### 14. HIFLD — Natural Gas Interstate and Intrastate Pipelines
- **Type**: Primary federal government (DHS/HIFLD, via EPA ArcGIS copy)
- **Confidence**: High — **[DATED: unknown]** (HIFLD does not publish dataset vintage)
- **URL**: https://services.arcgis.com/cJ9YHowT8TU7DUyn/arcgis/rest/services/Natural_Gas_Pipelines___Copy_shp/FeatureServer
- **Access date**: 2026-03-25
- **Notes**: Clipped to IL bounding box + 0.5° buffer. 1,612 segments (797 interstate, 815 intrastate). Simplified to ~20 points/segment. Gathering lines not included.
- **Data vintage**: HIFLD pipeline data is known to lag current conditions by several years. DHS does not publish a dataset-level update date. Treat as potentially stale — verify critical pipeline routing against operator filings if needed.

### 15. EIA Form 860 — Power Plants (via US Energy Atlas ArcGIS)
- **Type**: Primary federal government
- **Confidence**: High
- **URL**: https://services1.arcgis.com/0MSEUqKaxRlEPj5g/arcgis/rest/services/Power_Plants_in_the_U_S_/FeatureServer
- **Access date**: 2026-03-25
- **Notes**: Filtered to IL + NG_MW >= 25. 40 plants, 14,185 MW total gas capacity. Excludes small plants < 25 MW.

### 16. USGS FS 2007-3058 — New Albany Shale Continuous Gas Assessment Unit
- **Type**: Primary federal government
- **Confidence**: Medium — **[DATED: 2007-06]**
- **URL**: https://pubs.usgs.gov/fs/2007/3058/fs2007-3058.pdf
- **Access date**: 2026-03-25
- **Notes**: Mean 3.79 Tcf technically recoverable gas (range 1.3–8.1 Tcf) from the New Albany Shale Continuous Gas AU. This is a subset of the 4.65 Tcf total basin gas estimate (Source #6) — not additive. The New Albany Shale is the primary source rock for the entire Illinois Basin.
- **Known gaps**: Nearly 20 years old. Does not reflect advances in horizontal drilling or hydraulic fracturing since 2007.

### 17. EIA — Review of Emerging Resources: U.S. Shale Gas and Shale Oil Plays (2011)
- **Type**: Primary federal government
- **Confidence**: Medium — **[DATED: 2011]**
- **URL**: https://www.eia.gov/analysis/studies/usshalegas/pdf/usshaleplays.pdf
- **Access date**: 2026-03-25
- **Notes**: Estimates ~11 Tcf gas and 189 MMbbl oil technically recoverable from New Albany Shale. Uses more aggressive assumptions than USGS 2007 methodology. Contains separate New Albany Shale chapter with geology, development history, and resource estimates.
- **Known gaps**: Pre-dates Woolsey Energy's Illinois development attempt (2012–2017) and the HVHF Regulatory Act's practical effects. Cost/economics assumptions reflect 2008–2010 conditions.

### 18. Webb et al. (2024) — ROZ Fairways in Illinois Basin
- **Type**: Peer-reviewed research (ISGS/DOE-funded)
- **Confidence**: High — most current published EOR resource assessment for the Illinois Basin
- **URL**: https://www.sciencedirect.com/science/article/pii/S294989102400263X
- **Access date**: 2026-03-25
- **Notes**: Expanded ROZ assessment beyond Cypress Sandstone (Webb 2019) to include Tar Springs, Carper Sandstones, and Middle Devonian. 41 ROZ prospects identified. P50 OOIP: 5 billion barrels (35% of the estimated 14.1B bbl conventional OOIP). Supersedes Source #10 (Webb 2019, Cypress-only: 144–196 MMbbl recoverable).
- **Known gaps**: OOIP is not the same as recoverable oil. Recovery factor depends on CO₂ supply, well spacing, and injection strategy — not quantified in this study for the expanded formations.

### 19. Navigator CO₂ Ventures — Heartland Greenway Pipeline Cancellation (Oct 2023)
- **Type**: News reporting / company announcement [SECONDARY]
- **Confidence**: High — factual event (project cancellation)
- **URL**: https://navigatorco2.com/
- **Access date**: 2026-03-25
- **Notes**: $3.2B proposed CO₂ pipeline spanning Iowa, Minnesota, South Dakota, Nebraska, and Illinois. Cancelled October 2023 after failing to secure sufficient voluntary easements and facing regulatory opposition. Would have been the largest CO₂ pipeline network in the US and a potential CO₂ supply source for Illinois Basin EOR.
- **Known gaps**: Final route and capacity details were never finalized.

### 20. ADM/MGSC Decatur CCS Project — NETL MGSC Phase III
- **Type**: Primary federal government (DOE/NETL)
- **Confidence**: High
- **URL**: https://netl.doe.gov/node/7481
- **Access date**: 2026-03-25
- **Notes**: Archer Daniels Midland's Illinois Basin–Decatur Project injected 2.7 million tonnes CO₂ into the Mt. Simon Sandstone (saline formation) from 2011–2014. Proved geological suitability for CO₂ injection in the Illinois Basin. Targets saline storage, not EOR — different reservoir, different economics.
- **Known gaps**: Does not directly address EOR feasibility in oil-bearing formations.

### 21. IRA Section 45Q Tax Credit — Enhanced Oil Recovery
- **Type**: Primary federal government (US tax code)
- **Confidence**: High
- **Notes**: Inflation Reduction Act (2022) increased Section 45Q credit to $60/ton for CO₂ used in EOR (up from $35). Direct air capture qualifies for $85/ton. Credits apply for 12 years from equipment placed in service. Significantly improves CO₂-EOR economics but no published analysis applies enhanced 45Q to Illinois Basin specifically.
- **Known gaps**: [GAP] — no published economic analysis incorporating enhanced 45Q credits for IL Basin CO₂-EOR.

### 22. Hart Energy — New Albany Shale Economics
- **Type**: Industry trade press [SECONDARY]
- **Confidence**: Medium — trade publication, not peer-reviewed
- **Access date**: 2026-03-25
- **Notes**: Referenced for New Albany Shale breakeven economics. NAS has lowest gas content of any major US shale (40–80 cf/ton) and clay-rich mineralogy requiring nitrogen-based frac treatments. Breakeven thresholds estimated at >$5/MMBtu gas or >$70/bbl oil.
- **Known gaps**: No rigorous published breakeven study exists for NAS specifically. Thresholds are estimates from industry commentary. [ESTIMATE]

### 23. RRC Oil & Gas Fees & Surcharges (Texas)
- **Type**: Primary state government (Railroad Commission of Texas)
- **Confidence**: High
- **URL**: https://www.rrc.texas.gov/oil-and-gas/applications-and-permits/oil-gas-fees-surcharges/
- **Access date**: 2026-03-26
- **Notes**: W-1 drilling permit fees scaled by well depth ($200–$500 base, with 150% surcharge under Statewide Rule 3.78 yielding $500–$750 effective). Used as Texas benchmark for IL permit fee comparison.

### 24. Texas Natural Resources Code §91.1042 — Financial Assurance (Blanket Bond)
- **Type**: Primary state government (Texas Legislature)
- **Confidence**: High
- **URL**: https://texas.public.law/statutes/tex._nat._resources_code_section_91.1042
- **Access date**: 2026-03-26
- **Notes**: Blanket bond tiers: $25,000 (≤10 wells), $50,000 (11–99 wells), $250,000 (100+ wells). Individual bond alternative at $2/ft well depth (§91.1041). Used as Texas benchmark for IL surety bond comparison.

### 25. RRC Oilfield Cleanup Program Annual Report 2024
- **Type**: Primary state government (Railroad Commission of Texas)
- **Confidence**: High
- **URL**: https://www.rrc.texas.gov/media/iadli5ig/2024-oilfield-cleanup-program-annual-report-final.pdf
- **Access date**: 2026-03-26
- **Notes**: 1,012 state-managed wells plugged in FY2024, $34M total (~$34K/well average). 8,347 orphan wells reported August 2024. [ESTIMATE] — state-managed plugging cost excludes surface reclamation; deep or complex wells can far exceed average. Used as Texas benchmark for IL plugging cost and orphan well comparisons.
