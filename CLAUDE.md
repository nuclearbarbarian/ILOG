# Illinois Oil & Gas Production Dashboard

## What This Is
Interactive map/dashboard revealing economic opportunities for oil and gas production in Illinois and the policy obstacles inhibiting development. Built for journalists, energy enthusiasts, and staffers.

## Architecture
- Vanilla JS + MapLibre GL JS map, static site for GitHub Pages
- Penney Design System (1940s trade journal aesthetic)
- No build step, no frameworks

## File Structure
```
css/styles.css          — All styles, Penney Design System tokens
js/map.js               — MapLibre GL JS map, layer management
js/sidebar.js           — Filters, stats, sparklines
js/card.js              — Detail card rendering
js/data-loader.js       — Fetch JSON, manage state
data/geojson/           — ISGS field polygons, IL county boundaries
data/production/        — County production JSON
data/regulatory/        — Permit, bonding, policy JSON
data/manual/            — Hand-entered data with citations
data/SOURCES.md         — Ultan data vetting framework
```

## Data Rules (Ultan Framework)
- Every quantitative claim must cite a source inline
- Estimates labeled `[ESTIMATE]`, stale data labeled `[DATED: YYYY-MM]`
- Gaps logged, not silently omitted
- Source hierarchy: govt primary > peer-reviewed > news > advocacy
- See `data/SOURCES.md` for full framework

## Design Rules
- All colors, fonts, spacing from Penney Design System tokens — no raw hex/px
- Monochrome carries 90% of visual load; spot color for emphasis only
- 44px minimum touch targets on mobile
- Every chart/map makes one argument

## Non-Negotiable
- Never modify existing JS files for mobile behavior (additive module pattern)
- Never use transform: translateY() for scrollable fixed-position elements
- All mobile code goes in js/mobile.js only
