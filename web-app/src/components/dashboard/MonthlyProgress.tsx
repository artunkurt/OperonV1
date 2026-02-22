import { Card, CardContent } from "@/components/ui/card"

export function MonthlyProgress({ current, target = 1000 }: { current: number, target?: number }) {
    const percent = Math.min(100, Math.max(0, (current / target) * 100))

    return (
        <Card className="rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm bg-white dark:bg-zinc-950 p-2 col-span-4">
            <CardContent className="pt-6">
                <div className="flex justify-between items-end mb-2">
                    <div className="text-sm font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Monthly Progress
                    </div>
                    <div className="text-sm font-bold">
                        {current} / {target}
                    </div>
                </div>
                <div className="h-4 w-full bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                    <div
                        className="h-full bg-green-500 rounded-full transition-all duration-500"
                        style={{ width: `${percent}%` }}
                    />
                </div>
            </CardContent>
        </Card>
    )
}
