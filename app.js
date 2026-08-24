/* =============================================================================
   app.js — Presentation layer
   -----------------------------------------------------------------------------
   Owns: DOM construction, charts, filters, upload pipeline, exports.
   Owns no calculations — every number shown here comes from Core.
   ========================================================================== */

(function (CFG, Core) {
  'use strict';

  /* ======================================================================
     DOM helpers
     ================================================================== */
  const $ = function (id) { return document.getElementById(id); };

  function h(tag, attrs, kids) {
    const e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      const v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') e.className = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k === 'text') e.textContent = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2).toLowerCase(), v);
      else e.setAttribute(k, v);
    });
    (Array.isArray(kids) ? kids : (kids === undefined || kids === null ? [] : [kids]))
      .forEach(function (c) {
        if (c === null || c === undefined || c === false) return;
        e.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
      });
    return e;
  }
  function clear(n) { while (n && n.firstChild) n.removeChild(n.firstChild); return n; }
  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  function card(title, note, body, extraHead) {
    const head = h('div', { class: 'card-head' }, [h('h3', { text: title })]);
    if (note) head.appendChild(h('span', { class: 'note', text: note }));
    if (extraHead) { head.appendChild(h('span', { class: 'spacer' })); head.appendChild(extraHead); }
    const c = h('div', { class: 'card' }, [head]);
    const b = h('div', { class: 'card-body' + (body && body._flush ? ' flush' : '') });
    (Array.isArray(body) ? body : [body]).forEach(function (x) { if (x && x.nodeType) b.appendChild(x); });
    c.appendChild(b);
    return c;
  }
  function flushCard(title, note, kids, extraHead) {
    const c = card(title, note, [], extraHead);
    const b = c.querySelector('.card-body');
    b.className = 'card-body flush';
    (Array.isArray(kids) ? kids : [kids]).forEach(function (x) { if (x && x.nodeType) b.appendChild(x); });
    return c;
  }

  function toast(msg, kind) {
    const t = h('div', { class: 'toast ' + (kind || ''), text: msg });
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, kind === 'err' ? 7000 : 3600);
  }

  /* ======================================================================
     Chart layer
     ================================================================== */
  const Charts = (function () {
    const registry = {};

    /* Horizontal reference lines driven by Targets_Limits */
    const limitPlugin = {
      id: 'limitLines',
      afterDatasetsDraw: function (chart, args, opts) {
        const lines = (opts && opts.lines) || [];
        if (!lines.length) return;
        const y = chart.scales.y, ctx = chart.ctx, area = chart.chartArea;
        if (!y || !area) return;
        ctx.save();
        lines.forEach(function (L) {
          if (!isFinite(L.value)) return;
          const py = y.getPixelForValue(L.value);
          if (py < area.top - 1 || py > area.bottom + 1) return;
          ctx.beginPath();
          ctx.setLineDash(L.dash || [5, 4]);
          ctx.strokeStyle = L.color; ctx.lineWidth = 1;
          ctx.moveTo(area.left, py); ctx.lineTo(area.right, py); ctx.stroke();
          if (L.label) {
            ctx.setLineDash([]);
            ctx.font = '600 9px ui-monospace, Consolas, monospace';
            ctx.fillStyle = L.color; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
            ctx.fillText(L.label, area.right - 3, py - 1.5);
          }
        });
        ctx.restore();
      }
    };

    /* Value written into the hollow of a gauge or donut */
    const centreTextPlugin = {
      id: 'centreText',
      afterDraw: function (chart, args, opts) {
        if (!opts || !opts.value) return;
        const ctx = chart.ctx, area = chart.chartArea;
        if (!area) return;
        /* Anchor to the arc itself — for a half gauge the chart box is square
           but the arc's centre sits on the baseline of the semicircle. */
        const meta = chart.getDatasetMeta(0);
        const arc = meta && meta.data && meta.data[0];
        const cx = arc ? arc.x : (area.left + area.right) / 2;
        const cy = arc ? arc.y : (area.top + area.bottom) / 2;
        const r = arc && arc.outerRadius ? arc.outerRadius : 40;

        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = opts.color || CFG.COLOR.ink;
        ctx.font = '600 20px ui-monospace, Consolas, monospace';
        ctx.fillText(opts.value, cx, opts.half ? cy - 7 : cy + 3);
        if (opts.sub) {
          ctx.fillStyle = CFG.COLOR.slate;
          ctx.font = '600 9.5px "Segoe UI", Roboto, sans-serif';
          ctx.fillText(opts.sub, cx, opts.half ? cy + 8 : cy + 17);
        }
        if (opts.scaleMin !== undefined && opts.half) {
          ctx.fillStyle = '#8a94a3';
          ctx.font = '9.5px ui-monospace, Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(opts.scaleMin, cx - r * 0.86, cy + 21);
          ctx.fillText(opts.scaleMax, cx + r * 0.86, cy + 21);
        }
        ctx.restore();
      }
    };

    if (typeof Chart !== 'undefined') {
      Chart.register(limitPlugin);
      Chart.register(centreTextPlugin);
      Chart.defaults.font.family = 'ui-monospace, "SF Mono", Consolas, monospace';
      Chart.defaults.font.size = 10;
      Chart.defaults.color = CFG.COLOR.slate;
      /* Set duration WITHOUT replacing the animation descriptor object.
         Chart.js copies per-group animation settings using the KEY LIST of
         defaults.animation; replacing it with {duration} drops 'type' from
         the colour group, and every colour transition (e.g. on hover) then
         crashes with "this._fn is not a function". */
      Chart.defaults.animation.duration = 260;
      Chart.defaults.maintainAspectRatio = false;
      Chart.defaults.plugins.legend.display = false;
      Chart.defaults.plugins.tooltip.backgroundColor = CFG.COLOR.ink;
      Chart.defaults.plugins.tooltip.padding = 8;
      Chart.defaults.plugins.tooltip.cornerRadius = 2;
      Chart.defaults.plugins.tooltip.titleFont = { size: 11, weight: '600' };
      Chart.defaults.plugins.tooltip.bodyFont = { size: 11 };
    }

    function destroy(key) {
      if (registry[key]) { try { registry[key].destroy(); } catch (e) { } delete registry[key]; }
    }
    function destroyIn(container) {
      Object.keys(registry).forEach(function (k) {
        const c = registry[k];
        if (c && c.canvas && container.contains(c.canvas)) destroy(k);
      });
    }
    function destroyAll() { Object.keys(registry).forEach(destroy); }

    function make(canvas, cfg) {
      const key = canvas.id || ('c' + Math.random().toString(36).slice(2));
      canvas.id = key;
      destroy(key);                       /* never stack duplicate instances */
      registry[key] = new Chart(canvas.getContext('2d'), cfg);
      return registry[key];
    }

    const gridOpts = { color: 'rgba(0,0,0,.055)', drawTicks: false };

    function baseScales(yTitle, extra) {
      const s = {
        x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkipPadding: 14 }, border: { color: CFG.COLOR.line } },
        y: {
          grid: gridOpts, border: { display: false },
          title: yTitle ? { display: true, text: yTitle, font: { size: 9.5, weight: '700' }, color: CFG.COLOR.slate } : { display: false },
          ticks: { callback: function (v) { return Core.fmtCompact(v); } }
        }
      };
      if (extra) Object.keys(extra).forEach(function (k) { s[k] = extra[k]; });
      return s;
    }

    /** Wrap a canvas in a sized container. */
    function wrap(id, cls) {
      const w = h('div', { class: 'chart-wrap' + (cls ? ' ' + cls : '') });
      w.appendChild(h('canvas', { id: id }));
      return w;
    }

    function legend(items) {
      return h('div', { class: 'chart-legend' }, items.map(function (i) {
        return h('span', { style: 'color:' + i.color }, [
          h('span', { class: 'sw' + (i.dash ? ' dash' : ''), style: 'background:' + (i.dash ? 'transparent' : i.color) }),
          h('span', { style: 'color:var(--slate)', text: i.label })
        ]);
      }));
    }

    /* --- Deterministic mounting -------------------------------------
       Charts are built AFTER the page is in the document, never on a
       microtask that might fire against a detached or replaced node.
       Each mount is isolated so one bad chart cannot blank a whole page. */
    const pending = [];
    function queue(fn) { pending.push(fn); }
    function flush() {
      while (pending.length) {
        const fn = pending.shift();
        try { fn(); }
        catch (e) {
          console.error('Chart could not be drawn', e);
          const cv = e && e.__canvasId ? document.getElementById(e.__canvasId) : null;
          if (cv && cv.parentNode) cv.parentNode.appendChild(
            h('div', { class: 'chart-fail', text: 'This chart could not be drawn from the current data.' }));
        }
      }
    }

    return {
      make: make, destroy: destroy, destroyIn: destroyIn, destroyAll: destroyAll,
      baseScales: baseScales, wrap: wrap, legend: legend, gridOpts: gridOpts,
      queue: queue, flush: flush, pending: pending
    };
  })();

  /* ======================================================================
     Application state
     ================================================================== */
  const state = {
    ds: null,
    filters: { plant: 'ALL', from: null, to: null, preset: 'all' },
    section: 'overview',
    view: null, prev: null, alerts: [], insights: [],
    tables: {},
    relFilters: { equipment: 'ALL', area: 'ALL', type: 'ALL', status: 'ALL' },
    alertFilters: { severity: 'ALL', parameter: 'ALL' }
  };

  /* ======================================================================
     Formatting shortcuts
     ================================================================== */
  const F = CFG.F;
  const fmt = Core.fmt;

  function unitOf(key) { const M = CFG.METRICS[key]; return M ? M.unit : ''; }

  function deltaEl(change, dir) {
    if (!Core.isNum(change)) return h('span', { class: 'delta flat neutral', text: '—' });
    const up = change > 0, flat = Math.abs(change) < 0.0005;
    const good = dir === CFG.DIR.BAND ? null : ((dir === CFG.DIR.HIGHER) === up);
    const cls = flat ? 'neutral' : (good === null ? 'neutral' : (good ? 'pos' : 'neg'));
    return h('span', {
      class: 'delta ' + (flat ? 'flat' : (up ? 'up' : 'down')) + ' ' + cls,
      text: (Math.abs(change) * 100).toFixed(1) + '%'
    });
  }

  const STATUS_TEXT = { green: 'Normal', amber: 'Warning', red: 'Critical', grey: 'No limit set' };

  /* ======================================================================
     KPI card
     ================================================================== */
  function kpiCard(key) {
    const k = Core.kpi(state.ds, state.view, state.prev, key);
    const M = k.def;
    const rows = [];

    if (k.perDay && Core.isNum(k.basis)) {
      rows.push(metaRow('Daily avg', k.basisText + (M.unit ? ' ' + M.unit + '/d' : '')));
    }
    rows.push(metaRow('Target', k.targetText ? k.targetText : 'not configured'));
    rows.push(metaRow('Variance', Core.isNum(k.variance)
      ? (k.variance > 0 ? '+' : '') + (k.variance * 100).toFixed(1) + '%' : '—'));
    rows.push(metaRow('Prev period', Core.isNum(k.previous) ? fmt(k.previous, M.fmt) : '—'));

    return h('div', { class: 'kpi ' + k.status }, [
      h('div', { class: 'kpi-label', text: M.label }),
      h('div', { class: 'kpi-value' }, [
        document.createTextNode(k.text),
        M.unit && M.unit !== '%' ? h('span', { class: 'kpi-unit', text: M.unit }) : null
      ]),
      h('div', { class: 'kpi-meta' }, rows),
      h('div', { class: 'kpi-foot' }, [
        h('span', { class: 'dot-s ' + k.status }),
        h('span', { class: 'kpi-status t-' + k.status, text: statusLabel(k) }),
        h('span', { style: 'margin-left:auto' }, [deltaEl(k.change, M.dir)])
      ])
    ]);

    function metaRow(label, value) {
      return h('div', { class: 'row' }, [h('span', { text: label }), h('b', { text: value })]);
    }
  }

  function statusLabel(k) {
    if (k.status === 'grey') return Core.isNum(k.value) ? 'No limit set' : 'No data';
    if (k.status === 'green') {
      if (Core.isNum(k.variance)) {
        const dir = k.def.dir;
        if (Math.abs(k.variance) < 0.02) return 'On target';
        const above = k.variance > 0;
        if (dir === CFG.DIR.HIGHER) return above ? 'Above target' : 'Within limits';
        if (dir === CFG.DIR.LOWER) return above ? 'Within limits' : 'Better than target';
        return 'Within limits';
      }
      return 'Normal';
    }
    return k.breach ? STATUS_TEXT[k.status] + ' · ' + k.breach.edge : STATUS_TEXT[k.status];
  }

  function kpiGrid(keys) {
    return h('div', { class: 'kpi-grid' }, keys.filter(function (k) {
      const M = CFG.METRICS[k];
      if (!M) return false;
      const sheet = M.agg === CFG.AGG.RATIO ? M.ratio.sheet : M.sheet;
      return state.ds.has(sheet);
    }).map(kpiCard));
  }

  /* ======================================================================
     Chart builders bound to metrics + limits
     ================================================================== */
  function limitLines(key) {
    const M = CFG.METRICS[key];
    if (!M || !M.target) return [];
    const L = state.ds.limits[M.target];
    if (!L) return [];
    const s = Core.displayScale(M.fmt);
    const out = [];
    if (Core.isNum(L.target)) out.push({ value: L.target * s, color: CFG.COLOR.blue, label: 'Target', dash: [6, 4] });
    if (Core.isNum(L.warnHigh)) out.push({ value: L.warnHigh * s, color: CFG.COLOR.amber, label: 'Warn hi', dash: [3, 3] });
    if (Core.isNum(L.warnLow)) out.push({ value: L.warnLow * s, color: CFG.COLOR.amber, label: 'Warn lo', dash: [3, 3] });
    if (Core.isNum(L.critHigh)) out.push({ value: L.critHigh * s, color: CFG.COLOR.red, label: 'Crit hi', dash: [6, 3] });
    if (Core.isNum(L.critLow)) out.push({ value: L.critLow * s, color: CFG.COLOR.red, label: 'Crit lo', dash: [6, 3] });
    return out;
  }

  /** Trend chart for one or more metrics sharing a y-axis. */
  function trendChart(id, keys, opts) {
    opts = opts || {};
    const first = CFG.METRICS[keys[0]];
    const scale = Core.displayScale(first.fmt);
    const seriesList = keys.map(function (k) { return Core.trend(state.view, k); });
    const labels = (seriesList[0] || []).map(function (p) { return p.label; });

    const datasets = keys.map(function (k, i) {
      const M = CFG.METRICS[k];
      const color = opts.colors ? opts.colors[i] : CFG.SERIES[i % CFG.SERIES.length];
      const type = (opts.type === 'bar') ? 'bar' : 'line';
      return {
        label: M.label, type: type,
        data: seriesList[i].map(function (p) { return Core.isNum(p.value) ? p.value * scale : null; }),
        borderColor: color, backgroundColor: type === 'bar' ? color + 'cc' : 'transparent',
        borderWidth: type === 'bar' ? 0 : 1.7, pointRadius: 0, pointHitRadius: 12,
        tension: .16, spanGaps: true, maxBarThickness: 26
      };
    });

    const wrapEl = Charts.wrap(id, opts.size);
    const legendItems = keys.map(function (k, i) {
      return { label: CFG.METRICS[k].label, color: opts.colors ? opts.colors[i] : CFG.SERIES[i % CFG.SERIES.length] };
    });
    if (opts.showLimits !== false && limitLines(keys[0]).length) {
      legendItems.push({ label: 'Configured target / limits', color: CFG.COLOR.slate_2 || CFG.COLOR.slate, dash: true });
    }

    const holder = h('div', {}, [wrapEl, keys.length > 1 || opts.legend ? Charts.legend(legendItems) : null]);

    Charts.queue(function () {
      const cv = document.getElementById(id);
      if (!cv) return;
      Charts.make(cv, {
        type: opts.type === 'bar' ? 'bar' : 'line',
        data: { labels: labels, datasets: datasets },
        options: {
          interaction: { mode: 'index', intersect: false },
          scales: Charts.baseScales(opts.yTitle || unitLabel(first), opts.scales),
          plugins: {
            limitLines: { lines: opts.showLimits === false ? [] : limitLines(keys[0]) },
            tooltip: {
              callbacks: {
                label: function (c) {
                  const M = CFG.METRICS[keys[c.datasetIndex]];
                  const raw = c.parsed.y === null ? null : c.parsed.y / Core.displayScale(M.fmt);
                  return M.label + ': ' + fmt(raw, M.fmt) + (M.unit && M.unit !== '%' ? ' ' + M.unit : '');
                }
              }
            }
          }
        }
      });
    });
    return holder;
  }

  /**
   * Bar series on the primary axis + line series on a secondary axis.
   * Used wherever a volume and a rate/quality measure share a period.
   */
  function comboChart(id, barKeys, lineKeys, opts) {
    opts = opts || {};
    const barCols = opts.barColors || [CFG.COLOR.blue, CFG.COLOR.teal];
    const lineCols = opts.lineColors || [CFG.COLOR.amber, CFG.COLOR.violet];
    const all = barKeys.concat(lineKeys);
    const data = {};
    all.forEach(function (k) { data[k] = Core.trend(state.view, k); });
    const labels = (data[all[0]] || []).map(function (p) { return p.label; });

    const dsets = barKeys.map(function (k, i) {
      const M = CFG.METRICS[k], sc = Core.displayScale(M.fmt);
      return {
        type: 'bar', label: M.label, yAxisID: 'y', order: 3,
        data: data[k].map(function (p) { return Core.isNum(p.value) ? p.value * sc : null; }),
        backgroundColor: barCols[i % barCols.length] + 'cc', borderWidth: 0, maxBarThickness: 28
      };
    }).concat(lineKeys.map(function (k, i) {
      const M = CFG.METRICS[k], sc = Core.displayScale(M.fmt);
      /* with no bars, the first line takes the left axis so it is never empty */
      const axis = (barKeys.length === 0 && i === 0) ? 'y' : 'y1';
      return {
        type: 'line', label: M.label, yAxisID: axis, order: 1,
        data: data[k].map(function (p) { return Core.isNum(p.value) ? p.value * sc : null; }),
        borderColor: lineCols[i % lineCols.length], backgroundColor: 'transparent',
        borderWidth: 2, pointRadius: 0, pointHitRadius: 12, tension: .18, spanGaps: true
      };
    }));

    const wrapEl = Charts.wrap(id, opts.size || 'tall');
    const items = barKeys.map(function (k, i) { return { label: CFG.METRICS[k].label, color: barCols[i % barCols.length] }; })
      .concat(lineKeys.map(function (k, i) { return { label: CFG.METRICS[k].label, color: lineCols[i % lineCols.length] }; }));

    Charts.queue(function () {
      const cv = document.getElementById(id);
      if (!cv) return;
      Charts.make(cv, {
        data: { labels: labels, datasets: dsets },
        options: {
          interaction: { mode: 'index', intersect: false },
          scales: {
            x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkipPadding: 14 }, border: { color: CFG.COLOR.line } },
            y: {
              position: 'left', grid: Charts.gridOpts, border: { display: false },
              title: { display: true, text: opts.yTitle || unitLabel(CFG.METRICS[barKeys[0] || lineKeys[0]]), font: { size: 9.5, weight: '700' }, color: CFG.COLOR.slate },
              ticks: { callback: function (v) { return Core.fmtCompact(v); } }
            },
            y1: {
              position: 'right', grid: { display: false }, border: { display: false },
              display: !(barKeys.length === 0 && lineKeys.length < 2),
              title: { display: true, text: opts.y1Title || unitLabel(CFG.METRICS[lineKeys[lineKeys.length - 1]]), font: { size: 9.5, weight: '700' }, color: CFG.COLOR.slate },
              ticks: { callback: function (v) { return Core.fmtCompact(v); } }
            }
          },
          plugins: {
            tooltip: {
              callbacks: {
                label: function (c) {
                  const M = CFG.METRICS[all[c.datasetIndex]];
                  const raw = c.parsed.y === null ? null : c.parsed.y / Core.displayScale(M.fmt);
                  return M.label + ': ' + fmt(raw, M.fmt) + (M.unit && M.unit !== '%' ? ' ' + M.unit : '');
                }
              }
            }
          }
        }
      });
    });
    return h('div', {}, [wrapEl, Charts.legend(items)]);
  }

  /** Composition donut. items: [{label, value, color}] — values in the same unit. */
  function donutChart(id, items, opts) {
    opts = opts || {};
    const usable = items.filter(function (i) { return Core.isNum(i.value) && i.value > 0; });
    if (!usable.length) return h('div', { class: 'chart-fail', text: 'No composition data in the selected period.' });
    const total = usable.reduce(function (a, b) { return a + b.value; }, 0);
    const wrapEl = Charts.wrap(id, opts.size || 'pie');

    Charts.queue(function () {
      const cv = document.getElementById(id);
      if (!cv) return;
      Charts.make(cv, {
        type: 'doughnut',
        data: {
          labels: usable.map(function (i) { return i.label; }),
          datasets: [{
            data: usable.map(function (i) { return i.value; }),
            backgroundColor: usable.map(function (i) { return i.color; }),
            borderColor: '#fff', borderWidth: 1.5, hoverOffset: 4
          }]
        },
        options: {
          cutout: opts.cutout || '58%',
          plugins: {
            centreText: opts.centre ? { value: opts.centre, sub: opts.centreSub } : {},
            tooltip: {
              callbacks: {
                label: function (c) {
                  const v = c.parsed;
                  return c.label + ': ' + fmt(v, opts.fmt || F.D2) + (opts.unit ? ' ' + opts.unit : '') +
                    '  (' + (v / total * 100).toFixed(1) + '%)';
                }
              }
            }
          }
        }
      });
    });

    return h('div', {}, [
      wrapEl,
      h('div', { class: 'chart-legend' }, usable.map(function (i) {
        return h('span', {}, [
          h('span', { class: 'sw', style: 'background:' + i.color }),
          h('span', { text: i.label + '  ' + fmt(i.value, opts.fmt || F.D2) + (opts.unit ? ' ' + opts.unit : '') })
        ]);
      }))
    ]);
  }

  /**
   * Half-doughnut gauge for a single metric, scaled between the Minimum and
   * Maximum configured in Targets_Limits, with the target marked on the arc.
   */
  function gaugeChart(id, key, opts) {
    opts = opts || {};
    const M = CFG.METRICS[key];
    const L = M.target ? state.ds.limits[M.target] : null;
    const value = Core.aggregate(state.view, key);
    const status = Core.statusOf(value, L);
    const colour = { green: CFG.COLOR.green, amber: CFG.COLOR.amber, red: CFG.COLOR.red, grey: CFG.COLOR.slate }[status];

    /* Scale: configured min/max where available, else the observed range padded */
    let lo = L && Core.isNum(L.min) ? L.min : null;
    let hi = L && Core.isNum(L.max) ? L.max : null;
    if (lo === null || hi === null) {
      const st = Core.statsCol(state.view.bySheet[M.sheet] || [], M.col);
      const span = (st.max - st.min) || Math.abs(st.mean || 1) * .2 || 1;
      if (lo === null) lo = (st.min === null ? 0 : st.min - span * .15);
      if (hi === null) hi = (st.max === null ? 1 : st.max + span * .15);
    }
    if (!(hi > lo)) hi = lo + 1;

    const frac = Core.isNum(value) ? Math.max(0, Math.min(1, (value - lo) / (hi - lo))) : 0;
    const tgtFrac = (L && Core.isNum(L.target)) ? Math.max(0, Math.min(1, (L.target - lo) / (hi - lo))) : null;

    const wrapEl = Charts.wrap(id, 'gauge');

    Charts.queue(function () {
      const cv = document.getElementById(id);
      if (!cv) return;
      /* target tick drawn as a thin third segment on a second ring */
      const segs = [frac, Math.max(0, 1 - frac)];
      Charts.make(cv, {
        type: 'doughnut',
        data: {
          labels: [M.label, 'Remaining to scale maximum'],
          datasets: [
            {
              data: segs, backgroundColor: [colour, '#e7ebf0'], borderWidth: 0, cutout: '72%', weight: 10
            },
            tgtFrac === null ? null : {
              data: [tgtFrac, 0.004, Math.max(0, 0.996 - tgtFrac)],
              backgroundColor: ['transparent', CFG.COLOR.ink, 'transparent'],
              borderWidth: 0, cutout: '64%', weight: 1.4
            }
          ].filter(Boolean)
        },
        options: {
          rotation: -90, circumference: 180,
          plugins: {
            centreText: {
              half: true,
              value: fmt(value, M.fmt),
              sub: (Core.isNum(L && L.target) ? 'target ' + fmt(L.target, M.fmt) : M.unit || ''),
              color: colour,
              scaleMin: fmt(lo, M.fmt), scaleMax: fmt(hi, M.fmt)
            },
            tooltip: { filter: function (c) { return c.datasetIndex === 0 && c.dataIndex === 0; },
              callbacks: { label: function () { return M.label + ': ' + fmt(value, M.fmt) + (M.unit && M.unit !== '%' ? ' ' + M.unit : ''); } } }
          }
        }
      });
    });

    return h('div', { class: 'gauge-card ' + status }, [
      h('div', { class: 'gauge-title' }, [
        h('span', { class: 'dot-s ' + status }),
        h('span', { text: M.label })
      ]),
      wrapEl,
      h('div', { class: 'gauge-foot', text: L ? (STATUS_TEXT[status] + (M.unit && M.unit !== '%' ? '  ·  ' + M.unit : '')) : 'No limit configured' })
    ]);
  }

  function unitLabel(M) {
    if (!M) return '';
    if (M.unit === '%') return '%';
    return M.unit || '';
  }

  /** Horizontal category bar chart (counts or hours). */
  function categoryChart(id, items, valueKey, color, opts) {
    opts = opts || {};
    const top = items.slice(0, opts.limit || 10);
    const wrapEl = Charts.wrap(id, opts.size);
    Charts.queue(function () {
      const cv = document.getElementById(id);
      if (!cv) return;
      Charts.make(cv, {
        type: 'bar',
        data: {
          labels: top.map(function (t) { return t.name; }),
          datasets: [{
            data: top.map(function (t) { return t[valueKey]; }),
            backgroundColor: color + 'cc', borderWidth: 0, maxBarThickness: 20
          }]
        },
        options: {
          indexAxis: 'y',
          scales: {
            x: { grid: Charts.gridOpts, border: { display: false }, ticks: { callback: function (v) { return Core.fmtCompact(v); } } },
            y: { grid: { display: false }, border: { color: CFG.COLOR.line }, ticks: { font: { size: 10 }, crossAlign: 'far' } }
          },
          plugins: {
            tooltip: {
              callbacks: {
                label: function (c) { return (opts.valueLabel || valueKey) + ': ' + Core.fmt(c.parsed.x, opts.fmt || F.D1); }
              }
            }
          }
        }
      });
    });
    return wrapEl;
  }

  /* ======================================================================
     Generic table renderer (sortable, paged)
     ================================================================== */
  function renderTable(id, cols, rows, opts) {
    opts = opts || {};
    if (!state.tables[id]) state.tables[id] = { sortKey: opts.sortKey || null, dir: opts.sortDir || 'desc', page: 0 };
    const st = state.tables[id];
    const pageSize = opts.pageSize || 25;
    const holder = h('div', { class: 'tbl-scroll' });

    if (!rows.length) {
      const wrapper = h('div', {}, [h('div', { class: 'tbl-empty', text: opts.empty || 'No records for the selected filters.' })]);
      return wrapper;
    }

    let sorted = rows.slice();
    if (st.sortKey) {
      const col = cols.filter(function (c) { return c.key === st.sortKey; })[0];
      const acc = (col && col.sortValue) || function (r) { return r[st.sortKey]; };
      sorted.sort(function (a, b) {
        const x = acc(a), y = acc(b);
        if (x === null || x === undefined) return 1;
        if (y === null || y === undefined) return -1;
        const r = (typeof x === 'number' && typeof y === 'number') ? x - y : String(x).localeCompare(String(y));
        return st.dir === 'asc' ? r : -r;
      });
    }
    const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
    if (st.page >= totalPages) st.page = totalPages - 1;
    const pageRows = opts.noPaging ? sorted : sorted.slice(st.page * pageSize, (st.page + 1) * pageSize);

    const thead = h('thead', {}, [h('tr', {}, cols.map(function (c) {
      const active = st.sortKey === c.key;
      const th = h('th', {
        class: (c.cls || '') + (c.sortable === false ? '' : ' sortable'),
        onclick: c.sortable === false ? null : function () {
          if (st.sortKey === c.key) st.dir = st.dir === 'asc' ? 'desc' : 'asc';
          else { st.sortKey = c.key; st.dir = 'desc'; }
          st.page = 0;
          const fresh = renderTable(id, cols, rows, opts);
          holder.parentNode.replaceChild(fresh, holder);
        }
      }, [c.label]);
      if (active) th.appendChild(h('span', { class: 'arrow', text: st.dir === 'asc' ? ' ↑' : ' ↓' }));
      return th;
    }))]);

    const tbody = h('tbody', {}, pageRows.map(function (r) {
      return h('tr', {}, cols.map(function (c) {
        const td = h('td', { class: c.cls || '' });
        const v = c.render ? c.render(r) : r[c.key];
        if (v && v.nodeType) td.appendChild(v); else td.textContent = (v === null || v === undefined) ? '—' : String(v);
        return td;
      }));
    }));

    const table = h('table', { class: 'tbl' }, [thead, tbody]);
    if (opts.footer) table.appendChild(opts.footer);
    holder.appendChild(table);

    const wrapper = h('div', {}, [holder]);
    if (!opts.noPaging && sorted.length > pageSize) {
      const info = h('span', { text: (st.page * pageSize + 1) + '–' + Math.min(sorted.length, (st.page + 1) * pageSize) + ' of ' + sorted.length });
      const prev = h('button', {
        class: 'btn ghost', text: 'Prev', disabled: st.page === 0 ? 'disabled' : null,
        onclick: function () { if (st.page > 0) { st.page--; swap(); } }
      });
      const next = h('button', {
        class: 'btn ghost', text: 'Next', disabled: st.page >= totalPages - 1 ? 'disabled' : null,
        onclick: function () { if (st.page < totalPages - 1) { st.page++; swap(); } }
      });
      wrapper.appendChild(h('div', { class: 'tbl-foot no-print' }, [info, h('span', { class: 'spacer' }), prev, next]));
      function swap() {
        const fresh = renderTable(id, cols, rows, opts);
        wrapper.parentNode.replaceChild(fresh, wrapper);
      }
    } else if (!opts.noPaging) {
      wrapper.appendChild(h('div', { class: 'tbl-foot no-print' }, [h('span', { text: sorted.length + ' record' + (sorted.length === 1 ? '' : 's') })]));
    }
    return wrapper;
  }

  /* ======================================================================
     Signature element — proportional process flow
     ================================================================== */
  /**
   * nodes: [{name, value, valueText, unit}]
   * links: [{sameUnit:boolean, loss:{label, valueText, value}|null, note:string|null}]
   *        links[i] describes nodes[i] -> nodes[i+1]
   */
  function flowSvg(nodes, links, opts) {
    opts = opts || {};
    const NW = 132, GAP = 46, H = 220, CY = 74, MAXR = 44;
    const W = nodes.length * NW + (nodes.length - 1) * GAP;
    const p = [];
    p.push('<svg class="flow" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="' + esc(opts.aria || 'Process flow') + '">');

    for (let i = 0; i < links.length; i++) {
      const x1 = i * (NW + GAP) + NW, x2 = (i + 1) * (NW + GAP);
      const a = nodes[i].value, b = nodes[i + 1].value;
      const link = links[i] || {};
      let retain = 1;
      if (link.sameUnit && Core.isNum(a) && Core.isNum(b) && a > 0) retain = Math.max(0.02, Math.min(1, b / a));
      const h1 = MAXR, h2 = MAXR * retain;
      const cls = link.gas ? 'ribbon gas' : 'ribbon';
      p.push('<path class="' + cls + '" d="M' + x1 + ',' + (CY - h1 / 2) + ' L' + x2 + ',' + (CY - h2 / 2) +
        ' L' + x2 + ',' + (CY + h2 / 2) + ' L' + x1 + ',' + (CY + h1 / 2) + ' Z"/>');

      if (link.loss && Core.isNum(link.loss.value) && link.loss.value > 0) {
        const lh = Math.max(2.5, MAXR - h2);
        const lx = x1 + (x2 - x1) * 0.42, ly = CY + h1 / 2;
        p.push('<path class="ribbon loss" d="M' + x1 + ',' + (CY + h1 / 2) + ' Q' + lx + ',' + (ly + 22) + ' ' +
          (x2 - 4) + ',' + (CY + 54) + ' L' + (x2 - 4) + ',' + (CY + 54 + lh) + ' Q' + lx + ',' + (ly + 30 + lh) + ' ' +
          x1 + ',' + (CY + h1 / 2 + lh) + ' Z"/>');
        p.push('<text class="loss-label" x="' + (x1 + 4) + '" y="' + (CY + 84) + '">' + esc(link.loss.label) + '</text>');
        p.push('<text class="loss-val" x="' + (x1 + 4) + '" y="' + (CY + 98) + '">' + esc(link.loss.valueText) + '</text>');
      }
      if (link.note) {
        p.push('<text class="node-unit" x="' + ((x1 + x2) / 2) + '" y="' + (CY - MAXR / 2 - 8) + '" text-anchor="middle">' + esc(link.note) + '</text>');
      }
    }

    nodes.forEach(function (n, i) {
      const x = i * (NW + GAP);
      p.push('<rect class="node-box" x="' + x + '" y="' + (CY - 34) + '" width="' + NW + '" height="68" rx="2"/>');
      p.push('<text class="node-name" x="' + (x + 10) + '" y="' + (CY - 17) + '">' + esc(wrapLabel(n.name)) + '</text>');
      p.push('<text class="node-val" x="' + (x + 10) + '" y="' + (CY + 6) + '">' + esc(n.valueText) + '</text>');
      p.push('<text class="node-unit" x="' + (x + 10) + '" y="' + (CY + 21) + '">' + esc(n.unit || '') + (n.sub ? ' · ' + esc(n.sub) : '') + '</text>');
    });

    p.push('</svg>');
    const box = h('div', { html: p.join('') });
    return box;

    function wrapLabel(s) { return s.length > 20 ? s.slice(0, 19) + '…' : s; }
  }

  /* ======================================================================
     Page rendering
     ================================================================== */
  const PAGES = {};

  /* ---------- 01 Executive Overview ---------- */
  PAGES.overview = function (el) {
    el.appendChild(kpiGrid(CFG.EXEC_KPIS));

    /* Signature: material & gas flow */
    const v = state.view;
    const g = function (k) { return Core.aggregate(v, k); };
    const intake = g('wasteIntake'), processed = g('wasteProcessed'), reject = g('wasteReject'),
      slurry = g('slurry'), rbg = g('rbgProd'), rbgFlare = g('rbgFlare'),
      cbg = g('cbgProd'), cbgFlare = g('cbgFlare'), netCbg = g('netCbg'), sales = g('cbgSales');

    const nodes = [
      { name: 'Waste Intake', value: intake, valueText: fmt(intake, F.D1), unit: 't' },
      { name: 'Waste Processed', value: processed, valueText: fmt(processed, F.D1), unit: 't' },
      { name: 'Slurry to Digester', value: slurry, valueText: fmt(slurry, F.INT), unit: 'm3' },
      { name: 'RBG Production', value: rbg, valueText: fmt(rbg, F.INT), unit: 'Nm3' },
      { name: 'CBG Production', value: cbg, valueText: fmt(cbg, F.INT), unit: 'Nm3' },
      { name: 'Net CBG Available', value: netCbg, valueText: fmt(netCbg, F.INT), unit: 'Nm3' },
      { name: 'CBG Sales', value: sales, valueText: fmt(sales, F.INT), unit: 'Nm3' }
    ];
    const ratio = function (a, b, d) { return (Core.isNum(a) && Core.isNum(b) && b) ? (a / b).toFixed(d) : '—'; };
    const links = [
      { sameUnit: true, loss: { label: 'Reject', valueText: fmt(reject, F.D1) + ' t', value: reject } },
      { sameUnit: false, note: ratio(slurry, processed, 2) + ' m3/t' },
      { sameUnit: false, note: ratio(rbg, slurry, 1) + ' Nm3/m3', gas: true },
      { sameUnit: true, gas: true, note: ratio(cbg, rbg, 3) + ' Nm3/Nm3', loss: { label: 'Flare + CO2 removed', valueText: fmt(rbgFlare, F.INT) + ' Nm3 flared', value: rbgFlare } },
      { sameUnit: true, gas: true, loss: { label: 'CBG flare', valueText: fmt(cbgFlare, F.INT) + ' Nm3', value: cbgFlare } },
      { sameUnit: true, gas: true, loss: { label: 'Not dispatched', valueText: fmt(Core.isNum(netCbg) && Core.isNum(sales) ? Math.max(0, netCbg - sales) : null, F.INT) + ' Nm3', value: Core.isNum(netCbg) && Core.isNum(sales) ? Math.max(0, netCbg - sales) : null } }
    ];

    el.appendChild(flushCard('Material & gas flow — selected period', 'Ribbon width shows retention at each step; losses branch below',
      [flowSvg(nodes, links, { aria: 'Waste to CBG material and gas flow' }),
      h('div', { class: 'note-inline', text: 'Conversion notes on unit changes are ratios computed from the workbook, not fixed factors.', style: 'padding-bottom:10px' })]));

    /* Insights + alert summary */
    const grid = h('div', { class: 'grid g23' });
    grid.appendChild(flushCard('Management insights', 'Deterministic — derived from the selected period only',
      state.insights.map(function (i) {
        return h('div', { class: 'insight ' + i.tone }, [h('div', { class: 'bar' }), h('div', { text: i.text })]);
      })));

    const sev = { red: 0, amber: 0 };
    state.alerts.forEach(function (a) { sev[a.severity] = (sev[a.severity] || 0) + 1; });
    const byParam = {};
    state.alerts.forEach(function (a) { byParam[a.parameter] = (byParam[a.parameter] || 0) + 1; });
    const topParams = Object.keys(byParam).map(function (k) { return { name: k, count: byParam[k] }; })
      .sort(function (a, b) { return b.count - a.count; }).slice(0, 6);

    grid.appendChild(flushCard('Requires attention', state.ds.limitCount ? null : 'Targets_Limits unavailable', [
      h('div', { class: 'stats' }, [
        statBox('Critical', String(sev.red || 0), 't-red'),
        statBox('Warning', String(sev.amber || 0), 't-amber'),
        statBox('Open failures', state.ds.has(CFG.SHEET.FAILURES) ? String(Core.reliability(state.view).open) : '—', 't-red')
      ]),
      renderTable('ovAlerts', [
        { key: 'name', label: 'Parameter' },
        { key: 'count', label: 'Exceptions', cls: 'num' }
      ], topParams, { noPaging: true, sortKey: 'count', empty: 'No configured limits were breached in this period.' })
    ]));
    el.appendChild(grid);

    /* Headline trends — volume as bars, the rate it implies as a line */
    const g2 = h('div', { class: 'grid g2' });
    g2.appendChild(card('RBG production & CBG yield',
      'Bars: raw biogas produced · Line: CBG obtained per tonne of waste processed',
      [comboChart('ovRbgYield', ['rbgProd'], ['cbgYield'],
        { yTitle: 'Nm3', y1Title: 'Nm3/t', barColors: [CFG.COLOR.blue], lineColors: [CFG.COLOR.violet] })]));

    if (state.ds.has(CFG.SHEET.GAS)) {
      g2.appendChild(card('CBG production & methane slippage',
        'Bars: CBG produced · Line: methane lost in upgrading',
        [comboChart('ovCbgSlip', ['cbgProd'], ['ch4SlipPct'],
          { yTitle: 'Nm3', y1Title: '%', barColors: [CFG.COLOR.teal], lineColors: [CFG.COLOR.red] })]));
    } else {
      g2.appendChild(card('CBG production & sales', null,
        [comboChart('ovCbgSales', ['cbgProd'], ['cbgSales'],
          { yTitle: 'Nm3', y1Title: 'Nm3', barColors: [CFG.COLOR.teal], lineColors: [CFG.COLOR.blue] })]));
    }
    el.appendChild(g2);
  };


  function statBox(label, value, cls) {
    return h('div', { class: 'stat' }, [
      h('div', { class: 'stat-label', text: label }),
      h('div', { class: 'stat-value ' + (cls || ''), text: value })
    ]);
  }

  /* ---------- 02 Waste Processing ---------- */
  PAGES.waste = function (el) {
    el.appendChild(kpiGrid(['wasteIntake', 'wasteProcessed', 'wasteReject', 'rejectPct', 'processEff', 'slurry', 'wasteToSlurry', 'cbgYield']));
    const g = h('div', { class: 'grid g2' });
    g.appendChild(card('Waste intake & processed', null, [trendChart('wsIntake', ['wasteIntake', 'wasteProcessed'], { colors: [CFG.COLOR.violet, CFG.COLOR.green], yTitle: 't', legend: true })]));
    g.appendChild(card('Waste reject', null, [trendChart('wsReject', ['wasteReject'], { type: 'bar', colors: [CFG.COLOR.red], yTitle: 't', showLimits: false })]));
    g.appendChild(card('Reject % vs configured limits', null, [trendChart('wsRejPct', ['rejectPct'], { colors: [CFG.COLOR.red], yTitle: '%', legend: true })]));
    g.appendChild(card('Processing efficiency', null, [trendChart('wsEff', ['processEff'], { colors: [CFG.COLOR.green], yTitle: '%', legend: true })]));
    g.appendChild(card('Slurry to digester', null, [trendChart('wsSlurry', ['slurry'], { colors: [CFG.COLOR.blue], yTitle: 'm3', legend: true })]));
    g.appendChild(card('CBG yield per tonne processed', null, [trendChart('wsYield', ['cbgYield'], { colors: [CFG.COLOR.teal], yTitle: 'Nm3/t', showLimits: false })]));
    el.appendChild(g);
  };

  /* ---------- 03 Digester ---------- */
  PAGES.digester = function (el) {
    const keys = ['hrt', 'digPressure', 'balloon', 'digTemp', 'digPh', 'slurryLevel'];
    el.appendChild(kpiGrid(keys));

    /* Gauges: each parameter against its configured operating band */
    el.appendChild(flushCard('Operating position against configured limits',
      'Arc spans the configured minimum to maximum · black tick marks the target',
      [h('div', { class: 'gauge-grid' }, keys.map(function (k) { return gaugeChart('gg_' + k, k); }))]));

    /* RBG quality composition — the gas this digester is delivering */
    const grid = h('div', { class: 'grid g32' });
    if (state.ds.has(CFG.SHEET.GAS)) {
      grid.appendChild(card('RBG quality', 'Average gas composition produced by the digester over the period',
        [donutChart('dgRbgPie', compositionItems([
          ['ch4Rbg', CFG.COLOR.teal], ['co2Rbg', CFG.COLOR.slate],
          ['o2Rbg', CFG.COLOR.amber], ['n2Rbg', CFG.COLOR.violet]
        ], true), {
          unit: '%', fmt: F.PCTV2, cutout: '56%',
          centre: fmt(Core.aggregate(state.view, 'ch4Rbg'), F.PCTV1), centreSub: 'CH4'
        })]));
    }

    const rows = keys.map(function (k) {
      const M = CFG.METRICS[k];
      const st = Core.statsCol(state.view.bySheet[M.sheet] || [], M.col);
      const L = state.ds.limits[M.target];
      return {
        parameter: M.label, unit: M.unit,
        latest: st.last, mean: st.mean, min: st.min, max: st.max,
        target: L ? L.target : null, fmtKey: M.fmt,
        status: Core.statusOf(st.mean, L),
        excursions: (state.view.bySheet[M.sheet] || []).filter(function (r) {
          const s = Core.statusOf(r[M.col], L); return s === 'red' || s === 'amber';
        }).length
      };
    });
    grid.appendChild(flushCard('Digester parameters — period statistics', 'Status evaluated on the period mean',
      renderTable('digTbl', [
        { key: 'parameter', label: 'Parameter' },
        { key: 'unit', label: 'Unit' },
        { key: 'latest', label: 'Latest', cls: 'num', render: function (r) { return fmt(r.latest, r.fmtKey); } },
        { key: 'mean', label: 'Average', cls: 'num', render: function (r) { return fmt(r.mean, r.fmtKey); } },
        { key: 'min', label: 'Minimum', cls: 'num', render: function (r) { return fmt(r.min, r.fmtKey); } },
        { key: 'max', label: 'Maximum', cls: 'num', render: function (r) { return fmt(r.max, r.fmtKey); } },
        { key: 'target', label: 'Target', cls: 'num', render: function (r) { return fmt(r.target, r.fmtKey); } },
        { key: 'excursions', label: 'Days outside limits', cls: 'num' },
        { key: 'status', label: 'Status', render: function (r) { return h('span', { class: 'pill ' + r.status, text: STATUS_TEXT[r.status] }); } }
      ], rows, { noPaging: true })));
    el.appendChild(grid);

    /* Trends */
    const g = h('div', { class: 'grid g2' });
    g.appendChild(card('Slurry level', 'Digester filling level over the period',
      [trendChart('dg_slurryLevel', ['slurryLevel'], { colors: [CFG.COLOR.blue], yTitle: '%', legend: true })]));
    g.appendChild(card('Hydraulic retention time', null,
      [trendChart('dg_hrt', ['hrt'], { colors: [CFG.COLOR.violet], yTitle: 'days', legend: true })]));
    g.appendChild(card('Digester pressure', null,
      [trendChart('dg_digPressure', ['digPressure'], { colors: [CFG.COLOR.teal], yTitle: 'mbar', legend: true })]));
    g.appendChild(card('Digestate temperature & pH', 'Two scales — temperature left, pH right',
      [comboChart('dg_tempPh', [], ['digTemp', 'digPh'],
        { yTitle: 'degC', y1Title: 'pH', lineColors: [CFG.COLOR.amber, CFG.COLOR.green] })]));
    el.appendChild(g);
  };

  /* ---------- 04 RBG Performance ---------- */
  PAGES.rbg = function (el) {
    el.appendChild(kpiGrid(['rbgProd', 'rbgFlare', 'rbgFlarePct', 'ch4Rbg', 'co2Rbg', 'h2sRbg', 'o2Rbg', 'n2Rbg']));

    el.appendChild(card('RBG production & flare',
      'Bars: raw biogas produced · Line: volume flared',
      [comboChart('rbgCombo', ['rbgProd'], ['rbgFlare'],
        { yTitle: 'Nm3 produced', y1Title: 'Nm3 flared', barColors: [CFG.COLOR.blue], lineColors: [CFG.COLOR.red] })]));

    const g = h('div', { class: 'grid g2' });
    g.appendChild(card('RBG flare', 'Flared volume per period against its configured limits',
      [trendChart('rbgFlareC', ['rbgFlare'], { type: 'bar', colors: [CFG.COLOR.red], yTitle: 'Nm3', legend: true })]));

    if (state.ds.has(CFG.SHEET.GAS)) {
      g.appendChild(card('RBG composition', 'Average share of each component · H2S excluded, it is measured in ppm',
        [donutChart('rbgPie', compositionItems([
          ['ch4Rbg', CFG.COLOR.teal], ['co2Rbg', CFG.COLOR.slate],
          ['o2Rbg', CFG.COLOR.amber], ['n2Rbg', CFG.COLOR.violet]
        ], true), {
          unit: '%', fmt: F.PCTV2, cutout: '52%',
          centre: fmt(Core.aggregate(state.view, 'ch4Rbg'), F.PCTV1), centreSub: 'methane'
        })]));
      g.appendChild(card('H2S in RBG', 'ppm scale — shown separately from the composition',
        [trendChart('rbgH2s', ['h2sRbg'], { colors: [CFG.COLOR.red], yTitle: 'ppm', legend: true })]));
      g.appendChild(card('Methane & CO2 in RBG', null,
        [trendChart('rbgCh4', ['ch4Rbg', 'co2Rbg'], { colors: [CFG.COLOR.teal, CFG.COLOR.slate], yTitle: '%', legend: true })]));
    }
    el.appendChild(g);
  };

  /* ---------- 05 CBG Performance ---------- */
  PAGES.cbg = function (el) {
    el.appendChild(kpiGrid(['cbgProd', 'cbgFlare', 'cbgSales', 'netCbg', 'cbgFlarePct', 'salesRatio', 'ch4Cbg', 'gcv', 'density']));

    el.appendChild(card('CBG production, sales & flare',
      'Bars: produced and dispatched · Line: flared',
      [comboChart('cbgCombo', ['cbgProd', 'cbgSales'], ['cbgFlare'],
        { yTitle: 'Nm3', y1Title: 'Nm3 flared', barColors: [CFG.COLOR.blue, CFG.COLOR.teal], lineColors: [CFG.COLOR.red] })]));

    if (state.ds.has(CFG.SHEET.GAS)) {
      /* Product-quality gauges */
      el.appendChild(flushCard('Product quality against specification',
        'Arc spans the configured minimum to maximum · black tick marks the target',
        [h('div', { class: 'gauge-grid three' }, [
          gaugeChart('gg_ch4Cbg', 'ch4Cbg'), gaugeChart('gg_gcv', 'gcv'), gaugeChart('gg_density', 'density')
        ])]));

      /* Compliance donut + the detailed table */
      const qkeys = ['ch4Cbg', 'co2Cbg', 'o2Cbg', 'h2sCbg', 'gcv', 'density'];
      const rows = qkeys.map(function (k) {
        const M = CFG.METRICS[k], L = state.ds.limits[M.target];
        const val = Core.aggregate(state.view, k);
        const b = Core.breach(val, L);
        return {
          parameter: M.label, unit: M.unit, actual: val, fmtKey: M.fmt,
          target: L ? L.target : null,
          limit: L ? (Core.isNum(L.min) ? fmt(L.min, M.fmt) : '—') + ' – ' + (Core.isNum(L.max) ? fmt(L.max, M.fmt) : '—') : '—',
          status: Core.statusOf(val, L), edge: b ? b.edge : '—'
        };
      });

      /* Day-level compliance across every specification parameter */
      const tally = { green: 0, amber: 0, red: 0, grey: 0 };
      (state.view.bySheet[CFG.SHEET.GAS] || []).forEach(function (r) {
        qkeys.forEach(function (k) {
          const M = CFG.METRICS[k];
          tally[Core.statusOf(r[M.col], state.ds.limits[M.target])]++;
        });
      });
      const totalChecks = tally.green + tally.amber + tally.red;

      const qgrid = h('div', { class: 'grid g32' });
      qgrid.appendChild(card('Quality compliance', 'Every specification parameter checked on every day in the period',
        [donutChart('cbgQPie', [
          { label: 'Within limits', value: tally.green, color: CFG.COLOR.green },
          { label: 'Warning', value: tally.amber, color: CFG.COLOR.amber },
          { label: 'Critical', value: tally.red, color: CFG.COLOR.red }
        ], {
          unit: 'checks', fmt: F.INT, cutout: '58%',
          centre: totalChecks ? (tally.green / totalChecks * 100).toFixed(1) + '%' : '—',
          centreSub: 'in spec'
        })]));
      qgrid.appendChild(flushCard('CBG quality against configured specification', 'Period average vs Targets_Limits',
        renderTable('cbgQ', [
          { key: 'parameter', label: 'Parameter' },
          { key: 'unit', label: 'Unit' },
          { key: 'actual', label: 'Actual (avg)', cls: 'num', render: function (r) { return fmt(r.actual, r.fmtKey); } },
          { key: 'target', label: 'Target', cls: 'num', render: function (r) { return fmt(r.target, r.fmtKey); } },
          { key: 'limit', label: 'Min – Max', cls: 'num' },
          { key: 'edge', label: 'Threshold crossed' },
          { key: 'status', label: 'Status', render: function (r) { return h('span', { class: 'pill ' + r.status, text: STATUS_TEXT[r.status] }); } }
        ], rows, { noPaging: true })));
      el.appendChild(qgrid);
    }

    const g = h('div', { class: 'grid g2' });
    g.appendChild(card('CBG flare', 'Flared volume per period against its configured limits',
      [trendChart('cbgFl', ['cbgFlare'], { type: 'bar', colors: [CFG.COLOR.red], yTitle: 'Nm3', legend: true })]));
    g.appendChild(card('Dispatch against availability', 'Bars: net CBG available · Line: dispatched',
      [comboChart('cbgDisp', ['netCbg'], ['cbgSales'],
        { yTitle: 'Nm3 available', y1Title: 'Nm3 sold', barColors: [CFG.COLOR.slate], lineColors: [CFG.COLOR.teal] })]));
    el.appendChild(g);
  };

  /* ---------- 06 Methane Balance ---------- */
  PAGES.methane = function (el) {
    const mb = Core.methaneBalance(state.ds, state.view);
    if (!mb.available) {
      el.appendChild(h('div', { class: 'msg info', text: mb.reason }));
      return;
    }
    el.appendChild(kpiGrid(['ch4Available', 'ch4Slippage', 'ch4SlipPct', 'ch4Cbg']));

    const nodes = [
      { name: 'CH4 in raw biogas', value: mb.rawCh4, valueText: fmt(mb.rawCh4, F.INT), unit: 'kg', sub: 'derived' },
      { name: 'CH4 to upgrading', value: mb.availableCh4, valueText: fmt(mb.availableCh4, F.INT), unit: 'kg', sub: 'workbook' },
      { name: 'CH4 in CBG produced', value: mb.cbgProdCh4, valueText: fmt(mb.cbgProdCh4, F.INT), unit: 'kg', sub: 'derived' },
      { name: 'CH4 in CBG sold', value: mb.cbgSalesCh4, valueText: fmt(mb.cbgSalesCh4, F.INT), unit: 'kg', sub: 'derived' }
    ];
    const links = [
      { sameUnit: true, gas: true, loss: { label: 'Flared as RBG', valueText: fmt(mb.flareRbgCh4, F.INT) + ' kg', value: mb.flareRbgCh4 } },
      { sameUnit: true, gas: true, loss: { label: 'Upgrading slippage', valueText: fmt(mb.slippage, F.INT) + ' kg', value: mb.slippage } },
      { sameUnit: true, gas: true, loss: { label: 'Flared / not dispatched', valueText: fmt(mb.cbgProdCh4 - mb.cbgSalesCh4, F.INT) + ' kg', value: mb.cbgProdCh4 - mb.cbgSalesCh4 } }
    ];
    el.appendChild(flushCard('Methane balance — selected period',
      'Legs marked "derived" are computed as volume × CH4 % × ' + mb.factor + ' kg/Nm3, the factor the workbook itself uses',
      [flowSvg(nodes, links, { aria: 'Methane balance from raw biogas to CBG sold' })]));

    el.appendChild(card('Methane available & slippage',
      'Both on their own scale — available left, slippage right',
      [comboChart('mbAvail', [], ['ch4Available', 'ch4Slippage'],
        { yTitle: 'kg available', y1Title: 'kg slipped', lineColors: [CFG.COLOR.teal, CFG.COLOR.red] })]));

    const legs = [
      { leg: 'Methane in raw biogas', basis: 'RBG Production × CH4 in RBG % × ' + mb.factor, kg: mb.rawCh4, src: 'Derived' },
      { leg: 'Methane flared as RBG', basis: 'RBG Flare × CH4 in RBG % × ' + mb.factor, kg: mb.flareRbgCh4, src: 'Derived' },
      { leg: 'Methane available to upgrading', basis: 'Gas_Quality → Methane Available (kg)', kg: mb.availableCh4, src: 'Workbook' },
      { leg: 'Methane in CBG produced', basis: 'CBG Production × CH4 in CBG % × ' + mb.factor, kg: mb.cbgProdCh4, src: 'Derived' },
      { leg: 'Methane slippage in upgrading', basis: 'Gas_Quality → Methane Slippage (kg)', kg: mb.slippage, src: 'Workbook' },
      { leg: 'Methane in CBG flared', basis: 'CBG Flare × CH4 in CBG % × ' + mb.factor, kg: mb.cbgFlareCh4, src: 'Derived' },
      { leg: 'Methane in CBG sold', basis: 'CBG Sales × CH4 in CBG % × ' + mb.factor, kg: mb.cbgSalesCh4, src: 'Derived' }
    ];
    const g = h('div', { class: 'grid g23' });
    g.appendChild(flushCard('Balance legs', 'Closure check: available − slippage − CH4 in CBG produced = ' + fmt(mb.unaccounted, F.D1) + ' kg',
      renderTable('mbLegs', [
        { key: 'leg', label: 'Balance leg' },
        { key: 'basis', label: 'Basis', cls: 'wrap' },
        { key: 'kg', label: 'kg CH4', cls: 'num', render: function (r) { return fmt(r.kg, F.INT); } },
        { key: 'src', label: 'Source', render: function (r) { return h('span', { class: 'pill ' + (r.src === 'Workbook' ? 'blue' : 'grey'), text: r.src }); } }
      ], legs, { noPaging: true })));
    g.appendChild(card('Methane slippage %', null,
      [trendChart('mbSlip', ['ch4SlipPct'], { colors: [CFG.COLOR.red], yTitle: '%', legend: true })]));
    el.appendChild(g);
  };

  /* ---------- 07 Utilities ---------- */
  PAGES.utilities = function (el) {
    el.appendChild(kpiGrid(['electricity', 'water', 'elecIntensity', 'waterIntensity', 'elecPerTonne']));
    const g = h('div', { class: 'grid g2' });
    g.appendChild(card('Electricity consumption', null,
      [trendChart('utElec', ['electricity'], { colors: [CFG.COLOR.amber], yTitle: 'kWh', legend: true })]));
    g.appendChild(card('Water consumption', null,
      [trendChart('utWater', ['water'], { type: 'bar', colors: [CFG.COLOR.blue], yTitle: 'm3', legend: true })]));
    g.appendChild(card('Electricity intensity', 'per Nm3 of CBG produced',
      [trendChart('utElecI', ['elecIntensity'], { type: 'bar', colors: [CFG.COLOR.amber], yTitle: 'kWh/Nm3', showLimits: false, legend: true })]));
    g.appendChild(card('Water intensity', 'per Nm3 of CBG produced',
      [trendChart('utWaterI', ['waterIntensity'], { type: 'bar', colors: [CFG.COLOR.blue], yTitle: 'm3/Nm3', showLimits: false, legend: true })]));
    g.appendChild(card('Electricity per tonne processed', null,
      [trendChart('utElecT', ['elecPerTonne'], { colors: [CFG.COLOR.violet], yTitle: 'kWh/t', showLimits: false, legend: true })]));
    el.appendChild(g);
    el.appendChild(intensityNote());
  };

  /* ---------- 08 Decanter ---------- */
  PAGES.decanter = function (el) {
    el.appendChild(kpiGrid(['decRunTime', 'decOutput', 'decProductivity']));

    el.appendChild(card('Decanter output & running time',
      'Bars: dewatered output · Line: hours run',
      [comboChart('dcCombo', ['decOutput'], ['decRunTime'],
        { yTitle: 't output', y1Title: 'h run', barColors: [CFG.COLOR.teal], lineColors: [CFG.COLOR.blue] })]));

    el.appendChild(card('Productivity — output per running hour',
      'Bars: productivity in each period · Line: rolling average of the last five periods',
      [productivityChart('dcProd')]));

    const v = Core.verifyCalculations(state.ds).filter(function (r) { return /Decanter/.test(r.metric); });
    el.appendChild(flushCard('Productivity verification', 'Workbook column vs Output ÷ Running Time',
      renderTable('dcVerify', verifyCols(), v, { noPaging: true })));
  };

  /** Productivity bars with a rolling-average line drawn over them. */
  function productivityChart(id) {
    const pts = Core.trend(state.view, 'decProductivity');
    const labels = pts.map(function (p) { return p.label; });
    const vals = pts.map(function (p) { return Core.isNum(p.value) ? p.value : null; });
    const win = 5;
    const roll = vals.map(function (_, i) {
      const slice = vals.slice(Math.max(0, i - win + 1), i + 1).filter(Core.isNum);
      return slice.length ? slice.reduce(function (a, b) { return a + b; }, 0) / slice.length : null;
    });
    const wrapEl = Charts.wrap(id, 'tall');
    Charts.queue(function () {
      const cv = document.getElementById(id);
      if (!cv) return;
      Charts.make(cv, {
        data: {
          labels: labels,
          datasets: [
            { type: 'bar', label: 'Productivity', data: vals, backgroundColor: CFG.COLOR.violet + 'bb', borderWidth: 0, maxBarThickness: 26, order: 2 },
            { type: 'line', label: 'Rolling average', data: roll, borderColor: CFG.COLOR.ink, borderWidth: 1.8, pointRadius: 0, tension: .2, spanGaps: true, order: 1 }
          ]
        },
        options: {
          interaction: { mode: 'index', intersect: false },
          scales: Charts.baseScales('t/h'),
          plugins: {
            tooltip: { callbacks: { label: function (c) { return c.dataset.label + ': ' + fmt(c.parsed.y, F.D2) + ' t/h'; } } }
          }
        }
      });
    });
    return h('div', {}, [wrapEl, Charts.legend([
      { label: 'Productivity (t/h)', color: CFG.COLOR.violet },
      { label: 'Rolling average of last 5 periods', color: CFG.COLOR.ink }
    ])]);
  }

  /** Verification of the intensity columns, shown under the Utilities charts. */
  function intensityNote() {
    const rows = Core.verifyCalculations(state.ds).filter(function (r) { return /Intensity|per t/.test(r.metric); });
    if (!rows.length) return h('div');
    return flushCard('Calculation verification', 'Workbook column vs recomputed definition',
      renderTable('utVerify', verifyCols(), rows, { noPaging: true }));
  }

  /** Column set shared by every calculation-verification table. */
  function verifyCols() {
    return [
      { key: 'metric', label: 'Metric' },
      { key: 'formula', label: 'Recomputed as', cls: 'wrap' },
      { key: 'column', label: 'Workbook column', cls: 'wrap' },
      { key: 'checked', label: 'Days compared', cls: 'num' },
      { key: 'mismatch', label: 'Differences', cls: 'num' },
      {
        key: 'verdict', label: 'Verdict', render: function (r) {
          return h('span', { class: 'pill ' + (r.verdict === 'Matches' ? 'green' : (r.verdict === 'Discrepancy' ? 'amber' : 'grey')), text: r.verdict });
        }
      }
    ];
  }

  /** Period-average composition items for a donut, from metric keys. */
  function compositionItems(pairs, addBalance) {
    const items = pairs.map(function (p) {
      const M = CFG.METRICS[p[0]];
      return { label: M.label.replace(/ in (RBG|CBG)$/, ''), value: Core.aggregate(state.view, p[0]), color: p[1] };
    });
    if (addBalance) {
      const sum = items.reduce(function (a, i) { return a + (Core.isNum(i.value) ? i.value : 0); }, 0);
      if (sum > 0 && sum < 99.6) items.push({ label: 'Other / trace', value: 100 - sum, color: CFG.COLOR.line_strong || '#c3ccd8' });
    }
    return items;
  }


  /* ---------- 09 Equipment Reliability ---------- */
  PAGES.reliability = function (el) {
    const rel = Core.reliability(state.view);

    const kpis = h('div', { class: 'kpi-grid' }, [
      simpleKpi('Total failures', String(rel.total), null, 'events logged'),
      simpleKpi('Total downtime', fmt(rel.downtime, F.D1), 'h', 'sum of logged downtime'),
      simpleKpi('MTTR', fmt(rel.mttr, F.D2), 'h/failure', 'downtime ÷ failures'),
      simpleKpi('MTBF', fmt(rel.mtbf, F.D2), 'h/failure', 'operating hours ÷ failures'),
      simpleKpi('Availability', fmt(rel.availability, F.PCT2), null, 'calendar basis, ' + state.view.days + ' days'),
      simpleKpi('Open failures', String(rel.open), null, rel.closed + ' closed'),
      simpleKpi('Repeat failures', String(rel.repeatEvents), null, rel.repeatEquipment + ' equipment with >1 event'),
      simpleKpi('Preventive vs corrective', rel.preventive + ' / ' + rel.corrective, null, 'PM events vs corrective')
    ]);
    el.appendChild(kpis);

    /* Pareto */
    const pw = Charts.wrap('relPareto', 'tall');
    el.appendChild(card('Downtime Pareto by equipment', 'Bars: downtime hours · Line: cumulative share of total downtime', [
      pw, Charts.legend([{ label: 'Downtime (h)', color: CFG.COLOR.blue }, { label: 'Cumulative %', color: CFG.COLOR.red }])
    ]));
    const par = rel.pareto.slice(0, 12);
    Charts.queue(function () {
      const cv = document.getElementById('relPareto');
      if (!cv) return;
      Charts.make(cv, {
        data: {
          labels: par.map(function (p) { return p.name; }),
          datasets: [
            { type: 'bar', label: 'Downtime (h)', data: par.map(function (p) { return p.downtime; }), backgroundColor: CFG.COLOR.blue + 'cc', borderWidth: 0, maxBarThickness: 34, yAxisID: 'y', order: 2 },
            { type: 'line', label: 'Cumulative %', data: par.map(function (p) { return p.cumulative * 100; }), borderColor: CFG.COLOR.red, borderWidth: 1.8, pointRadius: 2.5, pointBackgroundColor: CFG.COLOR.red, yAxisID: 'y1', tension: .1, order: 1 }
          ]
        },
        options: {
          interaction: { mode: 'index', intersect: false },
          scales: {
            x: { grid: { display: false }, ticks: { maxRotation: 32, minRotation: 0, font: { size: 9 } } },
            y: { position: 'left', grid: Charts.gridOpts, border: { display: false }, title: { display: true, text: 'Downtime (h)', font: { size: 9.5, weight: '700' } } },
            y1: { position: 'right', min: 0, max: 100, grid: { display: false }, border: { display: false }, ticks: { callback: function (v) { return v + '%'; } } }
          },
          plugins: {
            tooltip: {
              callbacks: {
                label: function (c) {
                  return c.datasetIndex === 0
                    ? 'Downtime: ' + fmt(c.parsed.y, F.D1) + ' h (' + par[c.dataIndex].count + ' events)'
                    : 'Cumulative: ' + c.parsed.y.toFixed(1) + '%';
                }
              }
            }
          }
        }
      });
    });

    const g = h('div', { class: 'grid g2' });
    g.appendChild(card('Failures by equipment', null, [categoryChart('relEq', rel.byEquipment.slice().sort(function (a, b) { return b.count - a.count; }), 'count', CFG.COLOR.blue, { valueLabel: 'Failures', fmt: F.INT })]));
    g.appendChild(card('Downtime by equipment', null, [categoryChart('relEqD', rel.byEquipment, 'downtime', CFG.COLOR.violet, { valueLabel: 'Downtime (h)' })]));
    g.appendChild(card('Failures by area', null, [categoryChart('relArea', rel.byArea, 'count', CFG.COLOR.teal, { valueLabel: 'Failures', fmt: F.INT })]));
    g.appendChild(card('Failures by type', null, [categoryChart('relType', rel.byType, 'count', CFG.COLOR.amber, { valueLabel: 'Failures', fmt: F.INT })]));
    g.appendChild(card('Root cause analysis', 'Top 10 by frequency', [categoryChart('relCause', rel.byCause, 'count', CFG.COLOR.slate, { valueLabel: 'Failures', fmt: F.INT })]));
    g.appendChild(card('Failure & downtime trend', null, [failureTrend('relTrend', rel)]));
    el.appendChild(g);

    /* Filterable failure log */
    const opts = function (list, cur, onch) {
      const s = h('select', { onchange: function (e) { onch(e.target.value); } });
      s.appendChild(h('option', { value: 'ALL', text: 'All' }));
      list.forEach(function (v) {
        const o = h('option', { value: v, text: v });
        if (v === cur) o.selected = true;
        s.appendChild(o);
      });
      s.value = cur;
      return s;
    };
    const uniq = function (key) {
      const set = new Set();
      rel.rows.forEach(function (r) { set.add(r[key]); });
      return Array.from(set).sort();
    };
    const bar = h('div', { class: 'fgroup no-print', style: 'gap:12px;flex-wrap:wrap' }, [
      h('label', { text: 'Equipment' }), opts(uniq('Equipment'), state.relFilters.equipment, function (v) { state.relFilters.equipment = v; rerenderSection(); }),
      h('label', { text: 'Area' }), opts(uniq('Area'), state.relFilters.area, function (v) { state.relFilters.area = v; rerenderSection(); }),
      h('label', { text: 'Type' }), opts(uniq('Failure Type'), state.relFilters.type, function (v) { state.relFilters.type = v; rerenderSection(); }),
      h('label', { text: 'Status' }), opts(uniq('Status'), state.relFilters.status, function (v) { state.relFilters.status = v; rerenderSection(); })
    ]);

    const rf = state.relFilters;
    const logRows = rel.rows.filter(function (r) {
      return (rf.equipment === 'ALL' || r['Equipment'] === rf.equipment)
        && (rf.area === 'ALL' || r['Area'] === rf.area)
        && (rf.type === 'ALL' || r['Failure Type'] === rf.type)
        && (rf.status === 'ALL' || r['Status'] === rf.status);
    });

    el.appendChild(flushCard('Failure log', logRows.length + ' of ' + rel.rows.length + ' records in the selected period',
      renderTable('relLog', [
        { key: 'date', label: 'Date', render: function (r) { return Core.fmtDate(r.date); }, sortValue: function (r) { return r.date.getTime(); } },
        { key: 'Equipment', label: 'Equipment' },
        { key: 'Area', label: 'Area' },
        { key: 'Failure Type', label: 'Type' },
        { key: 'Failure Description', label: 'Description', cls: 'wrap' },
        { key: 'time', label: 'Start – End', render: function (r) { return r['Start Time'] + ' – ' + r['End Time']; }, sortable: false },
        { key: 'Downtime (h)', label: 'Downtime (h)', cls: 'num', render: function (r) { return fmt(r['Downtime (h)'], F.D1); } },
        { key: 'Root Cause', label: 'Root cause', cls: 'wrap' },
        { key: 'Action Taken', label: 'Action taken', cls: 'wrap' },
        {
          key: 'Status', label: 'Status', render: function (r) {
            const s = String(r['Status'] || '').toLowerCase();
            return h('span', { class: 'pill ' + (s === 'closed' ? 'green' : (s === 'open' ? 'red' : 'amber')), text: r['Status'] });
          }
        }
      ], logRows, { sortKey: 'date', sortDir: 'desc', pageSize: 20 }), bar));
  };

  function simpleKpi(label, value, unit, note) {
    return h('div', { class: 'kpi grey' }, [
      h('div', { class: 'kpi-label', text: label }),
      h('div', { class: 'kpi-value' }, [document.createTextNode(value), unit ? h('span', { class: 'kpi-unit', text: unit }) : null]),
      h('div', { class: 'kpi-meta' }, [h('div', { class: 'row' }, [h('span', { text: note || '' })])])
    ]);
  }

  function failureTrend(id, rel) {
    const mode = Core.grain(state.view.days);
    const counts = Core.rollup(rel.rows.map(function (r) { return { date: r.date, value: 1 }; }), mode, 'sum');
    const hours = Core.rollup(rel.rows.map(function (r) { return { date: r.date, value: r['Downtime (h)'] || 0 }; }), mode, 'sum');
    const wrapEl = Charts.wrap(id);
    Charts.queue(function () {
      const cv = document.getElementById(id);
      if (!cv) return;
      Charts.make(cv, {
        data: {
          labels: counts.map(function (c) { return c.label; }),
          datasets: [
            { type: 'bar', label: 'Failures', data: counts.map(function (c) { return c.value; }), backgroundColor: CFG.COLOR.slate + 'aa', borderWidth: 0, maxBarThickness: 20, yAxisID: 'y' },
            { type: 'line', label: 'Downtime (h)', data: hours.map(function (c) { return c.value; }), borderColor: CFG.COLOR.red, borderWidth: 1.7, pointRadius: 0, tension: .15, yAxisID: 'y1' }
          ]
        },
        options: {
          interaction: { mode: 'index', intersect: false },
          scales: {
            x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkipPadding: 14 } },
            y: { position: 'left', grid: Charts.gridOpts, border: { display: false }, title: { display: true, text: 'Failures', font: { size: 9.5, weight: '700' } } },
            y1: { position: 'right', grid: { display: false }, border: { display: false }, title: { display: true, text: 'Downtime (h)', font: { size: 9.5, weight: '700' } } }
          }
        }
      });
    });
    return h('div', {}, [wrapEl, Charts.legend([{ label: 'Failures', color: CFG.COLOR.slate }, { label: 'Downtime (h)', color: CFG.COLOR.red }])]);
  }

  /* ---------- 10 Alerts & Exceptions ---------- */
  PAGES.alerts = function (el) {
    if (!state.ds.limitCount) {
      el.appendChild(h('div', { class: 'msg warn', text: 'Targets_Limits contains no readable parameters, so no alerts can be generated. Add limits to the workbook and re-upload.' }));
      return;
    }
    const all = state.alerts;
    const red = all.filter(function (a) { return a.severity === 'red'; }).length;
    const amber = all.filter(function (a) { return a.severity === 'amber'; }).length;

    el.appendChild(h('div', { class: 'kpi-grid' }, [
      simpleKpi('Critical exceptions', String(red), null, 'outside a configured critical limit'),
      simpleKpi('Warnings', String(amber), null, 'outside a configured warning threshold'),
      simpleKpi('Parameters monitored', String(state.ds.limitCount), null, 'from Targets_Limits'),
      simpleKpi('Days in period', String(state.view.days), null, Core.fmtDate(state.view.from) + ' – ' + Core.fmtDate(state.view.to))
    ]));

    const params = Array.from(new Set(all.map(function (a) { return a.parameter; }))).sort();
    const sel = function (list, cur, onch, allLabel) {
      const s = h('select', { onchange: function (e) { onch(e.target.value); } });
      s.appendChild(h('option', { value: 'ALL', text: allLabel }));
      list.forEach(function (v) { s.appendChild(h('option', { value: v, text: v })); });
      s.value = cur;
      return s;
    };
    const bar = h('div', { class: 'fgroup no-print', style: 'gap:12px' }, [
      h('label', { text: 'Severity' }),
      sel(['red', 'amber'], state.alertFilters.severity, function (v) { state.alertFilters.severity = v; rerenderSection(); }, 'All'),
      h('label', { text: 'Parameter' }),
      sel(params, state.alertFilters.parameter, function (v) { state.alertFilters.parameter = v; rerenderSection(); }, 'All')
    ]);

    const af = state.alertFilters;
    const rows = all.filter(function (a) {
      return (af.severity === 'ALL' || a.severity === af.severity)
        && (af.parameter === 'ALL' || a.parameter === af.parameter);
    });

    el.appendChild(flushCard('Alerts & exceptions', 'Generated only where a limit exists in Targets_Limits',
      renderTable('alTbl', [
        {
          key: 'severity', label: 'Severity', render: function (r) {
            return h('span', { class: 'pill ' + r.severity, text: r.severity === 'red' ? 'Critical' : 'Warning' });
          }
        },
        { key: 'date', label: 'Date', render: function (r) { return Core.fmtDate(r.date); }, sortValue: function (r) { return r.date.getTime(); } },
        { key: 'parameter', label: 'Parameter' },
        { key: 'valueText', label: 'Actual', cls: 'num' },
        { key: 'edge', label: 'Threshold' },
        { key: 'limitText', label: 'Limit', cls: 'num' },
        {
          key: 'variance', label: 'Variance', cls: 'num', render: function (r) {
            return Core.isNum(r.variance) ? (r.variance > 0 ? '+' : '') + (r.variance * 100).toFixed(1) + '%' : '—';
          }
        },
        { key: 'sheet', label: 'Source' },
        { key: 'status', label: 'Status' }
      ], rows, { sortKey: 'date', sortDir: 'desc', pageSize: 25, empty: 'No parameter breached its configured limits in this period.' }), bar));
  };

  /* ---------- 11 Data Quality ---------- */
  PAGES.quality = function (el) {
    const ds = state.ds, t = ds.validation.totals;
    el.appendChild(h('div', { class: 'kpi-grid' }, [
      simpleKpi('Total records', String(t.rows), null, 'across all data sheets'),
      simpleKpi('Valid records', String(t.valid), null, 'usable in analysis'),
      simpleKpi('Invalid records', String(t.invalid), null, 'excluded — unreadable date'),
      simpleKpi('Missing values', String(t.missing), null, 'blank numeric cells'),
      simpleKpi('Duplicate records', String(t.duplicates), null, 'same plant and date'),
      simpleKpi('Warnings', String(ds.validation.warnings.length), null, 'non-blocking issues'),
      simpleKpi('Errors', String(ds.validation.errors.length), null, 'blocking issues'),
      simpleKpi('Limits configured', String(ds.limitCount), null, 'parameters in Targets_Limits')
    ]));

    if (ds.validation.warnings.length) {
      el.appendChild(h('div', { class: 'msg warn' }, [
        h('b', { text: 'Data quality warnings' }),
        h('ul', {}, ds.validation.warnings.map(function (w) { return h('li', { text: w.scope + ': ' + w.msg }); }))
      ]));
    } else {
      el.appendChild(h('div', { class: 'msg info', text: 'No data quality issues were detected in this workbook.' }));
    }

    const sheetRows = Object.keys(ds.validation.sheetStats).map(function (k) {
      const s = ds.validation.sheetStats[k];
      return {
        sheet: k, total: s.total, valid: s.valid, badDates: s.badDates, badNums: s.badNums,
        missing: s.missing, duplicates: s.duplicates, negatives: s.negatives
      };
    });
    el.appendChild(flushCard('Records by sheet', null, renderTable('dqSheets', [
      { key: 'sheet', label: 'Sheet' },
      { key: 'total', label: 'Rows read', cls: 'num' },
      { key: 'valid', label: 'Valid rows', cls: 'num' },
      { key: 'badDates', label: 'Invalid dates', cls: 'num' },
      { key: 'badNums', label: 'Non-numeric cells', cls: 'num' },
      { key: 'missing', label: 'Missing values', cls: 'num' },
      { key: 'duplicates', label: 'Duplicates', cls: 'num' },
      { key: 'negatives', label: 'Unexpected negatives', cls: 'num' }
    ], sheetRows, { noPaging: true })));

    el.appendChild(flushCard('Calculation verification', 'Every stored ratio column re-derived from its inputs and compared. The workbook value is never overwritten — differences are reported here.',
      renderTable('dqVerify', verifyCols(), Core.verifyCalculations(ds), { noPaging: true })));

    const limitRows = Object.keys(ds.limits).map(function (k) { return ds.limits[k]; });
    el.appendChild(flushCard('Targets & limits in force', 'Read from the workbook — edit Targets_Limits and re-upload to change every threshold in this dashboard',
      renderTable('dqLimits', [
        { key: 'param', label: 'Parameter' },
        { key: 'unit', label: 'Unit' },
        { key: 'target', label: 'Target', cls: 'num', render: function (r) { return numOr(r.target); } },
        { key: 'critLow', label: 'Crit low', cls: 'num', render: function (r) { return numOr(r.critLow); } },
        { key: 'warnLow', label: 'Warn low', cls: 'num', render: function (r) { return numOr(r.warnLow); } },
        { key: 'warnHigh', label: 'Warn high', cls: 'num', render: function (r) { return numOr(r.warnHigh); } },
        { key: 'critHigh', label: 'Crit high', cls: 'num', render: function (r) { return numOr(r.critHigh); } },
        { key: 'sheet', label: 'Source sheet' },
        { key: 'col', label: 'Source column', cls: 'wrap' }
      ], limitRows, { noPaging: true, empty: 'Targets_Limits is empty or missing.' })));

    if (ds.dictionary.length) {
      el.appendChild(flushCard('Data dictionary', 'From the workbook — used to drive validation',
        renderTable('dqDict', [
          { key: 'sheet', label: 'Sheet' },
          { key: 'col', label: 'Column' },
          { key: 'desc', label: 'Description', cls: 'wrap' },
          { key: 'unit', label: 'Unit' },
          { key: 'type', label: 'Type' },
          { key: 'required', label: 'Required' },
          { key: 'calc', label: 'Calculation / source', cls: 'wrap' }
        ], ds.dictionary, { pageSize: 20, sortKey: null })));
    }

    /* Upload panel lives here too, so a new workbook can replace this one */
    el.appendChild(card('Replace the dataset', null, [buildDropzone('dropzoneQuality')]));
  };

  function numOr(v) { return Core.isNum(v) ? Core.fmt(v, Math.abs(v) >= 100 ? F.INT : F.D3) : '—'; }

  /* ======================================================================
     Navigation & page shell
     ================================================================== */
  function availableSections() {
    return CFG.SECTIONS.filter(function (s) {
      return s.needs.every(function (sheet) { return state.ds.has(sheet); });
    });
  }

  function buildNav() {
    const nav = clear($('nav'));
    const avail = availableSections().map(function (s) { return s.id; });
    const sevBySection = sectionSeverity();

    CFG.SECTIONS.forEach(function (s) {
      const ok = avail.indexOf(s.id) >= 0;
      const btn = h('button', {
        class: 'nav-item' + (state.section === s.id ? ' active' : ''),
        disabled: ok ? null : 'disabled',
        title: ok ? s.label : s.label + ' — requires ' + s.needs.join(', '),
        onclick: ok ? function () { go(s.id); } : null
      }, [h('span', { class: 'n', text: s.no }), h('span', { text: s.label })]);
      const sev = sevBySection[s.id];
      if (ok && sev) btn.appendChild(h('span', { class: 'dot ' + sev }));
      nav.appendChild(btn);
    });
  }

  function sectionSeverity() {
    const map = {};
    const sheetToSection = {};
    sheetToSection[CFG.SHEET.DIGESTER] = 'digester';
    sheetToSection[CFG.SHEET.GAS] = 'cbg';
    sheetToSection[CFG.SHEET.UTILITIES] = 'utilities';
    sheetToSection[CFG.SHEET.DECANTER] = 'decanter';
    sheetToSection[CFG.SHEET.PRODUCTION] = 'waste';
    state.alerts.forEach(function (a) {
      const sec = a.sheet === CFG.SHEET.FAILURES ? 'reliability' : sheetToSection[a.sheet];
      if (!sec) return;
      if (a.severity === 'red') map[sec] = 'red';
      else if (!map[sec]) map[sec] = 'amber';
      if (a.severity === 'red') map.alerts = 'red'; else if (!map.alerts) map.alerts = 'amber';
    });
    return map;
  }

  function go(id) {
    state.section = id;
    buildNav();
    rerenderSection();
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }

  function rerenderSection() {
    const pages = $('pages');
    Charts.destroyIn(pages);
    clear(pages);

    const def = CFG.SECTIONS.filter(function (s) { return s.id === state.section; })[0];
    const page = h('section', { class: 'page active', id: 'page-' + state.section });

    page.appendChild(h('div', { class: 'page-head' }, [
      h('span', { class: 'eyebrow', text: def.no }),
      h('h2', { text: def.label }),
      h('span', { class: 'rule' }),
      h('span', { class: 'meta', text: Core.fmtDate(state.view.from) + ' – ' + Core.fmtDate(state.view.to) + '  ·  ' + state.view.days + ' days  ·  ' + (state.filters.plant === 'ALL' ? 'All plants' : state.filters.plant) })
    ]));

    if (state.view.empty) {
      page.appendChild(h('div', { class: 'msg info', text: 'No records fall inside the selected date range and plant. Widen the range or reset the filters.' }));
    } else {
      try {
        PAGES[state.section](page);
      } catch (err) {
        console.error(err);
        page.appendChild(h('div', { class: 'msg error', text: 'This section could not be built from the current data. ' + (err.userMessage || 'Check the source sheet for unexpected values.') }));
      }
    }
    pages.appendChild(page);
    Charts.flush();          /* build every chart now that the page is live */
  }

  /* ======================================================================
     Filters
     ================================================================== */
  const PRESETS = [
    { id: 'today', label: 'Today' }, { id: 'yesterday', label: 'Yesterday' },
    { id: 'l7', label: 'Last 7 days' }, { id: 'mtd', label: 'MTD' },
    { id: 'lastMonth', label: 'Last month' }, { id: 'ytd', label: 'YTD' },
    { id: 'all', label: 'Full range' }
  ];

  function applyPreset(id) {
    const ds = state.ds, max = ds.dateMax, min = ds.dateMin;
    let from = min, to = max;
    switch (id) {
      case 'today': from = max; to = max; break;
      case 'yesterday': from = Core.addDays(max, -1); to = Core.addDays(max, -1); break;
      case 'l7': to = max; from = Core.addDays(max, -6); break;
      case 'mtd': to = max; from = new Date(max.getFullYear(), max.getMonth(), 1); break;
      case 'lastMonth': {
        const lm = new Date(max.getFullYear(), max.getMonth() - 1, 1);
        from = lm; to = new Date(max.getFullYear(), max.getMonth(), 0); break;
      }
      case 'ytd': to = max; from = new Date(max.getFullYear(), 0, 1); break;
      default: from = min; to = max;
    }
    if (from < min) from = min;
    if (to > max) to = max;
    state.filters.from = from; state.filters.to = to; state.filters.preset = id;
    syncFilterInputs();
    recompute();
  }

  function buildFilters() {
    const ds = state.ds;
    $('filterbar').style.display = '';

    const plant = clear($('fPlant'));
    plant.appendChild(h('option', { value: 'ALL', text: 'All plants' }));
    ds.plants.forEach(function (p) { plant.appendChild(h('option', { value: p, text: p })); });
    plant.value = state.filters.plant;
    plant.onchange = function () { state.filters.plant = plant.value; recompute(); };

    const presets = clear($('presets'));
    PRESETS.forEach(function (p) {
      presets.appendChild(h('button', {
        class: 'preset' + (state.filters.preset === p.id ? ' active' : ''),
        'data-preset': p.id, text: p.label,
        title: p.id === 'all' ? 'Every day present in the workbook'
          : 'Anchored to the latest date with data (' + Core.fmtDate(state.ds.dateMax) + '), not the calendar date',
        onclick: function () { applyPreset(p.id); }
      }));
    });

    /* Year / Quarter / Month derived from the workbook's own date extent */
    const years = [];
    for (let y = ds.dateMin.getFullYear(); y <= ds.dateMax.getFullYear(); y++) years.push(y);
    fillSelect($('fYear'), ['ALL'].concat(years), 'All');
    fillSelect($('fQuarter'), ['ALL', 'Q1', 'Q2', 'Q3', 'Q4'], 'All');
    fillSelect($('fMonth'), ['ALL'].concat(CFG.MONTHS.map(function (m, i) { return i + 1; })), 'All', function (v) {
      return v === 'ALL' ? 'All' : CFG.MONTHS[v - 1];
    });
    [$('fYear'), $('fQuarter'), $('fMonth')].forEach(function (s) { s.onchange = applyPeriodSelectors; });

    $('fFrom').min = iso(ds.dateMin); $('fFrom').max = iso(ds.dateMax);
    $('fTo').min = iso(ds.dateMin); $('fTo').max = iso(ds.dateMax);
    $('fFrom').onchange = onManualDate; $('fTo').onchange = onManualDate;
    $('btnReset').onclick = function () {
      state.filters.plant = 'ALL';
      $('fPlant').value = 'ALL';
      $('fYear').value = 'ALL'; $('fQuarter').value = 'ALL'; $('fMonth').value = 'ALL';
      state.relFilters = { equipment: 'ALL', area: 'ALL', type: 'ALL', status: 'ALL' };
      state.alertFilters = { severity: 'ALL', parameter: 'ALL' };
      state.tables = {};
      applyPreset('all');
    };
  }

  function fillSelect(sel, values, allLabel, labeller) {
    clear(sel);
    values.forEach(function (v) {
      sel.appendChild(h('option', { value: String(v), text: v === 'ALL' ? allLabel : (labeller ? labeller(v) : String(v)) }));
    });
  }

  function applyPeriodSelectors() {
    const ds = state.ds;
    const y = $('fYear').value, q = $('fQuarter').value, m = $('fMonth').value;
    if (y === 'ALL' && q === 'ALL' && m === 'ALL') { applyPreset('all'); return; }
    const year = y === 'ALL' ? ds.dateMax.getFullYear() : parseInt(y, 10);
    let from, to;
    if (m !== 'ALL') {
      const mi = parseInt(m, 10) - 1;
      from = new Date(year, mi, 1); to = new Date(year, mi + 1, 0);
    } else if (q !== 'ALL') {
      const qi = parseInt(q.slice(1), 10) - 1;
      from = new Date(year, qi * 3, 1); to = new Date(year, qi * 3 + 3, 0);
    } else {
      from = new Date(year, 0, 1); to = new Date(year, 11, 31);
    }
    if (from < ds.dateMin) from = ds.dateMin;
    if (to > ds.dateMax) to = ds.dateMax;
    if (to < from) { toast('That period contains no data.', 'err'); return; }
    state.filters.from = from; state.filters.to = to; state.filters.preset = null;
    syncFilterInputs(); recompute();
  }

  function onManualDate() {
    const f = Core.toDate($('fFrom').value), t = Core.toDate($('fTo').value);
    if (!f || !t) return;
    if (t < f) { toast('The end date is before the start date.', 'err'); syncFilterInputs(); return; }
    state.filters.from = f; state.filters.to = t; state.filters.preset = null;
    $('fYear').value = 'ALL'; $('fQuarter').value = 'ALL'; $('fMonth').value = 'ALL';
    syncFilterInputs(); recompute();
  }

  function iso(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function syncFilterInputs() {
    $('fFrom').value = iso(state.filters.from);
    $('fTo').value = iso(state.filters.to);
    Array.prototype.forEach.call(document.querySelectorAll('.preset'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-preset') === state.filters.preset);
    });
  }

  /* ======================================================================
     Recompute pipeline
     ================================================================== */
  function recompute() {
    const f = state.filters;
    state.view = Core.filter(state.ds, { from: f.from, to: f.to, plant: f.plant });
    state.prev = Core.previousWindow(state.ds, { from: f.from, to: f.to, plant: f.plant });
    state.alerts = Core.buildAlerts(state.ds, state.view);
    state.insights = state.prev ? Core.buildInsights(state.ds, state.view, state.prev)
      : Core.buildInsights(state.ds, state.view, { days: 0, bySheet: {} });
    state.tables = {};

    $('filterMeta').textContent = state.view.dataDays + ' days with data · ' +
      state.alerts.filter(function (a) { return a.severity === 'red'; }).length + ' critical · ' +
      state.alerts.filter(function (a) { return a.severity === 'amber'; }).length + ' warning';

    buildNav();
    rerenderSection();
  }

  /* ======================================================================
     Load pipeline
     ================================================================== */
  function loadWorkbook(data, meta) {
    /* 1. drop the previous dataset entirely */
    Charts.destroyAll();
    state.ds = null; state.view = null; state.prev = null;
    state.tables = {};
    state.relFilters = { equipment: 'ALL', area: 'ALL', type: 'ALL', status: 'ALL' };
    state.alertFilters = { severity: 'ALL', parameter: 'ALL' };

    let ds;
    try {
      ds = Core.readWorkbook(XLSX, data, meta);
    } catch (err) {
      showLoadError(err);
      return false;
    }
    state.ds = ds;

    /* 2. header + status */
    $('emptyState').style.display = 'none';
    $('sideFile').textContent = ds.fileName;
    $('sideRecords').textContent = ds.validation.totals.valid.toLocaleString('en-GB');
    $('lastUpdated').textContent = Core.fmtDate(ds.loadedAt) + ' ' +
      String(ds.loadedAt.getHours()).padStart(2, '0') + ':' + String(ds.loadedAt.getMinutes()).padStart(2, '0');

    const chip = $('dataStatus');
    chip.className = 'status-chip ' + (ds.demo ? 'demo' : 'loaded');
    $('dataStatusText').textContent = ds.demo ? 'Demo' : 'Loaded';
    $('demoBanner').style.display = ds.demo ? '' : 'none';
    if (ds.demo && ds.summaryTitle) $('demoNote').textContent = ds.summaryTitle;

    ['btnRefresh', 'btnExportCsv', 'btnExportXlsx', 'btnPrint'].forEach(function (id) { $(id).disabled = false; });

    /* 3. filters default to the workbook's own extent */
    state.filters.plant = 'ALL';
    state.filters.from = ds.dateMin; state.filters.to = ds.dateMax; state.filters.preset = 'all';
    buildFilters();
    syncFilterInputs();

    /* 4. keep the current section if it is still available */
    const avail = availableSections().map(function (s) { return s.id; });
    if (avail.indexOf(state.section) < 0) state.section = avail[0] || 'quality';

    recompute();

    if (ds.validation.warnings.length) {
      toast(ds.validation.warnings.length + ' data quality warning(s) — see Data Quality.', '');
    }
    return true;
  }

  function showLoadError(err) {
    const msg = err && err.userMessage ? err.userMessage : 'The workbook could not be read. Check that it is a valid Excel file and try again.';
    const box = h('div', { class: 'msg error' }, [h('b', { text: 'Workbook could not be loaded' }), h('div', { text: msg })]);
    if (err && err.details && err.details.length > 1) {
      box.appendChild(h('ul', {}, err.details.slice(0, 8).map(function (d) { return h('li', { text: d.msg }); })));
    }
    const target = state.ds ? $('pages') : $('emptyMsg');
    if (!state.ds) { $('emptyState').style.display = ''; clear(target); }
    target.insertBefore(box, target.firstChild);
    toast(msg, 'err');
    console.error(err);
  }

  function readFile(file) {
    if (!file) return;
    if (!/\.(xlsx|xls)$/i.test(file.name)) {
      toast('Only .xlsx and .xls workbooks are supported.', 'err');
      return;
    }
    const r = new FileReader();
    r.onerror = function () { toast('The file could not be read from disk.', 'err'); };
    r.onload = function (e) {
      const ok = loadWorkbook(new Uint8Array(e.target.result), { fileName: file.name, fileSize: file.size });
      if (ok) toast('Loaded ' + file.name, 'ok');
    };
    r.readAsArrayBuffer(file);
  }

  /* ======================================================================
     Upload UI
     ================================================================== */
  function buildDropzone(id) {
    const dz = h('div', { class: 'dropzone', id: id }, [
      h('h4', { text: 'Drop a workbook here to replace the current dataset' }),
      h('p', { text: 'Supported formats: .xlsx, .xls · the current dataset is cleared before the new one loads' }),
      h('div', { class: 'actions' }, [
        h('button', { class: 'btn primary', text: 'Upload Excel', onclick: function () { $('fileInput').click(); } }),
        h('button', { class: 'btn', text: 'Refresh dashboard', onclick: recompute }),
        h('button', { class: 'btn', text: 'Download template', onclick: downloadTemplate })
      ])
    ]);
    wireDrop(dz);
    if (state.ds) {
      const ds = state.ds;
      dz.appendChild(h('div', { class: 'filemeta' }, [
        metaCell('File', ds.fileName),
        metaCell('Size', (ds.fileSize / 1024).toFixed(0) + ' KB'),
        metaCell('Loaded at', Core.fmtDate(ds.loadedAt) + ' ' + String(ds.loadedAt.getHours()).padStart(2, '0') + ':' + String(ds.loadedAt.getMinutes()).padStart(2, '0')),
        metaCell('Sheets detected', String(ds.sheetNames.length)),
        metaCell('Records', String(ds.validation.totals.valid)),
        metaCell('Date range', Core.fmtDate(ds.dateMin) + ' – ' + Core.fmtDate(ds.dateMax)),
        metaCell('Validation', ds.validation.warnings.length ? ds.validation.warnings.length + ' warning(s)' : 'Passed'),
        metaCell('Data status', ds.demo ? 'Demo data' : 'Plant data')
      ]));
    }
    return dz;
  }
  function metaCell(k, v) { return h('div', { class: 'cell' }, [h('div', { class: 'k', text: k }), h('div', { class: 'v', text: v })]); }

  function wireDrop(zone) {
    ['dragenter', 'dragover'].forEach(function (ev) {
      zone.addEventListener(ev, function (e) { e.preventDefault(); zone.classList.add('over'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      zone.addEventListener(ev, function (e) { e.preventDefault(); zone.classList.remove('over'); });
    });
    zone.addEventListener('drop', function (e) {
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) readFile(f);
    });
  }

  /* ======================================================================
     Exports
     ================================================================== */
  function filteredSheetRows(sheet) {
    const src = (state.view.bySheet[sheet] || []);
    const headers = (state.ds.headers[sheet] || []);
    return src.map(function (r) {
      const o = { Date: Core.fmtDate(r.date), Plant: r.plant };
      headers.forEach(function (col) {
        if (col === 'Date' || col === 'Plant') return;
        if (r[col] !== undefined) o[col] = r[col];
      });
      return o;
    });
  }

  function exportCsv() {
    const sheet = sheetForSection(state.section);
    const rows = filteredSheetRows(sheet);
    if (!rows.length) { toast('There is nothing to export for the current filters.', 'err'); return; }
    const cols = Object.keys(rows[0]);
    const lines = [cols.join(',')].concat(rows.map(function (r) {
      return cols.map(function (c) {
        const v = r[c];
        const s = (v === null || v === undefined) ? '' : String(v);
        return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',');
    }));
    download(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' }),
      sheet + '_' + iso(state.view.from) + '_to_' + iso(state.view.to) + '.csv');
    toast('Exported ' + rows.length + ' rows from ' + sheet, 'ok');
  }

  function sheetForSection(id) {
    const m = {
      overview: CFG.SHEET.PRODUCTION, waste: CFG.SHEET.PRODUCTION, rbg: CFG.SHEET.PRODUCTION,
      cbg: CFG.SHEET.PRODUCTION, digester: CFG.SHEET.DIGESTER, methane: CFG.SHEET.GAS,
      utilities: CFG.SHEET.UTILITIES, decanter: CFG.SHEET.DECANTER,
      reliability: CFG.SHEET.FAILURES, alerts: CFG.SHEET.PRODUCTION, quality: CFG.SHEET.PRODUCTION
    };
    return m[id] || CFG.SHEET.PRODUCTION;
  }

  function exportXlsx() {
    const wb = XLSX.utils.book_new();

    /* KPI summary computed live from the current filters */
    const summary = [['CBG / RNG Plant Operations Analytics — filtered extract'], [],
    ['Source file', state.ds.fileName],
    ['Data status', state.ds.demo ? 'DEMO DATA — not actual plant performance' : 'Plant data'],
    ['Plant', state.filters.plant === 'ALL' ? 'All plants' : state.filters.plant],
    ['Period', Core.fmtDate(state.view.from) + ' to ' + Core.fmtDate(state.view.to)],
    ['Days in period', state.view.days], [],
    ['Metric', 'Unit', 'Period value', 'Daily basis', 'Target', 'Status']];

    Object.keys(CFG.METRICS).forEach(function (k) {
      const M = CFG.METRICS[k];
      const sheet = M.agg === CFG.AGG.RATIO ? M.ratio.sheet : M.sheet;
      if (!state.ds.has(sheet)) return;
      const kp = Core.kpi(state.ds, state.view, state.prev, k);
      if (!Core.isNum(kp.value)) return;
      summary.push([M.label, M.unit, kp.value, kp.perDay ? kp.basis : '', Core.isNum(kp.target) ? kp.target : '',
      kp.status === 'grey' ? 'No limit configured' : STATUS_TEXT[kp.status]]);
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summary), 'KPI_Summary');

    [CFG.SHEET.PRODUCTION, CFG.SHEET.GAS, CFG.SHEET.DIGESTER, CFG.SHEET.UTILITIES,
    CFG.SHEET.DECANTER, CFG.SHEET.FAILURES].forEach(function (sheet) {
      if (!state.ds.has(sheet)) return;
      const rows = filteredSheetRows(sheet);
      if (!rows.length) return;
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), sheet.slice(0, 31));
    });

    if (state.alerts.length) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(state.alerts.map(function (a) {
        return {
          Severity: a.severity === 'red' ? 'Critical' : 'Warning', Date: Core.fmtDate(a.date),
          Parameter: a.parameter, Actual: a.value, Threshold: a.edge, Limit: a.limit,
          'Source Sheet': a.sheet, 'Source Column': a.column, Status: a.status
        };
      })), 'Alerts');
    }
    XLSX.writeFile(wb, 'Plant_Analytics_' + iso(state.view.from) + '_to_' + iso(state.view.to) + '.xlsx');
    toast('Excel extract created', 'ok');
  }

  /** Blank workbook matching the schema this dashboard reads. */
  function downloadTemplate() {
    const wb = XLSX.utils.book_new();
    const order = [CFG.SHEET.PRODUCTION, CFG.SHEET.GAS, CFG.SHEET.DIGESTER,
    CFG.SHEET.UTILITIES, CFG.SHEET.DECANTER, CFG.SHEET.FAILURES];

    order.forEach(function (sheet) {
      let cols;
      if (state.ds && state.ds.headers[sheet]) cols = state.ds.headers[sheet];
      else {
        const spec = CFG.COLUMNS[sheet] || {};
        cols = ['Date', 'Plant'].concat(spec.numeric || []).concat(spec.text || []);
      }
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([cols]), sheet.slice(0, 31));
    });

    const limitHeaders = ['Parameter', 'Unit', 'Target', 'Minimum', 'Maximum', 'Warning Low',
      'Warning High', 'Critical Low', 'Critical High', 'Source Sheet', 'Source Column', 'Notes (Configurable)'];
    const limitRows = [limitHeaders];
    if (state.ds) {
      Object.keys(state.ds.limits).forEach(function (k) {
        const L = state.ds.limits[k];
        limitRows.push([L.param, L.unit, L.target, L.min, L.max, L.warnLow, L.warnHigh, L.critLow, L.critHigh, L.sheet, L.col, L.notes]);
      });
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(limitRows), CFG.SHEET.LIMITS);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
      ['Replace this row with your plant identifier to remove the demo banner'],
      ['Plant', ''], ['Period Start', ''], ['Period End', '']
    ]), CFG.SHEET.SUMMARY);

    XLSX.writeFile(wb, 'CBG_Plant_Data_Template.xlsx');
    toast('Template downloaded', 'ok');
  }

  function download(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  /* ======================================================================
     Boot
     ================================================================== */
  function boot() {
    $('fileInput').addEventListener('change', function (e) {
      readFile(e.target.files[0]);
      e.target.value = '';
    });
    $('btnUpload').onclick = function () { $('fileInput').click(); };
    $('btnBrowseEmpty').onclick = function () { $('fileInput').click(); };
    $('btnTemplate').onclick = downloadTemplate;
    $('btnRefresh').onclick = function () { recompute(); toast('Dashboard refreshed', 'ok'); };
    $('btnExportCsv').onclick = exportCsv;
    $('btnExportXlsx').onclick = exportXlsx;
    $('btnPrint').onclick = function () { window.print(); };
    wireDrop($('dropzoneEmpty'));
    document.body.addEventListener('dragover', function (e) { e.preventDefault(); });
    document.body.addEventListener('drop', function (e) { e.preventDefault(); });

    /* Auto-load the bundled workbook when present, so the dashboard opens
       populated. Any uploaded file replaces it completely. */
    if (typeof DEMO_WORKBOOK !== 'undefined' && DEMO_WORKBOOK && DEMO_WORKBOOK.base64) {
      try {
        const bin = atob(DEMO_WORKBOOK.base64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        loadWorkbook(bytes, { fileName: DEMO_WORKBOOK.fileName, fileSize: bytes.length });
      } catch (e) { console.error('Bundled workbook failed to load', e); }
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

})(CFG, Core);
