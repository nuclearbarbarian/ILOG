/* ============================================================
   Map — MapLibre GL JS map with county choropleth and field overlays
   ============================================================ */

var MapView = (function () {
  var map;
  var popup;           // Reusable popup instance for hover
  var mapLoaded = false;
  var pendingInfraData = null; // Buffered infra data if it arrives before map load
  var countiesData;    // Reference to county GeoJSON (for zoomToCounty)

  // Shared color reference (set once in init, after DataLoader is available)
  var C;

  // Illinois Basin center
  var IL_CENTER = [-88.8, 39.0]; // [lng, lat] — MapLibre uses [lng, lat]
  var IL_ZOOM = 7;

  /* --- All MapLibre layer IDs, grouped for toggle management --- */
  var LAYER_IDS = {
    countyFill: 'counties-fill',
    countyLine: 'counties-line',
    oilFields: 'oil-fields',
    oilFieldsLine: 'oil-fields-line',
    gasFields: 'gas-fields',
    gasFieldsLine: 'gas-fields-line',
    storageFields: 'storage-fields',
    storageFieldsLine: 'storage-fields-line',
    refineries: 'refineries',
    pipelinesCrude: 'pipelines-crude',
    pipelinesProduct: 'pipelines-product',
    pipelinesGas: 'pipelines-gas',
    powerPlants: 'power-plants',
    wellsOverview: 'wells-overview',
    wellsDetail: 'wells-detail'
  };

  /* Well category → color mapping */
  var WELL_COLORS = {
    producing: '#2d7d46',   // green
    ta:        '#c49a2a',   // yellow/warning
    injection: '#4a7fb5',   // blue
    plugged:   '#999999',   // gray
    other:     '#cccccc'    // light gray
  };

  function init(data) {
    C = DataLoader.COLORS;
    countiesData = data.counties;

    // Register PMTiles protocol for vector tile sources
    var pmtilesProtocol = new pmtiles.Protocol();
    maplibregl.addProtocol('pmtiles', pmtilesProtocol.tile);

    map = new maplibregl.Map({
      container: 'map',
      style: {
        version: 8,
        sources: {
          'carto-nolabels': {
            type: 'raster',
            tiles: [
              'https://a.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}@2x.png',
              'https://b.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}@2x.png',
              'https://c.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}@2x.png'
            ],
            tileSize: 256,
            attribution: '&copy; OpenStreetMap contributors &copy; CARTO'
          },
          'carto-labels': {
            type: 'raster',
            tiles: [
              'https://a.basemaps.cartocdn.com/light_only_labels/{z}/{x}/{y}@2x.png',
              'https://b.basemaps.cartocdn.com/light_only_labels/{z}/{x}/{y}@2x.png',
              'https://c.basemaps.cartocdn.com/light_only_labels/{z}/{x}/{y}@2x.png'
            ],
            tileSize: 256
          }
        },
        layers: [
          { id: 'basemap', type: 'raster', source: 'carto-nolabels', minzoom: 0, maxzoom: 19 }
        ]
      },
      center: IL_CENTER,
      zoom: IL_ZOOM,
      minZoom: 5,
      maxZoom: 14
    });

    // Navigation controls (zoom +/-)
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left');

    // Reusable popup for hover tooltips
    popup = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: false,
      maxWidth: '260px'
    });

    function onMapReady() {
      if (mapLoaded) return; // guard against double-fire
      mapLoaded = true;

      addCountyLayers(data);
      addFieldLayers(data);
      addWellLayers();

      // Infrastructure may have arrived before map loaded (race condition).
      // Use pending data if available, otherwise try core data (which won't
      // have infra yet — that's fine, addInfrastructure() handles the async case).
      var infraData = pendingInfraData || data;
      addInfrastructureLayers(infraData);
      pendingInfraData = null;

      // Labels on top of everything
      map.addLayer({ id: 'labels', type: 'raster', source: 'carto-labels', minzoom: 0, maxzoom: 19 });

      buildLegend();
      bindLayerToggles();
      bindInteractions();

      // Hide loading overlay
      document.getElementById('loading').style.display = 'none';
    }

    // MapLibre's 'load' event waits for all tiles to download, which can be
    // slow on constrained connections. Since we use an inline style object,
    // the style is parsed almost immediately — poll for readiness instead.
    function waitForStyle() {
      if (map.isStyleLoaded()) {
        onMapReady();
      } else {
        setTimeout(waitForStyle, 50);
      }
    }
    waitForStyle();
  }

  /* --- County choropleth --- */

  function addCountyLayers(data) {
    map.addSource('counties', { type: 'geojson', data: data.counties });

    // Build data-driven fill-color expression from production tiers
    var colorExpr = buildCountyColorExpr(data.counties);
    var opacityExpr = buildCountyOpacityExpr(data.counties);

    map.addLayer({
      id: LAYER_IDS.countyFill,
      source: 'counties',
      type: 'fill',
      paint: {
        'fill-color': colorExpr,
        'fill-opacity': opacityExpr
      }
    });

    map.addLayer({
      id: LAYER_IDS.countyLine,
      source: 'counties',
      type: 'line',
      paint: {
        'line-color': C.INK,
        'line-width': 0.8,
        'line-opacity': 0.6
      }
    });

    // State outline — always visible, independent of county toggle
    fetch('data/geojson/il_state_outline.geojson')
      .then(function (r) { return r.json(); })
      .then(function (stateGeoJSON) {
        map.addSource('state-outline', { type: 'geojson', data: stateGeoJSON });
        map.addLayer({
          id: 'state-outline',
          source: 'state-outline',
          type: 'line',
          paint: {
            'line-color': C.INK,
            'line-width': 2.5,
            'line-opacity': 1
          }
        });
      })
      .catch(function () { /* state outline is non-critical */ });
  }

  function buildCountyColorExpr(countyGeoJSON) {
    // ['match', ['get', 'name'], 'White', '#1A1A1A', 'Marion', '#4A4A4A', ..., fallback]
    var expr = ['match', ['get', 'name']];
    countyGeoJSON.features.forEach(function (f) {
      var p = f.properties;
      var tier = DataLoader.getTierForProduction(p.production_2024, p.top_15);
      expr.push(p.name, tier.color);
    });
    expr.push(C.NEWSPRINT); // fallback for unmatched
    return expr;
  }

  function buildCountyOpacityExpr(countyGeoJSON) {
    var expr = ['match', ['get', 'name']];
    countyGeoJSON.features.forEach(function (f) {
      var p = f.properties;
      var tier = DataLoader.getTierForProduction(p.production_2024, p.top_15);
      expr.push(p.name, tier.opacity || 0.7);
    });
    expr.push(0.7); // fallback
    return expr;
  }

  /* --- Field layers (oil, gas, storage) --- */

  function addFieldLayers(data) {
    // PMTiles vector tile source — loads tiles on demand instead of full GeoJSON
    map.addSource('fields', {
      type: 'vector',
      url: 'pmtiles://data/tiles/il_fields.pmtiles'
    });

    // Oil fields — default visible
    map.addLayer({
      id: LAYER_IDS.oilFields,
      source: 'fields',
      'source-layer': 'fields',
      type: 'fill',
      filter: ['==', ['get', 'field_type'], 'OIL'],
      paint: { 'fill-color': C.BLUE, 'fill-opacity': 0.3 }
    });
    map.addLayer({
      id: LAYER_IDS.oilFieldsLine,
      source: 'fields',
      'source-layer': 'fields',
      type: 'line',
      filter: ['==', ['get', 'field_type'], 'OIL'],
      paint: { 'line-color': C.BLUE, 'line-width': 0.5, 'line-opacity': 0.5 }
    });

    // Gas fields — default hidden
    map.addLayer({
      id: LAYER_IDS.gasFields,
      source: 'fields',
      'source-layer': 'fields',
      type: 'fill',
      filter: ['==', ['get', 'field_type'], 'GAS'],
      layout: { visibility: 'none' },
      paint: { 'fill-color': C.RED, 'fill-opacity': 0.3 }
    });
    map.addLayer({
      id: LAYER_IDS.gasFieldsLine,
      source: 'fields',
      'source-layer': 'fields',
      type: 'line',
      filter: ['==', ['get', 'field_type'], 'GAS'],
      layout: { visibility: 'none' },
      paint: { 'line-color': C.RED, 'line-width': 0.5, 'line-opacity': 0.5 }
    });

    // Gas storage fields — default hidden
    map.addLayer({
      id: LAYER_IDS.storageFields,
      source: 'fields',
      'source-layer': 'fields',
      type: 'fill',
      filter: ['==', ['get', 'field_type'], 'GAS STORAGE'],
      layout: { visibility: 'none' },
      paint: { 'fill-color': C.YELLOW, 'fill-opacity': 0.3 }
    });
    map.addLayer({
      id: LAYER_IDS.storageFieldsLine,
      source: 'fields',
      'source-layer': 'fields',
      type: 'line',
      filter: ['==', ['get', 'field_type'], 'GAS STORAGE'],
      layout: { visibility: 'none' },
      paint: { 'line-color': C.YELLOW, 'line-width': 0.5, 'line-opacity': 0.5 }
    });
  }

  /* --- Infrastructure layers: refineries, pipelines, power plants --- */

  function addInfrastructureLayers(data) {
    addPipelineLayers(data);
    if (data.refineries) addRefineryLayer(data);
    if (data.powerPlants) addPowerPlantLayer(data);
  }

  function addPipelineLayers(data) {
    // Pipelines added first so they render below point markers.
    // All default hidden.
    if (data.pipelinesCrude) {
      map.addSource('pipelines-crude', { type: 'geojson', data: data.pipelinesCrude });
      map.addLayer({
        id: LAYER_IDS.pipelinesCrude,
        source: 'pipelines-crude',
        type: 'line',
        layout: { visibility: 'none' },
        paint: { 'line-color': C.BLUE, 'line-width': 2.5, 'line-opacity': 0.6 }
      });
    }

    if (data.pipelinesProduct) {
      map.addSource('pipelines-product', { type: 'geojson', data: data.pipelinesProduct });
      map.addLayer({
        id: LAYER_IDS.pipelinesProduct,
        source: 'pipelines-product',
        type: 'line',
        layout: { visibility: 'none' },
        paint: {
          'line-color': C.GRAY_70,
          'line-width': 2.5,
          'line-opacity': 0.6,
          'line-dasharray': [6, 4]
        }
      });
    }

    // Gas pipelines — PMTiles (1,612 segments, loaded tile-by-tile)
    map.addSource('pipelines-gas', {
      type: 'vector',
      url: 'pmtiles://data/tiles/il_pipelines_gas.pmtiles'
    });
    map.addLayer({
      id: LAYER_IDS.pipelinesGas,
      source: 'pipelines-gas',
      'source-layer': 'gas_pipelines',
      type: 'line',
      layout: { visibility: 'none' },
      paint: {
        'line-color': C.RED,
        'line-width': 2,
        'line-opacity': 0.4,
        'line-dasharray': [2, 4]
      }
    });
  }

  function addRefineryLayer(data) {
    map.addSource('refineries', { type: 'geojson', data: data.refineries });
    map.addLayer({
      id: LAYER_IDS.refineries,
      source: 'refineries',
      type: 'circle',
      layout: { visibility: 'none' },
      paint: {
        'circle-radius': [
          'interpolate', ['linear'], ['get', 'capacity_bbl_day'],
          170000, 8,
          346000, 14
        ],
        'circle-color': C.INK,
        'circle-opacity': 0.9,
        'circle-stroke-color': C.PAPER,
        'circle-stroke-width': 2.5,
        'circle-stroke-opacity': 1
      }
    });
  }

  function addPowerPlantLayer(data) {
    map.addSource('power-plants', { type: 'geojson', data: data.powerPlants });
    map.addLayer({
      id: LAYER_IDS.powerPlants,
      source: 'power-plants',
      type: 'circle',
      layout: { visibility: 'none' },
      paint: {
        'circle-radius': [
          'interpolate', ['linear'], ['get', 'capacity_mw'],
          25, 6,
          1350, 12
        ],
        'circle-color': C.GREEN,
        'circle-opacity': 0.6,
        'circle-stroke-color': C.INK,
        'circle-stroke-width': 1.5,
        'circle-stroke-opacity': 0.8
      }
    });
  }

  /* --- Well layers (two PMTiles sources: overview + detail) --- */

  function addWellLayers() {
    // Color expression shared by both layers
    var colorExpr = [
      'match', ['get', 'cat'],
      'producing', WELL_COLORS.producing,
      'ta',        WELL_COLORS.ta,
      'injection', WELL_COLORS.injection,
      'plugged',   WELL_COLORS.plugged,
      'other',     WELL_COLORS.other,
      WELL_COLORS.other // fallback
    ];

    // Sort key: higher-priority statuses render on top
    var sortExpr = [
      'match', ['get', 'cat'],
      'producing', 5,
      'ta', 4,
      'injection', 3,
      'plugged', 2,
      'other', 1,
      0
    ];

    // Overview source: zoom 8-11, category only (6.6 MB)
    map.addSource('wells-overview', {
      type: 'vector',
      url: 'pmtiles://data/tiles/il_wells_overview.pmtiles'
    });
    map.addLayer({
      id: LAYER_IDS.wellsOverview,
      source: 'wells-overview',
      'source-layer': 'wells',
      type: 'circle',
      minzoom: 8,
      maxzoom: 12,  // hand off to detail at zoom 12
      layout: { visibility: 'none', 'circle-sort-key': sortExpr },  // default OFF
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 1.5, 11, 3],
        'circle-color': colorExpr,
        'circle-opacity': [
          'match', ['get', 'cat'],
          'producing', 0.7,
          'ta', 0.7,
          'injection', 0.4,
          'plugged', 0.15,
          'other', 0.15,
          0.3
        ]
      }
    });

    // Detail source: zoom 12-14, full properties (28.7 MB)
    map.addSource('wells-detail', {
      type: 'vector',
      url: 'pmtiles://data/tiles/il_wells.pmtiles'
    });
    map.addLayer({
      id: LAYER_IDS.wellsDetail,
      source: 'wells-detail',
      'source-layer': 'wells',
      type: 'circle',
      minzoom: 12,
      layout: { visibility: 'none', 'circle-sort-key': sortExpr },  // default OFF
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 3, 14, 5],
        'circle-color': colorExpr,
        'circle-opacity': [
          'match', ['get', 'cat'],
          'producing', 0.8,
          'ta', 0.8,
          'injection', 0.5,
          'plugged', 0.25,
          'other', 0.2,
          0.4
        ],
        'circle-stroke-color': '#000000',
        'circle-stroke-width': 0.5,
        'circle-stroke-opacity': 0.3
      }
    });
  }

  /* --- Interactions (click + hover for all layers) --- */

  function bindInteractions() {
    // County interactions
    bindHover(LAYER_IDS.countyFill, function (props) {
      var prod = DataLoader.formatBarrels(props.production_2024);
      var rank = props.top_15_rank ? ' (#' + props.top_15_rank + ')' : '';
      var html = '<div class="popup__title">' + props.name + ' County' + rank + '</div>' +
        '<div class="popup__stat">Production (2024): ' + prod + ' bbl</div>';
      if (props.note) html += '<div class="popup__stat" style="color: var(--color-warm-gray);">' + props.note + '</div>';
      return html;
    });
    // Point layers that take click priority over county fill
    var pointLayers = [LAYER_IDS.wellsDetail, LAYER_IDS.refineries, LAYER_IDS.powerPlants];
    map.on('click', LAYER_IDS.countyFill, function (e) {
      var hits = map.queryRenderedFeatures(e.point, { layers: pointLayers });
      if (hits.length > 0) return;
      if (e.features && e.features.length) {
        Card.showCounty(parseProps(e.features[0].properties));
      }
    });

    // Field interactions (oil, gas, storage)
    var fieldFillLayers = [LAYER_IDS.oilFields, LAYER_IDS.gasFields, LAYER_IDS.storageFields];
    fieldFillLayers.forEach(function (layerId) {
      bindHover(layerId, function (props) {
        return '<div class="popup__title">' + props.field_name + '</div>' +
          '<div class="popup__stat">' + props.field_type + '</div>';
      });
      map.on('click', layerId, function (e) {
        if (e.features && e.features.length) {
          Card.showField(parseProps(e.features[0].properties));
        }
      });
    });

    // Refinery interactions
    bindHover(LAYER_IDS.refineries, function (props) {
      return '<div class="popup__title">' + props.name + '</div>' +
        '<div class="popup__stat">' + DataLoader.formatNumber(props.capacity_bbl_day) + ' bbl/day</div>' +
        '<div class="popup__stat">' + props.operator + '</div>';
    });
    map.on('click', LAYER_IDS.refineries, function (e) {
      if (e.features && e.features.length) {
        Card.showRefinery(propsWithCoords(e.features[0]));
      }
    });

    // Pipeline interactions (crude and product only — gas is non-interactive due to
    // 1,612 segments with low metadata quality from HIFLD)
    [LAYER_IDS.pipelinesCrude, LAYER_IDS.pipelinesProduct].forEach(function (layerId) {
      bindHover(layerId, function (props) {
        var name = props.pipeline_name || props.operator || 'Pipeline';
        var commodity = layerId === LAYER_IDS.pipelinesCrude ? 'Crude Oil' : 'Products';
        return '<div class="popup__title">' + name + '</div>' +
          '<div class="popup__stat">' + commodity + ' · ' + (props.operator || '') + '</div>';
      });
      map.on('click', layerId, function (e) {
        if (e.features && e.features.length) {
          Card.showPipeline(parseProps(e.features[0].properties));
        }
      });
    });

    // Power plant interactions
    bindHover(LAYER_IDS.powerPlants, function (props) {
      return '<div class="popup__title">' + props.name + '</div>' +
        '<div class="popup__stat">' + DataLoader.formatMW(props.capacity_mw) + ' gas capacity</div>' +
        '<div class="popup__stat">' + (props.operator || '') + '</div>';
    });
    map.on('click', LAYER_IDS.powerPlants, function (e) {
      if (e.features && e.features.length) {
        Card.showPowerPlant(propsWithCoords(e.features[0]));
      }
    });

    // Well interactions (detail layer only — overview has no card-worthy properties)
    bindHover(LAYER_IDS.wellsDetail, function (props) {
      var name = props.op || 'Unknown operator';
      var status = props.st || props.cat || '';
      return '<div class="popup__title">' + name + '</div>' +
        '<div class="popup__stat">' + status + '</div>';
    });
    map.on('click', LAYER_IDS.wellsDetail, function (e) {
      if (e.features && e.features.length) {
        var allAtPoint = map.queryRenderedFeatures(e.point, { layers: [LAYER_IDS.wellsDetail] });
        var top = parseProps(e.features[0].properties);
        top._stackCount = allAtPoint.length;
        if (allAtPoint.length > 1) {
          var breakdown = {};
          allAtPoint.forEach(function (f) {
            var c = f.properties.cat || 'other';
            breakdown[c] = (breakdown[c] || 0) + 1;
          });
          top._stackBreakdown = breakdown;
        }
        Card.showWell(top);
      }
    });
  }

  /* Helper: bind hover popup + pointer cursor to a layer */
  function bindHover(layerId, contentFn) {
    map.on('mouseenter', layerId, function () {
      map.getCanvas().style.cursor = 'pointer';
    });
    map.on('mousemove', layerId, function (e) {
      if (e.features && e.features.length) {
        var props = parseProps(e.features[0].properties);
        popup.setLngLat(e.lngLat).setHTML(contentFn(props)).addTo(map);
      }
    });
    map.on('mouseleave', layerId, function () {
      map.getCanvas().style.cursor = '';
      popup.remove();
    });
  }

  /* Helper: MapLibre stringifies nested/numeric properties in GeoJSON sources.
     Parse them back to their original types for card.js compatibility. */
  function parseProps(props) {
    var out = {};
    for (var key in props) {
      var val = props[key];
      // Parse stringified arrays (e.g., products: "[\"Gasoline\",\"Diesel\"]")
      if (typeof val === 'string' && val.charAt(0) === '[') {
        try { out[key] = JSON.parse(val); } catch (e) { out[key] = val; }
      } else {
        out[key] = val;
      }
    }
    return out;
  }

  /* Extract props + coordinates from a Point feature click event */
  function propsWithCoords(feature) {
    var props = parseProps(feature.properties);
    var coords = feature.geometry.coordinates;
    props._lat = coords[1];
    props._lng = coords[0];
    return props;
  }

  /* --- Legend --- */

  function buildLegend() {
    var container = document.getElementById('legend-items');
    DataLoader.TIERS.forEach(function (tier) {
      var item = document.createElement('div');
      item.className = 'map-legend__item';
      var suffix = tier.unit ? ' ' + tier.unit : '';
      item.innerHTML =
        '<span class="map-legend__swatch" style="background-color: ' + tier.color + ';"></span> ' +
        tier.label + suffix;
      container.appendChild(item);
    });
    // Known producer tier
    var kp = DataLoader.KNOWN_PRODUCER_TIER;
    var kpItem = document.createElement('div');
    kpItem.className = 'map-legend__item';
    kpItem.innerHTML =
      '<span class="map-legend__swatch" style="background-color: ' + kp.color + '; opacity: ' + kp.opacity + ';"></span> ' +
      kp.label;
    container.appendChild(kpItem);
  }

  /* --- Layer toggles --- */

  function bindLayerToggles() {
    // County toggle controls both fill and line
    bindToggle('layer-counties', [LAYER_IDS.countyFill, LAYER_IDS.countyLine]);
    bindToggle('layer-oil', [LAYER_IDS.oilFields, LAYER_IDS.oilFieldsLine]);
    bindToggle('layer-gas', [LAYER_IDS.gasFields, LAYER_IDS.gasFieldsLine]);
    bindToggle('layer-storage', [LAYER_IDS.storageFields, LAYER_IDS.storageFieldsLine]);
    bindToggle('layer-refineries', [LAYER_IDS.refineries]);
    bindToggle('layer-pipelines-crude', [LAYER_IDS.pipelinesCrude]);
    bindToggle('layer-pipelines-product', [LAYER_IDS.pipelinesProduct]);
    bindToggle('layer-pipelines-gas', [LAYER_IDS.pipelinesGas]);
    bindToggle('layer-power-plants', [LAYER_IDS.powerPlants]);
    bindToggle('layer-wells', [LAYER_IDS.wellsOverview, LAYER_IDS.wellsDetail]);

    // Show/hide wells legend section with the toggle
    var wellsCheckbox = document.getElementById('layer-wells');
    if (wellsCheckbox) {
      wellsCheckbox.addEventListener('change', function () {
        var legend = document.getElementById('wells-legend');
        if (legend) legend.style.display = this.checked ? 'block' : 'none';
      });
    }
  }

  function bindToggle(checkboxId, layerIds) {
    var el = document.getElementById(checkboxId);
    if (!el) return;
    el.addEventListener('change', function () {
      var vis = this.checked ? 'visible' : 'none';
      layerIds.forEach(function (id) {
        // Layer may not exist yet (infrastructure loads async)
        if (map.getLayer(id)) {
          map.setLayoutProperty(id, 'visibility', vis);
        }
      });
    });
  }

  /* --- Navigation helpers --- */

  function zoomToCounty(name) {
    if (!countiesData) return;
    var feature = null;
    for (var i = 0; i < countiesData.features.length; i++) {
      if (countiesData.features[i].properties.name === name) {
        feature = countiesData.features[i];
        break;
      }
    }
    if (!feature) return;

    var bounds = getBoundsFromGeometry(feature.geometry);
    if (bounds) {
      map.fitBounds(bounds, { padding: 40 });
    }

    // Show popup at centroid
    var center = getCentroid(feature.geometry);
    if (center) {
      var props = feature.properties;
      var prod = DataLoader.formatBarrels(props.production_2024);
      var rank = props.top_15_rank ? ' (#' + props.top_15_rank + ')' : '';
      popup
        .setLngLat(center)
        .setHTML(
          '<div class="popup__title">' + props.name + ' County' + rank + '</div>' +
          '<div class="popup__stat">Production (2024): ' + prod + ' bbl</div>'
        )
        .addTo(map);
    }

    Card.showCounty(feature.properties);
  }

  function resetView() {
    map.flyTo({ center: IL_CENTER, zoom: IL_ZOOM });
    popup.remove();
  }

  /* --- Geometry helpers --- */

  function getBoundsFromGeometry(geometry) {
    var coords = flattenCoords(geometry);
    if (coords.length === 0) return null;
    var minLng = Infinity, minLat = Infinity, maxLng = -Infinity, maxLat = -Infinity;
    coords.forEach(function (c) {
      if (c[0] < minLng) minLng = c[0];
      if (c[1] < minLat) minLat = c[1];
      if (c[0] > maxLng) maxLng = c[0];
      if (c[1] > maxLat) maxLat = c[1];
    });
    return [[minLng, minLat], [maxLng, maxLat]];
  }

  function getCentroid(geometry) {
    var coords = flattenCoords(geometry);
    if (coords.length === 0) return null;
    var sumLng = 0, sumLat = 0;
    coords.forEach(function (c) { sumLng += c[0]; sumLat += c[1]; });
    return [sumLng / coords.length, sumLat / coords.length];
  }

  function flattenCoords(geometry) {
    var all = [];
    function collect(arr) {
      if (typeof arr[0] === 'number') { all.push(arr); return; }
      for (var i = 0; i < arr.length; i++) collect(arr[i]);
    }
    collect(geometry.coordinates);
    return all;
  }

  /* Called by DataLoader when infrastructure data arrives asynchronously */
  function addInfrastructure(data) {
    if (!mapLoaded) {
      // Map hasn't loaded yet — buffer data for the load handler
      pendingInfraData = data;
      return;
    }
    // Add infrastructure layers, then move labels back to top
    addInfrastructureLayers(data);
    if (map.getLayer('labels')) {
      map.moveLayer('labels');
    }
  }

  function resize() {
    if (map) map.resize();
  }

  return {
    init: init,
    addInfrastructure: addInfrastructure,
    zoomToCounty: zoomToCounty,
    resetView: resetView,
    resize: resize
  };
})();
