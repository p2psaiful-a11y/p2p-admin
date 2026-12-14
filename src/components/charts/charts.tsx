"use client";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Area, AreaChart } from "recharts";
import { compactBdt, bdt } from "@/lib/format";

export const SHADES = ["#0a0a0a", "#404040", "#737373", "#a3a3a3", "#c4c4c4", "#262626", "#525252", "#8a8a8a", "#b5b5b5", "#d9d9d9"];

const axis = { fontSize: 11, fill: "#737373" };
const tooltipStyle = { borderRadius: 12, border: "1px solid #e5e5e5", boxShadow: "0 8px 24px -8px rgba(0,0,0,.2)", fontSize: 12 };

export function MonthlyChart({ data }: { data: { month: string; total: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="fillMono" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0a0a0a" stopOpacity={0.18} />
            <stop offset="100%" stopColor="#0a0a0a" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="#f0f0f0" />
        <XAxis dataKey="month" tick={axis} axisLine={false} tickLine={false} />
        <YAxis tick={axis} axisLine={false} tickLine={false} tickFormatter={(v) => compactBdt(v).replace("৳ ", "")} width={52} />
        <Tooltip contentStyle={tooltipStyle} formatter={(v) => [bdt(Number(v)), "Expense"]} />
        <Area animationDuration={500} type="monotone" dataKey="total" stroke="#0a0a0a" strokeWidth={2} fill="url(#fillMono)" dot={{ r: 3, fill: "#0a0a0a" }} activeDot={{ r: 5 }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function DonutChart({ data, valueLabel = "Requests", money }: { data: { name: string; value: number }[]; valueLabel?: string; money?: boolean }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="relative h-[200px] w-[200px] shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie animationDuration={500} data={data} dataKey="value" nameKey="name" innerRadius={62} outerRadius={92} paddingAngle={2} stroke="none">
              {data.map((_, i) => (
                <Cell key={i} fill={SHADES[i % SHADES.length]} />
              ))}
            </Pie>
            <Tooltip contentStyle={tooltipStyle} formatter={(v) => [money ? bdt(Number(v)) : Number(v), valueLabel]} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="text-xl font-semibold tabular-nums">{money ? compactBdt(total) : total}</p>
            <p className="text-[11px] text-neutral-500">{valueLabel}</p>
          </div>
        </div>
      </div>
      <ul className="w-full space-y-1.5 text-sm">
        {data.map((d, i) => (
          <li key={d.name} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-sm" style={{ background: SHADES[i % SHADES.length] }} />
            <span className="flex-1 truncate text-neutral-600">{d.name}</span>
            <span className="font-medium tabular-nums">{money ? compactBdt(d.value) : d.value}</span>
            <span className="w-10 text-right text-xs text-neutral-400 tabular-nums">{total ? Math.round((d.value / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function HBarChart({ data, money = true }: { data: { name: string; value: number }[]; money?: boolean }) {
  return (
    <ResponsiveContainer width="100%" height={Math.max(180, data.length * 38)}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid horizontal={false} stroke="#f0f0f0" />
        <XAxis type="number" tick={axis} axisLine={false} tickLine={false} tickFormatter={(v) => (money ? compactBdt(v).replace("৳ ", "") : String(v))} />
        <YAxis type="category" dataKey="name" tick={{ ...axis, fill: "#404040" }} axisLine={false} tickLine={false} width={130} />
        <Tooltip cursor={{ fill: "#f5f5f5" }} contentStyle={tooltipStyle} formatter={(v) => [money ? bdt(Number(v)) : Number(v), money ? "Expense" : "Count"]} />
        <Bar dataKey="value" fill="#0a0a0a" radius={[0, 6, 6, 0]} barSize={18} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function StackedConcernChart({ data }: { data: { name: string; pending: number; inProgress: number; completed: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="#f0f0f0" />
        <XAxis dataKey="name" tick={axis} axisLine={false} tickLine={false} interval={0} />
        <YAxis tick={axis} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip cursor={{ fill: "#f5f5f5" }} contentStyle={tooltipStyle} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="pending" name="Pending" stackId="a" fill="#c4c4c4" />
        <Bar dataKey="inProgress" name="In progress" stackId="a" fill="#737373" />
        <Bar dataKey="completed" name="Completed" stackId="a" fill="#0a0a0a" radius={[6, 6, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
