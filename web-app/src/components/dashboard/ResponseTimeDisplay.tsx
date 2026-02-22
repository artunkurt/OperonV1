import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export function ResponseTimeDisplay({ median, slowest }: { median?: number, slowest?: number }) {
    const formatTime = (minutes?: number) => {
        if (minutes === undefined) return "-- min -- sec"
        if (minutes < 1) return "< 1 min"
        if (minutes >= 60) {
            const h = Math.floor(minutes / 60)
            const m = minutes % 60
            return `${h} h ${m} min`
        }
        return `${minutes} min 0 sec`
    }

    return (
        <div className="grid gap-4 md:grid-cols-2">
            <Card className="rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm bg-white dark:bg-zinc-950 p-2">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Median Response
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="text-3xl font-bold text-zinc-900 dark:text-zinc-50">
                        {formatTime(median)}
                    </div>
                </CardContent>
            </Card>
            <Card className="rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm bg-white dark:bg-zinc-950 p-2">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Slowest Response
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="text-3xl font-bold text-zinc-900 dark:text-zinc-50">
                        {formatTime(slowest)}
                    </div>
                </CardContent>
            </Card>
        </div>
    )
}
