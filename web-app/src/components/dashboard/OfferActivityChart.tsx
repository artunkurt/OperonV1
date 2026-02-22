'use client'

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts"

interface ChartData {
    name: string // e.g., 'Mon'
    offers: number
}

export function OfferActivityChart({ data }: { data: ChartData[] }) {
    return (
        <Card className="rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm bg-white dark:bg-zinc-950 p-2 col-span-4">
            <CardHeader>
                <CardTitle className="text-sm font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Last 7 Days — Offers Processed
                </CardTitle>
            </CardHeader>
            <CardContent className="h-64">
                {data.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-zinc-400">
                        No data available yet
                    </div>
                ) : (
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data}>
                            <XAxis dataKey="name" fontSize={12} tickLine={false} axisLine={false} />
                            <YAxis fontSize={12} tickLine={false} axisLine={false} />
                            <Tooltip cursor={{ fill: 'transparent' }} />
                            <Bar dataKey="offers" fill="#007AFF" radius={[4, 4, 0, 0]} />
                        </BarChart>
                    </ResponsiveContainer>
                )}
            </CardContent>
        </Card>
    )
}
