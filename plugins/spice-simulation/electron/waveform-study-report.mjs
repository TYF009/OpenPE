/** Static report. Only validated numbers enter plot geometry; text is escaped. */
export function studyHtml(report) {
  const escape = (s) =>
    String(s)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  const fmt = (x) => Number(x.toPrecision(6));
  const ok = report.runs.filter((r) => r.status === 'complete');
  const means = ok.map((r) => r.evidence.mean);
  const min = Math.min(...means),
    max = Math.max(...means);
  function plot(series) {
    const points = series.flat();
    if (!points.length) return '<p>No completed samples.</p>';
    const xs = points.map((p) => p[0]),
      ys = points.map((p) => p[1]);
    const x0 = Math.min(...xs),
      x1 = Math.max(...xs),
      y0 = Math.min(...ys),
      y1 = Math.max(...ys);
    return (
      '<svg viewBox="0 0 640 156" role="img" aria-label="Comparison curves"><path d="M3 2V150H638" fill="none" stroke="currentColor"/>' +
      series
        .map(
          (line, i) =>
            '<polyline stroke="hsl(' +
            i * 57 +
            ' 65% 42%)" fill="none" points="' +
            line
              .map(([x, y]) =>
                [
                  4 + (630 * (x - x0)) / (x1 - x0 || 1),
                  148 - (144 * (y - y0)) / (y1 - y0 || 1),
                ].join(','),
              )
              .join(' ') +
            '"/>',
        )
        .join('') +
      '</svg><p>x ' +
      fmt(x0) +
      ' to ' +
      fmt(x1) +
      ' · y ' +
      fmt(y0) +
      ' to ' +
      fmt(y1) +
      '</p>'
    );
  }
  const hist = Array(8).fill(0);
  for (const y of means) hist[Math.min(7, Math.floor((8 * (y - min)) / (max - min || 1)))]++;
  const group = new Map();
  for (const r of ok) {
    const k = r.point[1] ?? 0;
    if (!group.has(k)) group.set(k, []);
    group.get(k).push([r.point[0], r.evidence.mean]);
  }
  const sensitivity = report.spec.axes.map((a, j) => {
    const x = ok.map((r) => r.point[j]),
      n = x.length,
      xm = x.reduce((s, v) => s + v, 0) / n,
      ym = means.reduce((s, v) => s + v, 0) / n;
    const cov = x.reduce((s, v, i) => s + (v - xm) * (means[i] - ym), 0);
    const norm = Math.sqrt(
      x.reduce((s, v) => s + (v - xm) ** 2, 0) * means.reduce((s, v) => s + (v - ym) ** 2, 0),
    );
    return escape(a.ref) + ' Pearson r ' + (norm ? fmt(cov / norm) : 'unavailable');
  });
  const cell = (x) => '<td>' + escape(x) + '</td>';
  const rows = report.runs
    .map((r, i) => {
      const e = r.evidence;
      const frontier =
        e &&
        !ok.some(
          (q) =>
            q.evidence.mean >= e.mean &&
            q.evidence.peakToPeak <= e.peakToPeak &&
            (q.evidence.mean > e.mean || q.evidence.peakToPeak < e.peakToPeak),
        );
      return (
        '<tr>' +
        [
          i + 1,
          ...r.point.map(fmt),
          e ? fmt(e.mean) : '—',
          e ? fmt(e.peakToPeak) : '—',
          e ? (r.passes ? 'pass' : 'fail') : r.status,
          frontier ? 'yes' : '—',
        ]
          .map(cell)
          .join('') +
        '</tr>'
      );
    })
    .join('');
  const grid =
    report.spec.mode === 'grid' && report.spec.axes.length === 2
      ? '<h2>Mean-output heatmap</h2><table>' +
        [...group]
          .map(
            ([y, line]) =>
              '<tr><th>' +
              fmt(y) +
              '</th>' +
              line
                .map(
                  ([x, v]) =>
                    '<td style="background:hsl(205 55% ' +
                    (94 - (42 * (v - min)) / (max - min || 1)) +
                    '%)">' +
                    fmt(x) +
                    ' → ' +
                    fmt(v) +
                    '</td>',
                )
                .join('') +
              '</tr>',
          )
          .join('') +
        '</table>'
      : '';
  return (
    '<!doctype html><meta charset="utf-8"><title>OpenPE parameter study</title><style>body{font:15px system-ui;max-width:960px;margin:2em auto;padding:1em}td,th{text-align:right;padding:.4em;border-bottom:1px solid #aaa}svg{width:100%;max-height:240px}h2{margin-top:2em}</style><h1>Parameter study</h1><p>' +
    escape(report.spec.vector) +
    ' · final 20% of each transient · SI units · minimum mean ' +
    escape(report.spec.minimumMean) +
    '</p><p>' +
    ok.length +
    ' completed / ' +
    report.cases.length +
    ' planned · ' +
    report.unstarted +
    ' unstarted</p><table><tr>' +
    ['Run', ...report.spec.axes.map((a) => a.ref), 'Mean', 'Peak–peak', 'Constraint', 'Pareto¹']
      .map((s) => '<th>' + escape(s) + '</th>')
      .join('') +
    '</tr>' +
    rows +
    '</table><p>¹ Maximize mean and minimize peak–peak among completed runs.</p>' +
    grid +
    (!ok.length
      ? '<p>No completed measurements.</p>'
      : report.spec.mode === 'grid'
        ? '<h2>Mean versus ' +
          escape(report.spec.axes[0].ref) +
          '</h2>' +
          plot([...group.values()].map((g) => g.sort((a, b) => a[0] - b[0])))
        : '<h2>Output distribution</h2><table>' +
          hist
            .map(
              (n, i) =>
                '<tr>' +
                cell(fmt(min + (i * (max - min)) / 8)) +
                cell(fmt(min + ((i + 1) * (max - min)) / 8)) +
                cell(n) +
                '</tr>',
            )
            .join('') +
          '</table><p>Bin lower and upper bounds, then sample count. Last bin includes maximum.</p>') +
    '<p>' +
    ok.length +
    ' / ' +
    report.cases.length +
    ' completed · ' +
    report.runs.filter((r) => r.status === 'failed').length +
    ' failed · ' +
    report.runs.filter((r) => r.status === 'cancelled').length +
    ' cancelled · ' +
    report.unstarted +
    ' unstarted.</p><p>Completed-case mean percentiles: ' +
    report.percentiles
      .map(
        ({ p, value }) =>
          Math.round(100 * p) + '% = ' + (value === null ? 'unavailable' : fmt(value)),
      )
      .join(' · ') +
    '</p>' +
    '<h2>Display waveform overlays</h2>' +
    plot(ok.map((r) => r.overlay)) +
    '<p>Time in seconds; ordinate in ' +
    escape(ok[0]?.evidence.unit ?? '') +
    '. Traces follow run order. Numerical comparison uses the original rows.</p><h2>Sample sensitivity</h2><p>' +
    sensitivity.join(' · ') +
    '</p>'
  );
}
