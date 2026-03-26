/* ============================================================
   Card — Detail card for county and field click interactions
   ============================================================ */

var Card = (function () {
  var cardEl, nameEl, typeEl, bodyEl, closeBtn;
  var isOpen = false;

  function init() {
    cardEl = document.getElementById('detail-card');
    nameEl = document.getElementById('card-name');
    typeEl = document.getElementById('card-type');
    bodyEl = document.getElementById('card-body');
    closeBtn = document.getElementById('card-close');

    closeBtn.addEventListener('click', hide);

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isOpen) hide();
    });
  }

  function show() {
    cardEl.classList.add('detail-card--visible');
    isOpen = true;
  }

  function hide() {
    cardEl.classList.remove('detail-card--visible');
    isOpen = false;
  }

  /* --- Helper: create element with optional class and text --- */
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  /* --- Helper: styled context note (italic caption paragraph) --- */
  function contextNote(text, opts) {
    var p = el('p', null, text);
    p.style.fontSize = 'var(--text-caption)';
    p.style.color = (opts && opts.color) || 'var(--color-gray-70)';
    if (!opts || opts.italic !== false) p.style.fontStyle = 'italic';
    p.style.marginBottom = (opts && opts.margin) || 'var(--space-md)';
    return p;
  }

  /* --- Helper: create a table row (th or td) --- */
  function tableRow(label, value, opts) {
    opts = opts || {};
    var tr = document.createElement('tr');
    var cellTag = opts.header ? 'th' : 'td';

    var labelCell = document.createElement(cellTag);
    labelCell.textContent = label;
    tr.appendChild(labelCell);

    var valueCell = document.createElement(cellTag);
    if (opts.header) {
      valueCell.style.textAlign = 'right';
    } else {
      valueCell.className = 'numeric';
    }

    if (opts.color) valueCell.style.color = opts.color;

    if (opts.html === false || opts.html === undefined) {
      valueCell.textContent = value;
    }

    tr.appendChild(valueCell);
    return { tr: tr, valueCell: valueCell };
  }

  /* --- Show county detail --- */
  function showCounty(props) {
    nameEl.textContent = props.name + ' County';
    typeEl.textContent = props.top_15 ? 'Top 15 Producer · Rank #' + props.top_15_rank : 'County';

    // Clear previous content
    bodyEl.textContent = '';

    // Production table
    var table = document.createElement('table');
    table.className = 'data-table';
    var caption = document.createElement('caption');
    caption.textContent = 'Production Data';
    table.appendChild(caption);

    table.appendChild(tableRow('Metric', 'Value', { header: true }).tr);

    // 2024 production row
    var prodRow = tableRow('2024 Production', '', {});
    if (props.production_2024) {
      prodRow.valueCell.textContent = DataLoader.formatNumber(props.production_2024) + ' bbl';
    } else {
      var notReported = el('span', null, 'Not reported individually');
      notReported.style.color = 'var(--color-warm-gray)';
      prodRow.valueCell.appendChild(notReported);
    }
    table.appendChild(prodRow.tr);

    // 2025 production row
    if (props.production_2025) {
      table.appendChild(tableRow('2025 Production', DataLoader.formatNumber(props.production_2025) + ' bbl').tr);
    }

    // 2024 change row
    if (props.change_2024_bbl) {
      var sign = props.change_2024_bbl > 0 ? '+' : '';
      table.appendChild(tableRow('2024 Change', sign + DataLoader.formatNumber(props.change_2024_bbl) + ' bbl').tr);
    }

    // 2025 change row (Sangamon and others with early 2025 data)
    if (props.change_2025_bbl) {
      var sign25 = props.change_2025_bbl > 0 ? '+' : '';
      table.appendChild(tableRow('2025 Change', sign25 + DataLoader.formatNumber(props.change_2025_bbl) + ' bbl').tr);
    }

    // State share row
    if (props.state_share_pct) {
      table.appendChild(tableRow('State Share', props.state_share_pct + '%').tr);
    }

    bodyEl.appendChild(table);

    // Note
    if (props.note) {
      bodyEl.appendChild(contextNote(props.note, { italic: false }));
    }

    bodyEl.appendChild(el('p', 'source-citation',
      'Source: Illinois Petroleum Resources Board (2024). Production based on purchaser reports, not operator-reported data.'));

    // Regulatory context
    renderRegulatoryContext(bodyEl);

    show();
  }

  /* --- Show field detail --- */
  function showField(props) {
    nameEl.textContent = props.field_name;
    typeEl.textContent = props.field_type + ' FIELD · Code ' + props.field_code;

    // Clear previous content
    bodyEl.textContent = '';

    // Field info table
    var table = document.createElement('table');
    table.className = 'data-table';
    var caption = document.createElement('caption');
    caption.textContent = 'Field Information';
    table.appendChild(caption);

    table.appendChild(tableRow('Attribute', 'Value', { header: true }).tr);
    table.appendChild(tableRow('Field Type', props.field_type).tr);
    table.appendChild(tableRow('Field Code', props.field_code).tr);

    bodyEl.appendChild(table);

    // Stats link
    if (props.stats_url) {
      var linkP = document.createElement('p');
      linkP.style.marginBottom = 'var(--space-md)';
      var link = document.createElement('a');
      link.href = props.stats_url;
      link.target = '_blank';
      link.rel = 'noopener';
      link.style.color = 'var(--color-blue)';
      link.style.fontSize = 'var(--text-caption)';
      link.textContent = 'View detailed field statistics (ISGS)';
      linkP.appendChild(link);
      bodyEl.appendChild(linkP);
    }

    bodyEl.appendChild(el('p', 'source-citation',
      'Source: Illinois State Geological Survey, Oil, Gas, and Gas Storage Fields in Illinois (2024). Field boundaries based on available well data; suitable for 1:24,000 scale.'));

    renderRegulatoryContext(bodyEl);

    show();
  }

  /* --- Shared regulatory context block --- */
  function renderRegulatoryContext(container) {
    var reg = DataLoader.state.regulatory;
    if (!reg) return;

    var wrapper = document.createElement('div');
    wrapper.style.marginTop = 'var(--space-lg)';
    wrapper.style.paddingTop = 'var(--space-md)';
    wrapper.style.borderTop = 'var(--border-medium)';

    // Statewide clarifier
    wrapper.appendChild(contextNote(
      'Statewide — Illinois regulates oil & gas at the state level (IDNR). County governments have no permitting authority.',
      { color: 'var(--color-warm-gray)', margin: 'var(--space-sm)' }));

    var table = document.createElement('table');
    table.className = 'data-table';
    var caption = document.createElement('caption');
    caption.textContent = 'Regulatory Context';
    table.appendChild(caption);

    table.appendChild(tableRow('Factor', 'Status', { header: true }).tr);

    // Permitting rows
    table.appendChild(tableRow('Drill/Convert Permit Fee',
      '$' + reg.permitting.permit_fee_drill_or_convert.post_2025).tr);
    table.appendChild(tableRow('Surety Bond (per well)',
      '$' + DataLoader.formatNumber(reg.permitting.surety_bond.post_2025_sb2463)).tr);
    table.appendChild(tableRow('Est. Plugging Cost',
      '~$' + DataLoader.formatNumber(100000), { color: 'var(--color-red)' }).tr);
    table.appendChild(tableRow('Bond/Cost Gap',
      '90%', { color: 'var(--color-red)' }).tr);

    // Well stats
    table.appendChild(tableRow('Orphan Wells (statewide)',
      DataLoader.formatNumber(reg.well_statistics.orphan_wells)).tr);
    table.appendChild(tableRow('HVHF Permits Issued',
      '0', { color: 'var(--color-red)' }).tr);

    wrapper.appendChild(table);

    wrapper.appendChild(el('p', 'source-citation',
      'Sources: IDNR (permits, bonds); NPR Illinois/Northwestern (plugging costs, orphan wells); IDNR (HVHF). Bond increased to $10K/well via SB 2463 (2025).'));

    container.appendChild(wrapper);
  }

  /* --- Show refinery detail --- */
  function showRefinery(props) {
    nameEl.textContent = props.name;
    typeEl.textContent = 'REFINERY · ' + props.operator;

    bodyEl.textContent = '';

    var table = document.createElement('table');
    table.className = 'data-table';
    var caption = document.createElement('caption');
    caption.textContent = 'Refinery Data';
    table.appendChild(caption);

    table.appendChild(tableRow('Attribute', 'Value', { header: true }).tr);
    table.appendChild(tableRow('Operator', props.operator).tr);
    table.appendChild(tableRow('Capacity', DataLoader.formatNumber(props.capacity_bbl_day) + ' bbl/day').tr);
    table.appendChild(tableRow('Location', (props.city || '') + ', ' + (props.county || '') + ' Co.').tr);

    if (props.products && props.products.length) {
      var prodRow = tableRow('Products', '', {});
      prodRow.valueCell.textContent = props.products.join(', ');
      table.appendChild(prodRow.tr);
    }

    bodyEl.appendChild(table);

    if (props.note) {
      bodyEl.appendChild(contextNote(props.note, { italic: false, margin: 'var(--space-sm)' }));
    }

    // Context line — compute from infrastructure data, not hardcoded
    var infra = DataLoader.state.infrastructure;
    var refData = infra && infra.refining;
    var capStr = refData ? DataLoader.formatNumber(refData.total_capacity_bbl_day) : '~1,057,500';
    var ratioStr = refData ? refData.refining_to_production_ratio : '~54:1';
    var numRef = refData ? refData.num_refineries : 4;
    bodyEl.appendChild(contextNote(
      'Illinois\'s ' + numRef + ' refineries process ' + capStr + ' bbl/day — ' +
      ratioStr + ' what the state produces. The bottleneck is upstream supply, not downstream demand.'));

    bodyEl.appendChild(el('p', 'source-citation',
      'Source: EIA Refinery Capacity Report (Jan 2025). Coordinates from EPA Facility Registry, cross-checked against satellite imagery.'));

    renderRegulatoryContext(bodyEl);
    show();
  }

  /* --- Show pipeline detail --- */
  function showPipeline(props) {
    var name = props.pipeline_name || props.operator || 'Pipeline';
    nameEl.textContent = name;
    typeEl.textContent = (props.commodity || 'PIPELINE').toUpperCase();

    bodyEl.textContent = '';

    var table = document.createElement('table');
    table.className = 'data-table';
    var caption = document.createElement('caption');
    caption.textContent = 'Pipeline Data';
    table.appendChild(caption);

    table.appendChild(tableRow('Attribute', 'Value', { header: true }).tr);
    if (props.operator) table.appendChild(tableRow('Operator', props.operator).tr);
    table.appendChild(tableRow('Commodity', props.commodity || '—').tr);
    if (props.pipeline_type) table.appendChild(tableRow('Type', props.pipeline_type).tr);

    bodyEl.appendChild(table);

    // Context — FERC jurisdiction
    bodyEl.appendChild(contextNote(
      'Interstate pipelines are regulated by FERC, not the state of Illinois. Pipeline capacity and throughput data is not publicly available at the segment level.'));

    bodyEl.appendChild(el('p', 'source-citation',
      'Source: ' + (props.source || 'EIA US Energy Atlas') + '. Trunk/major lines only.'));

    // No state regulatory footer — pipelines are federal jurisdiction
    show();
  }

  /* --- Show power plant detail --- */
  function showPowerPlant(props) {
    nameEl.textContent = props.name;

    // Handle multi-fuel plants (e.g., Marion: primary fuel is coal, but has gas capacity)
    var isGasPrimary = !props.fuel_primary || props.fuel_primary.toLowerCase() === 'natural gas';
    if (isGasPrimary) {
      typeEl.textContent = 'GAS POWER PLANT · ' + DataLoader.formatMW(props.capacity_mw);
    } else {
      typeEl.textContent = 'POWER PLANT · ' + DataLoader.formatMW(props.capacity_mw) + ' gas';
    }

    bodyEl.textContent = '';

    var table = document.createElement('table');
    table.className = 'data-table';
    var caption = document.createElement('caption');
    caption.textContent = 'Plant Data';
    table.appendChild(caption);

    table.appendChild(tableRow('Attribute', 'Value', { header: true }).tr);
    if (props.operator) table.appendChild(tableRow('Operator', props.operator).tr);
    table.appendChild(tableRow('Gas Capacity', DataLoader.formatMW(props.capacity_mw)).tr);
    if (props.total_mw && props.total_mw !== props.capacity_mw) {
      table.appendChild(tableRow('Total Capacity', DataLoader.formatMW(props.total_mw)).tr);
    }
    table.appendChild(tableRow('Primary Fuel', props.fuel_primary || 'Natural Gas').tr);
    if (props.county) table.appendChild(tableRow('County', props.county).tr);
    if (props.city) table.appendChild(tableRow('City', props.city).tr);

    bodyEl.appendChild(table);

    // Note for multi-fuel plants where primary fuel is not gas
    if (!isGasPrimary) {
      bodyEl.appendChild(contextNote(
        'This plant\'s primary fuel is ' + props.fuel_primary + '. It appears on this layer because it has ' +
        DataLoader.formatMW(props.capacity_mw) + ' of natural gas generation capacity.',
        { color: 'var(--color-warm-gray)', margin: 'var(--space-sm)' }));
    }

    // Context
    var infra = DataLoader.state.infrastructure;
    if (infra && infra.gas_generation) {
      var genPct = infra.gas_generation.pct_of_state_generation;
      bodyEl.appendChild(contextNote(
        'Natural gas provides ~' + genPct + '% of Illinois electricity, overtaking coal as the #2 source in 2023.'));
    }

    bodyEl.appendChild(el('p', 'source-citation',
      'Source: EIA Form 860, via US Energy Atlas ArcGIS. Plants >= 25 MW gas capacity.'));

    // Power plants are regulated by FERC/PJM/MISO, not IDNR oil & gas permitting.
    // No state regulatory context shown (same rationale as pipelines).
    show();
  }

  /* --- Well category labels and colors (match map.js WELL_COLORS) --- */
  var WELL_CAT_LABELS = {
    producing: 'Producing',
    ta: 'Temp. Abandoned',
    injection: 'Injection / Service',
    plugged: 'Plugged',
    other: 'Other'
  };
  var WELL_CAT_COLORS = {
    producing: '#2d7d46',
    ta: '#c49a2a',
    injection: '#4a7fb5',
    plugged: '#999999',
    other: '#cccccc'
  };

  /* --- Show well detail --- */
  function showWell(props) {
    // props use shortened tile names: api, op, st, yr, dep, loc, cat
    var category = props.cat || 'other';
    var label = WELL_CAT_LABELS[category] || category;

    nameEl.textContent = props.api || 'Well';
    typeEl.textContent = label.toUpperCase() + ' WELL';

    bodyEl.textContent = '';

    var table = document.createElement('table');
    table.className = 'data-table';
    var caption = document.createElement('caption');
    caption.textContent = 'Well Data';
    table.appendChild(caption);

    table.appendChild(tableRow('Attribute', 'Value', { header: true }).tr);

    // Status — colored by category
    if (props.st) {
      table.appendChild(tableRow('Status', props.st,
        { color: WELL_CAT_COLORS[category] }).tr);
    }

    if (props.op) table.appendChild(tableRow('Operator', props.op).tr);
    if (props.yr) table.appendChild(tableRow('Completed', String(props.yr)).tr);
    if (props.dep) table.appendChild(tableRow('Total Depth', DataLoader.formatNumber(props.dep) + ' ft').tr);
    if (props.loc) table.appendChild(tableRow('Location', props.loc).tr);

    bodyEl.appendChild(table);

    // Context note for temporarily abandoned wells
    if (category === 'ta') {
      bodyEl.appendChild(contextNote(
        'Temporarily abandoned wells are not plugged and may lack a responsible operator. ' +
        'Illinois has ~4,050 orphan wells with an estimated cleanup liability exceeding $1 billion.',
        { color: 'var(--color-red)', margin: 'var(--space-sm)' }));
    }

    bodyEl.appendChild(el('p', 'source-citation',
      'Source: Illinois State Geological Survey, ILOIL Wells Database. Well status as reported to IDNR.'));

    renderRegulatoryContext(bodyEl);
    show();
  }

  return {
    init: init,
    showCounty: showCounty,
    showField: showField,
    showRefinery: showRefinery,
    showPipeline: showPipeline,
    showPowerPlant: showPowerPlant,
    showWell: showWell,
    hide: hide
  };
})();

/* --- Bootstrap everything on load --- */
document.addEventListener('DOMContentLoaded', function () {
  var loadingEl = document.getElementById('loading');
  var timeoutId = setTimeout(function () {
    if (loadingEl.style.display !== 'none') {
      loadingEl.textContent = '';
      var msg = el('span', null, 'Loading is taking longer than expected. ');
      loadingEl.appendChild(msg);
      var retryBtn = document.createElement('button');
      retryBtn.textContent = 'Retry';
      retryBtn.style.cssText = 'cursor:pointer; padding:4px 12px; font-family:inherit; border:1px solid var(--color-gray-30); background:var(--color-paper);';
      retryBtn.addEventListener('click', function () {
        loadingEl.textContent = 'Retrying…';
        bootstrap();
      });
      loadingEl.appendChild(retryBtn);
    }
  }, 10000);

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function bootstrap() {
    DataLoader.loadAll().then(function (data) {
      clearTimeout(timeoutId);
      MapView.init(data);
      Sidebar.init(data);
      Card.init();
    }).catch(function (err) {
      clearTimeout(timeoutId);
      console.error('Failed to load data:', err);
      loadingEl.textContent = '';
      loadingEl.appendChild(el('span', null, 'Error loading data. '));
      var retryBtn = document.createElement('button');
      retryBtn.textContent = 'Retry';
      retryBtn.style.cssText = 'cursor:pointer; padding:4px 12px; font-family:inherit; border:1px solid var(--color-gray-30); background:var(--color-paper);';
      retryBtn.addEventListener('click', function () {
        loadingEl.textContent = 'Retrying…';
        bootstrap();
      });
      loadingEl.appendChild(retryBtn);
    });
  }

  bootstrap();
});
