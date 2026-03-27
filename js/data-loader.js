/* ============================================================
   Data Loader — Fetch and manage all dashboard data
   ============================================================ */

var DataLoader = (function () {
  var state = {
    counties: null,       // GeoJSON — IL county boundaries
    production: null,     // JSON — county production data
    regulatory: null,     // JSON — regulatory framework
    historical: null,     // JSON — historical production sparkline data
    refineries: null,     // GeoJSON — IL refineries (4 points)
    pipelinesCrude: null, // GeoJSON — crude oil trunk pipelines
    pipelinesProduct: null, // GeoJSON — petroleum product pipelines
    powerPlants: null,    // GeoJSON — gas power plants (>= 25 MW)
    infrastructure: null, // JSON — downstream/generation sidebar data
    loaded: false,
    infrastructureLoaded: false
    // NOTE: Fields and gas pipelines now load directly via PMTiles in MapLibre
    // (see map.js). No GeoJSON fetch needed for those layers.
  };

  /* --- Color constants ---
     MapLibre expressions and Canvas API cannot resolve CSS var().
     These values mirror the CSS design tokens in styles.css.
     Update both if the palette changes. */
  var COLORS = {
    INK:        '#1A1A1A',  // --color-ink
    PAPER:      '#FDFCF9',  // --color-paper
    NEWSPRINT:  '#F5F2E8',  // --color-newsprint
    WARM_GRAY:  '#9C9788',  // --color-warm-gray
    RED:        '#8B2B2B',  // --color-red
    BLUE:       '#2B4B6F',  // --color-blue
    YELLOW:     '#C4A035',  // --color-yellow
    GREEN:      '#3D5C3D',  // --color-green
    GRAY_90:    '#2D2D2D',  // --color-gray-90
    GRAY_70:    '#5C5C5C',  // --color-gray-70
    GRAY_50:    '#8A8A8A',  // --color-gray-50
    GRAY_30:    '#B8B8B8',  // --color-gray-30
    GRAY_15:    '#DCDCDC',  // --color-gray-15
    // Choropleth tiers — wider contrast spread per accessibility review
    CHORO_5:    '#1A1A1A',
    CHORO_4:    '#4A4A4A',
    CHORO_3:    '#7A7A7A',
    CHORO_2:    '#ABABAB',
    CHORO_1:    '#D5D5D5'
  };

  // Production tier thresholds (barrels) for choropleth
  // Wider contrast spread per accessibility review
  var TIERS = [
    { min: 1000000, label: '1M+',        color: COLORS.CHORO_5, unit: 'bbl' },
    { min: 500000,  label: '500K–1M',    color: COLORS.CHORO_4, unit: 'bbl' },
    { min: 100000,  label: '100K–500K',  color: COLORS.CHORO_3, unit: 'bbl' },
    { min: 10000,   label: '10K–100K',   color: COLORS.CHORO_2, unit: 'bbl' },
    { min: 1,       label: '<10K',       color: COLORS.CHORO_1, unit: 'bbl' },
    { min: 0,       label: 'No production data', color: COLORS.NEWSPRINT, unit: '' }
  ];

  // Special tier for known producers with unreported quantities
  var KNOWN_PRODUCER_TIER = { label: 'Known producer (qty N/A)', color: COLORS.BLUE, opacity: 0.25 };

  // Core files — required for the dashboard to function
  var CORE_FILES = [
    'data/geojson/il_counties.geojson',
    'data/production/county_production.json',
    'data/regulatory/regulatory_framework.json',
    'data/production/historical_production.json',
    'data/production/well_counts_by_county.json'
  ];

  // Infrastructure files — loaded after core; failure is non-fatal
  // NOTE: Gas pipelines now served via PMTiles (map.js handles directly)
  var INFRA_FILES = [
    'data/geojson/il_refineries.geojson',
    'data/geojson/il_pipelines_crude.geojson',
    'data/geojson/il_pipelines_product.geojson',
    'data/geojson/il_gas_power_plants.geojson',
    'data/infrastructure/energy_infrastructure.json'
  ];

  function checkedFetch(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error(url + ' returned ' + r.status);
      return r.json();
    });
  }

  function loadAll() {
    // Phase 1: Core data (counties, production, regulatory, historical)
    return Promise.all(CORE_FILES.map(checkedFetch))
    .then(function (coreResults) {
      state.counties = coreResults[0];
      state.production = coreResults[1];
      state.regulatory = coreResults[2];
      state.historical = coreResults[3];
      state.wellCounts = coreResults[4];

      attachProductionToCounties();
      state.loaded = true;

      // Phase 2: Infrastructure data — fire and forget (truly non-blocking).
      // Dashboard renders immediately with core data; infrastructure layers
      // populate asynchronously when ready.
      loadInfrastructure();

      return state;
    });
  }

  function loadInfrastructure() {
    Promise.all(INFRA_FILES.map(checkedFetch))
      .then(function (infraResults) {
        state.refineries = infraResults[0];
        state.pipelinesCrude = infraResults[1];
        state.pipelinesProduct = infraResults[2];
        state.powerPlants = infraResults[3];
        state.infrastructure = infraResults[4];
        state.infrastructureLoaded = true;

        // Notify map and sidebar if they are already initialized
        if (typeof MapView !== 'undefined') MapView.addInfrastructure(state);
        if (typeof Sidebar !== 'undefined') Sidebar.addDownstream(state);
      })
      .catch(function (err) {
        console.warn('Infrastructure data failed to load:', err.message,
          '— dashboard will function without infrastructure layers.');
        state.infrastructureLoaded = false;
      });
  }

  function attachProductionToCounties() {
    var countyData = state.production.counties;
    var top15 = state.production.top_15_rank;

    state.counties.features.forEach(function (feature) {
      var name = feature.properties.name;
      var match = countyData[name];

      if (match) {
        feature.properties.production_2024 = match.production_2024;
        feature.properties.production_2025 = match.production_2025 || null;
        feature.properties.change_2024_bbl = match.change_2024_bbl || null;
        feature.properties.change_2025_bbl = match.change_2025_bbl || null;
        feature.properties.change_2025_note = match.change_2025_note || null;
        feature.properties.state_share_pct = match.state_share_pct || null;
        feature.properties.note = match.note || '';
        feature.properties.fips = match.fips;
      } else {
        feature.properties.production_2024 = null;
        feature.properties.note = '';
      }

      var rankIdx = top15.indexOf(name);
      feature.properties.top_15 = rankIdx !== -1;
      feature.properties.top_15_rank = rankIdx !== -1 ? rankIdx + 1 : null;
    });
  }

  function getTierForProduction(barrels, isKnownProducer) {
    if (barrels === null || barrels === undefined) {
      return isKnownProducer ? KNOWN_PRODUCER_TIER : TIERS[TIERS.length - 1];
    }
    for (var i = 0; i < TIERS.length; i++) {
      if (barrels >= TIERS[i].min) {
        return TIERS[i];
      }
    }
    return TIERS[TIERS.length - 1];
  }

  function getCountyNames() {
    if (!state.counties) return [];
    return state.counties.features
      .map(function (f) { return f.properties.name; })
      .sort();
  }

  function getCountyProduction(name) {
    if (!state.production) return null;
    return state.production.counties[name] || null;
  }

  function formatBarrels(n) {
    if (n === null || n === undefined) return '—';
    if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
    if (n >= 1000) return Math.round(n / 1000) + 'K';
    return n.toLocaleString();
  }

  function formatNumber(n) {
    if (n === null || n === undefined) return '—';
    return n.toLocaleString();
  }

  function formatMW(n) {
    if (n === null || n === undefined) return '—';
    if (n >= 1000) return (n / 1000).toFixed(1) + ' GW';
    return Math.round(n) + ' MW';
  }

  return {
    loadAll: loadAll,
    state: state,
    COLORS: COLORS,
    TIERS: TIERS,
    KNOWN_PRODUCER_TIER: KNOWN_PRODUCER_TIER,
    getTierForProduction: getTierForProduction,
    getCountyNames: getCountyNames,
    getCountyProduction: getCountyProduction,
    formatBarrels: formatBarrels,
    formatNumber: formatNumber,
    formatMW: formatMW
  };
})();
