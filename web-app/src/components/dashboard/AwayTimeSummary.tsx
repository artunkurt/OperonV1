import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Clock } from "lucide-react"

export function AwayTimeSummary({ team }: { team: { name: string, away_min: number }[] }) {
    const awayRank = [...team].filter(t => t.away_min > 0).sort((a, b) => b.away_min - a.away_min)

    return (
        <Card className="rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm bg-zinc-50 dark:bg-zinc-900 col-span-1">
            <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-zinc-500">
                    <Clock size={16} className="text-red-500" />
                    After-Hours / Away
                </CardTitle>
                <p className="text-xs text-zinc-400">Visibility only — not included in rankings</p>
            </CardHeader>
            <CardContent>
                {awayRank.length === 0 ? (
                    <div className="text-zinc-500 text-sm mt-4">No significant away time recorded today.</div>
                ) : (
                    <div className="space-y-4">
                        {awayRank.map((t, i) => (
                            <div key={i} className="flex justify-between items-center text-sm border-b border-zinc-200 dark:border-zinc-800 pb-2 last:border-0">
                                <span className="font-medium text-zinc-700 dark:text-zinc-300">{t.name}</span>
                                <span className="text-red-600 font-semibold">{t.away_min}m</span>
                            </div>
                        ))}
                    </div>
                )}
            </CardContent>
        </Card>
    )
}
