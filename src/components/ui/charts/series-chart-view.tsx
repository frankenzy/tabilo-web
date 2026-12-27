'use client';

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CHART_KINDS, cumulate, heatIntensity, maxValue, TOTAL_KEY, type ChartKind, type ChartRow, type SeriesDef } from './chart-logic';

const AXIS_TICK = { fontSize: 12, fill: 'var(--color-ink-2)' };
const TOOLTIP = {
  contentStyle: { borderRadius: 10, border: '1px solid var(--color-line)', fontSize: 13, background: 'var(--color-surface)', boxShadow: 'var(--shadow-pop)' },
  labelStyle: { color: 'var(--color-ink)', fontWeight: 600 },
  itemStyle: { color: 'var(--color-ink-2)' },
};
const MOTION = { isAnimationActive: 'auto' as const, animationDuration: 220, animationEasing: 'ease-out' as const };

export interface SeriesChartProps {
  kind: ChartKind;
  rows: ChartRow[];
  series: SeriesDef[];
  height?: number;
  format?: (value: number) => string;
  axisFormat?: (value: number) => string;
  ariaLabel: string;
  stacked?: boolean;
}

/** Spec 011 : un même jeu de données, cinq façons de le lire. */
export default function SeriesChartView({ kind, rows, series, height = 256, format = String, axisFormat, ariaLabel, stacked = true }: SeriesChartProps) {
  const tooltipFormatter = (value: unknown) => format(Number(value));
  const yAxis = (
    <YAxis
      allowDecimals={false}
      tickLine={false}
      axisLine={false}
      tick={{ fontSize: 12, fill: 'var(--color-ink-3)' }}
      width={axisFormat ? 64 : 44}
      tickFormatter={axisFormat}
    />
  );
  const xAxis = <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: 'var(--color-line)' }} tick={AXIS_TICK} interval="preserveStartEnd" minTickGap={12} />;
  const grid = <CartesianGrid vertical={false} stroke="var(--color-line)" strokeDasharray="2 4" />;
  const margin = { top: 8, right: 8, left: axisFormat ? 4 : -16, bottom: 0 };

  return (
    // La clé relance le fondu à chaque changement de type (R5).
    <div key={kind} className="animate-fade-in" role="img" aria-label={`${ariaLabel} (${CHART_KINDS.find((k) => k.value === kind)!.label.toLowerCase()})`}>
      {kind === 'heatmap' ? (
        <Heatmap rows={rows} series={series} format={format} height={height} />
      ) : (
        <div style={{ height }}>
          <ResponsiveContainer width="100%" height="100%">
            {kind === 'bar' ? (
              <BarChart data={rows} margin={margin} barCategoryGap="28%">
                {grid}
                {xAxis}
                {yAxis}
                <Tooltip cursor={{ fill: 'var(--color-sunken)' }} formatter={tooltipFormatter} {...TOOLTIP} />
                {series.map((s, index) => (
                  <Bar
                    key={s.key}
                    dataKey={s.key}
                    name={s.label}
                    stackId={stacked ? 'stack' : undefined}
                    fill={s.color}
                    stroke="var(--color-surface)"
                    strokeWidth={stacked ? 1.5 : 0}
                    radius={!stacked || index === series.length - 1 ? [4, 4, 0, 0] : undefined}
                    maxBarSize={36}
                    {...MOTION}
                  />
                ))}
              </BarChart>
            ) : kind === 'area' ? (
              <AreaChart data={rows} margin={margin}>
                {grid}
                {xAxis}
                {yAxis}
                <Tooltip formatter={tooltipFormatter} {...TOOLTIP} />
                {series.map((s) => (
                  <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stackId="stack" stroke={s.color} strokeWidth={2} fill={s.color} fillOpacity={0.28} {...MOTION} />
                ))}
              </AreaChart>
            ) : kind === 'cumulative' ? (
              <LineChart data={cumulate(rows, series)} margin={margin}>
                {grid}
                {xAxis}
                {yAxis}
                <Tooltip formatter={tooltipFormatter} {...TOOLTIP} />
                {series.length > 1 &&
                  series.map((s) => <Line key={s.key} type="monotone" dataKey={s.key} name={`${s.label} (cumul)`} stroke={s.color} strokeWidth={1.75} dot={false} {...MOTION} />)}
                <Line type="monotone" dataKey={TOTAL_KEY} name="Total cumulé" stroke="var(--color-ink)" strokeWidth={2.75} dot={false} {...MOTION} />
              </LineChart>
            ) : (
              <LineChart data={rows} margin={margin}>
                {grid}
                {xAxis}
                {yAxis}
                <Tooltip formatter={tooltipFormatter} {...TOOLTIP} />
                {series.map((s) => (
                  <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2.25} dot={{ r: 2.5, strokeWidth: 0, fill: s.color }} activeDot={{ r: 5 }} {...MOTION} />
                ))}
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
      {kind === 'cumulative' && (
        <p className="mt-2 flex items-center gap-2 text-xs text-ink-3">
          <span className="h-1 w-5 rounded-full bg-ink" aria-hidden />
          Total cumulé{series.length > 1 ? ' · les traits fins : cumul de chaque série' : ''}
        </p>
      )}
    </div>
  );
}

function Heatmap({ rows, series, format, height }: { rows: ChartRow[]; series: SeriesDef[]; format: (value: number) => string; height: number }) {
  const max = maxValue(rows, series);
  const step = Math.max(1, Math.ceil(rows.length / 12)); // une étiquette sur `step` pour rester lisible
  return (
    <div className="overflow-x-auto" style={{ minHeight: Math.min(height, 72 + series.length * 40) }}>
      <div className="grid min-w-[480px] gap-1" style={{ gridTemplateColumns: `7rem repeat(${rows.length}, minmax(0, 1fr))` }}>
        {series.map((s) => (
          <div key={s.key} className="contents">
            <span className="flex items-center gap-1.5 truncate pr-2 text-xs text-ink-2">
              <span className="size-2 shrink-0 rounded-sm" style={{ background: s.color }} aria-hidden />
              <span className="truncate">{s.label}</span>
            </span>
            {rows.map((row) => {
              const value = Number(row[s.key] ?? 0);
              const intensity = heatIntensity(value, max);
              return (
                <span
                  key={row.label}
                  title={`${row.label} · ${s.label} : ${format(value)}`}
                  className="aspect-square min-h-6 rounded-sm ring-1 ring-line/60 ring-inset"
                  style={{
                    background: intensity === 0 ? 'var(--color-sunken)' : `color-mix(in srgb, ${s.color} ${Math.round(18 + intensity * 82)}%, var(--color-surface))`,
                  }}
                />
              );
            })}
          </div>
        ))}
        <span aria-hidden />
        {rows.map((row, index) => (
          <span key={row.label} className="truncate pt-1 text-center text-xs text-ink-3">
            {index % step === 0 ? row.label : ''}
          </span>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-end gap-2 text-xs text-ink-3" aria-hidden>
        Moins
        <span className="h-2 w-24 rounded-full" style={{ background: 'linear-gradient(90deg, var(--color-sunken), var(--color-ink-2))' }} />
        Plus
      </div>
    </div>
  );
}
