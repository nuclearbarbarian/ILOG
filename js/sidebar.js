/* ============================================================
   Sidebar — Sparkline, filters, policy items
   ============================================================ */

var Sidebar = (function () {

  function init(data) {
    drawSparkline(data);
    populateCountyFilter(data);
    renderObstacles(data);
    renderTaxRevenue(data);
    renderStrengths(data);
    // Infrastructure data may not be available yet (async phase 2)
    if (data.infrastructure) renderDownstream(data);
  }

  /* Called by DataLoader when infrastructure data arrives asynchronously */
  function addDownstream(data) {
    if (data.infrastructure) renderDownstream(data);
  }

  /* --- Sparkline: Production decline 1940–2024 --- */
  function drawSparkline(data) {
    var canvas = document.getElementById('sparkline');
    if (!canvas || !canvas.getContext) return;

    var ctx = canvas.getContext('2d');
    var dpr = window.devicePixelRatio || 1;
    var W = canvas.parentElement.clientWidth - 24;
    var H = 60;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.scale(dpr, dpr);

    // Use data from historical_production.json (loaded via DataLoader)
    var points = data.historical ? data.historical.points : [];
    if (points.length === 0) return;

    var maxVal = 105;
    var minYear = points[0].year;
    var maxYear = points[points.length - 1].year;
    var padTop = 4;
    var padBottom = 14;
    var padLeft = 2;
    var padRight = 2;
    var plotW = W - padLeft - padRight;
    var plotH = H - padTop - padBottom;

    function xFor(year) { return padLeft + ((year - minYear) / (maxYear - minYear)) * plotW; }
    function yFor(val) { return padTop + plotH - (val / maxVal) * plotH; }

    var C = DataLoader.COLORS;

    // Grid line at 50M
    ctx.strokeStyle = C.GRAY_15;
    ctx.lineWidth = 0.5;
    ctx.setLineDash([3, 3]);
    var y50 = yFor(50);
    ctx.beginPath();
    ctx.moveTo(padLeft, y50);
    ctx.lineTo(W - padRight, y50);
    ctx.stroke();
    ctx.setLineDash([]);

    // Production line
    ctx.strokeStyle = C.BLUE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    points.forEach(function (p, i) {
      var x = xFor(p.year);
      var y = yFor(p.val);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Fill area under curve
    ctx.globalAlpha = 0.1;
    ctx.fillStyle = C.BLUE;
    ctx.beginPath();
    points.forEach(function (p, i) {
      var x = xFor(p.year);
      var y = yFor(p.val);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.lineTo(xFor(maxYear), padTop + plotH);
    ctx.lineTo(xFor(minYear), padTop + plotH);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;

    // Endpoint dot
    var lastP = points[points.length - 1];
    ctx.fillStyle = C.RED;
    ctx.beginPath();
    ctx.arc(xFor(lastP.year), yFor(lastP.val), 3, 0, Math.PI * 2);
    ctx.fill();

    // Year labels
    ctx.fillStyle = C.WARM_GRAY;
    ctx.font = '9px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(String(minYear), padLeft, H - 2);
    ctx.textAlign = 'right';
    ctx.fillText(String(maxYear), W - padRight, H - 2);

    // Peak label
    ctx.textAlign = 'center';
    ctx.fillStyle = C.WARM_GRAY;
    ctx.font = 'italic 9px Georgia, serif';
    ctx.fillText('~100M bbl peak', xFor(1948), padTop + 10);
  }

  /* --- County filter dropdown --- */
  function populateCountyFilter(data) {
    var select = document.getElementById('filter-county');
    var names = DataLoader.getCountyNames();

    names.forEach(function (name) {
      var opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name + ' County';
      select.appendChild(opt);
    });

    select.addEventListener('change', function () {
      var val = this.value;
      if (val) {
        MapView.zoomToCounty(val);
      } else {
        MapView.resetView();
        Card.hide();
      }
    });
  }

  /* --- Helper: create text element safely (no innerHTML for data values) --- */
  function createEl(tag, className, text) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  }

  /* --- Helper: parse bracket tags like [GAP], [ESTIMATE], [SECONDARY], [DATED: YYYY] --- */
  function createTaggedText(tag, className, text) {
    var el = document.createElement(tag);
    if (className) el.className = className;

    var TAG_MAP = {
      'GAP': 'flag flag--dated',
      'ESTIMATE': 'flag flag--estimate',
      'SECONDARY': 'flag flag--estimate',
      'DATED': 'flag flag--dated'
    };

    // Match [TAG] or [TAG: detail] patterns
    var parts = text.split(/(\[[A-Z]+(?::[^\]]+)?\])/g);
    parts.forEach(function (part) {
      var match = part.match(/^\[([A-Z]+)(?::[^\]]+)?\]$/);
      if (match && TAG_MAP[match[1]]) {
        var span = document.createElement('span');
        span.className = TAG_MAP[match[1]];
        span.textContent = part.replace(/^\[|\]$/g, '');
        el.appendChild(document.createTextNode(' '));
        el.appendChild(span);
        el.appendChild(document.createTextNode(' '));
      } else {
        el.appendChild(document.createTextNode(part));
      }
    });
    return el;
  }

  /* --- Policy list renderer (shared by obstacles and strengths) --- */
  function renderPolicyList(containerId, items, extraField, extraPrefix) {
    var container = document.getElementById(containerId);
    if (!container) return;

    items.forEach(function (item) {
      var details = document.createElement('details');
      details.className = 'collapsible';

      var summary = document.createElement('summary');
      summary.textContent = item.title;
      details.appendChild(summary);

      var content = document.createElement('div');
      content.className = 'collapsible__content';

      content.appendChild(createEl('p', 'policy-item__summary', item.summary));

      if (extraField && item[extraField]) {
        content.appendChild(createTaggedText('p', 'policy-item__source',
          (extraPrefix || '') + item[extraField]));
      }
      content.appendChild(createEl('p', 'policy-item__source', 'Source: ' + item.source));

      details.appendChild(content);
      container.appendChild(details);
    });
  }

  function renderObstacles(data) {
    renderPolicyList('obstacles-list', data.regulatory.obstacles, 'confidence', '');
  }

  function renderStrengths(data) {
    renderPolicyList('strengths-list', data.regulatory.strengths, 'caveat', 'Note: ');
  }

  /* --- Tax & Revenue --- */
  function renderTaxRevenue(data) {
    var container = document.getElementById('tax-revenue-list');
    if (!container) return;
    var tax = data.regulatory.tax_and_revenue;
    if (!tax) return;

    // No severance tax
    var sevDetails = document.createElement('details');
    sevDetails.className = 'collapsible';
    var sevSummary = document.createElement('summary');
    sevSummary.textContent = 'No Severance Tax';
    sevDetails.appendChild(sevSummary);
    var sevContent = createEl('div', 'collapsible__content');
    sevContent.appendChild(createEl('p', 'policy-item__summary',
      tax.severance_tax.note +
      ' Most oil-producing states levy 2–8% severance taxes on extracted resources.'));
    sevContent.appendChild(createEl('p', 'policy-item__source',
      'Source: ' + tax.severance_tax.source));
    sevDetails.appendChild(sevContent);
    container.appendChild(sevDetails);

    // Production assessment
    var paDetails = document.createElement('details');
    paDetails.className = 'collapsible';
    var paSummary = document.createElement('summary');
    paSummary.textContent = 'Production Assessment (0.1%)';
    paDetails.appendChild(paSummary);
    var paContent = createEl('div', 'collapsible__content');
    paContent.appendChild(createEl('p', 'policy-item__summary',
      tax.production_assessment.description));
    paContent.appendChild(createTaggedText('p', 'policy-item__source',
      tax.production_assessment.confidence));
    paContent.appendChild(createEl('p', 'policy-item__source',
      'Source: ' + tax.production_assessment.source));
    paDetails.appendChild(paContent);
    container.appendChild(paDetails);

    // HVHF tax
    var hvDetails = document.createElement('details');
    hvDetails.className = 'collapsible';
    var hvSummary = document.createElement('summary');
    hvSummary.textContent = 'Fracking Tax (3–6% — $0 collected)';
    hvDetails.appendChild(hvSummary);
    var hvContent = createEl('div', 'collapsible__content');
    hvContent.appendChild(createEl('p', 'policy-item__summary',
      tax.hvhf_tax.description + ' ' + tax.hvhf_tax.note));
    hvContent.appendChild(createEl('p', 'policy-item__source',
      'Source: ' + tax.hvhf_tax.source));
    hvDetails.appendChild(hvContent);
    container.appendChild(hvDetails);

    // Property tax
    var ptDetails = document.createElement('details');
    ptDetails.className = 'collapsible';
    var ptSummary = document.createElement('summary');
    ptSummary.textContent = 'Local Property Tax on Reserves';
    ptDetails.appendChild(ptSummary);
    var ptContent = createEl('div', 'collapsible__content');
    ptContent.appendChild(createEl('p', 'policy-item__summary',
      tax.property_tax.description + ' ' + tax.property_tax.note));

    var ptMetrics = createEl('div', 'metrics');
    var ptM1 = createEl('div', 'metric');
    ptM1.appendChild(createEl('div', 'metric__value',
      '$' + DataLoader.formatNumber(tax.property_tax.total_2007_2023_usd / 1000000) + 'M'));
    ptM1.appendChild(createEl('div', 'metric__label', 'total (2007–2023)'));
    ptMetrics.appendChild(ptM1);
    var ptM2 = createEl('div', 'metric');
    ptM2.appendChild(createEl('div', 'metric__value', '~' + tax.property_tax.school_share_pct + '%'));
    ptM2.appendChild(createEl('div', 'metric__label', 'to K–12 schools'));
    ptMetrics.appendChild(ptM2);
    ptContent.appendChild(ptMetrics);

    ptContent.appendChild(createTaggedText('p', 'policy-item__source',
      tax.property_tax.confidence));
    ptContent.appendChild(createEl('p', 'policy-item__source',
      'Source: ' + tax.property_tax.source.split(',')[0]));
    ptDetails.appendChild(ptContent);
    container.appendChild(ptDetails);
  }

  /* --- Downstream & Generation --- */
  function renderDownstream(data) {
    var container = document.getElementById('downstream-content');
    if (!container || !data.infrastructure) return;
    var infra = data.infrastructure;

    // Add heading dynamically so it only appears when data loads
    container.appendChild(createEl('h3', 'metric-group__heading', 'Downstream capacity'));

    // Refining metrics
    var ref = infra.refining;
    if (ref) {
      var metrics = createEl('div', 'metrics');
      var m1 = createEl('div', 'metric');
      m1.appendChild(createEl('div', 'metric__value metric__value--accent',
        DataLoader.formatNumber(ref.total_capacity_bbl_day)));
      m1.appendChild(createEl('div', 'metric__label', 'bbl/day refining capacity'));
      metrics.appendChild(m1);

      var m2 = createEl('div', 'metric');
      m2.appendChild(createEl('div', 'metric__value metric__value--accent', '#' + ref.national_rank));
      m2.appendChild(createEl('div', 'metric__label', 'nationally (behind ' + ref.national_rank_behind + ')'));
      metrics.appendChild(m2);
      container.appendChild(metrics);

      container.appendChild(createEl('p', 'source-citation',
        'IL processes ' + ref.refining_to_production_ratio +
        ' what it produces. The bottleneck is upstream supply, not downstream demand. Source: EIA Refinery Capacity Report (Jan 2025).'));
    }

    // Gas generation — collapsible
    var gen = infra.gas_generation;
    if (gen) {
      var genDetails = document.createElement('details');
      genDetails.className = 'collapsible';
      var genSummary = document.createElement('summary');
      genSummary.textContent = 'Gas-Fired Electricity';
      genDetails.appendChild(genSummary);

      var genContent = createEl('div', 'collapsible__content');

      var genMetrics = createEl('div', 'metrics');
      var gm1 = createEl('div', 'metric');
      gm1.appendChild(createEl('div', 'metric__value metric__value--accent',
        DataLoader.formatMW(gen.total_gas_capacity_mw)));
      gm1.appendChild(createEl('div', 'metric__label', 'gas capacity (' + gen.plants_over_25mw + ' plants)'));
      genMetrics.appendChild(gm1);

      var gm2 = createEl('div', 'metric');
      gm2.appendChild(createEl('div', 'metric__value', '~' + gen.pct_of_state_generation + '%'));
      gm2.appendChild(createEl('div', 'metric__label', 'of state electricity'));
      genMetrics.appendChild(gm2);
      genContent.appendChild(genMetrics);

      genContent.appendChild(createEl('p', 'policy-item__summary',
        'Gas overtook coal as Illinois\'s #2 electricity source in 2023. Nuclear remains dominant at ~' +
        gen.generation_mix.nuclear_pct + '%.'));
      genContent.appendChild(createEl('p', 'policy-item__source',
        'Source: EIA Illinois State Energy Profile (2024); EIA Form 860.'));
      genDetails.appendChild(genContent);
      container.appendChild(genDetails);
    }

    // Product flows — collapsible
    var flows = infra.product_flows;
    if (flows) {
      var flowDetails = document.createElement('details');
      flowDetails.className = 'collapsible';
      var flowSummary = document.createElement('summary');
      flowSummary.textContent = 'Where It Comes & Goes';
      flowDetails.appendChild(flowSummary);

      var flowContent = createEl('div', 'collapsible__content');
      flowContent.appendChild(createEl('p', 'policy-item__summary', flows.crude_supply));
      flowContent.appendChild(createEl('p', 'policy-item__summary', flows.product_distribution));

      var estFlag = createEl('span', 'flag flag--estimate', 'EST');
      var caveat = createEl('p', 'policy-item__source',
        'PADD 2 aggregate — not Illinois-specific. ');
      caveat.appendChild(estFlag);
      flowContent.appendChild(caveat);

      flowContent.appendChild(createEl('p', 'policy-item__source',
        'Source: EIA Petroleum Data Navigator — PADD 2 movements.'));
      flowDetails.appendChild(flowContent);
      container.appendChild(flowDetails);
    }
  }

  return {
    init: init,
    addDownstream: addDownstream
  };
})();
