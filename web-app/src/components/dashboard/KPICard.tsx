import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Eye, EyeOff } from "lucide-react"

interface KPICardProps {
    label: string
    value: string | number
    isHidden: boolean
    onToggleHide: () => void
}

export function KPICard({ label, value, isHidden, onToggleHide }: KPICardProps) {
    return (
        <Card className="rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm bg-white dark:bg-zinc-950 p-2 group relative">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    {label}
                </CardTitle>
                <button
                    onClick={onToggleHide}
                    className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 opacity-0 group-hover:opacity-100 transition-opacity"
                    aria-label={isHidden ? "Show metric" : "Hide metric"}
                >
                    {isHidden ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
            </CardHeader>
            <CardContent>
                <div className="text-5xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
                    {isHidden ? "—" : value}
                </div>
            </CardContent>
        </Card>
    )
}
