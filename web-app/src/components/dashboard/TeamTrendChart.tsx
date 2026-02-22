'use client'

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts"

interface TrendData {
    dateStr: string
    [name: string]: string | number
}

const colors = ['#007AFF', '#34C759', '#FF9F0A', '#AF52DE', '#FF3B30']

export function TeamTrendChart({ data, teamNames }: { data: TrendData[], teamNames: string[] }) {
    return (
        <Card className="rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm bg-white dark:bg-zinc-950 col-span-2">
            <CardHeader>
                <CardTitle className="text-sm font-semibold uppercase tracking-wider text-zinc-500">
                    Team Trend (Last 7 Days)
                </CardTitle>
            </CardHeader>
            <CardContent className="h-64">
                {data.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-zinc-400">
                        No data available yet
                    </div>
                ) : (
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={data}>
                            <XAxis dataKey="dateStr" fontSize={12} tickLine={false} axisLine={false} />
                            <YAxis fontSize={12} tickLine={false} axisLine={false} />
                            <Tooltip cursor={{ stroke: '#e4e4e7', strokeWidth: 1 }} />
                            {teamNames.map((name, i) => (
                                <Line
                                    key={name}
                                    type="monotone"
                                    dataKey={name}
                                    stroke={colors[i % colors.length]}
                                    strokeWidth={2}
                                    dot={{ r: 3, strokeWidth: 2 }}
                                    activeDot={{ r: 5 }}
                                />
                            ))}
                        </LineChart>
                    </ResponsiveContainer>
                )}
            </CardContent>
        </Card>
    )
}
