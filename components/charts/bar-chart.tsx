"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export interface BarSeries {
  key: string;
  label: string;
  color: string;
  stackId?: string;
}

/** Histogramme simple (kg) — Recharts, rendu client */
export function KgBarChart({
  data,
  xKey,
  series,
  height = 240,
}: {
  data: Record<string, string | number>[];
  xKey: string;
  series: BarSeries[];
  height?: number;
}) {
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#EEEAE4" vertical={false} />
          <XAxis dataKey={xKey} tick={{ fontSize: 12, fill: "#6F675E" }} />
          <YAxis tick={{ fontSize: 12, fill: "#6F675E" }} unit=" kg" width={64} />
          <Tooltip formatter={(v) => `${Number(v).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} kg`} />
          {series.length > 1 && <Legend wrapperStyle={{ fontSize: 13 }} />}
          {series.map((s) => (
            <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} stackId={s.stackId} radius={s.stackId ? 0 : [4, 4, 0, 0]} isAnimationActive={false} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
