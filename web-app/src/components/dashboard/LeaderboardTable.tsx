'use client'

import { format } from 'date-fns'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table'
import { Clock } from 'lucide-react'

// Represents join of `users` and `daily_kpi_summaries`
interface TeamMemberStat {
    id: string
    display_name: string
    status: 'active' | 'focus' | 'away'
    offers: number
    groups: number
    median_min?: number
    away_min: number
}

// In a real implementation this takes live data from the BossPanelClient
export function LeaderboardTable({ team }: { team: TeamMemberStat[] }) {
    const getStatusColor = (status: string) => {
        switch (status) {
            case 'active': return 'bg-green-500'
            case 'focus': return 'bg-yellow-500'
            case 'away': return 'bg-red-500'
            default: return 'bg-zinc-300'
        }
    }

    const formatMin = (min?: number) => min === undefined ? '--' : `${min}m`

    return (
        <Card className="border-zinc-200 dark:border-zinc-800 shadow-sm rounded-2xl w-full col-span-4">
            <CardHeader>
                <CardTitle className="text-sm font-semibold uppercase tracking-wider text-zinc-500">
                    Leaderboard (Daily)
                </CardTitle>
            </CardHeader>
            <CardContent>
                {team.length === 0 ? (
                    <div className="flex justify-center p-8 text-zinc-400">No team activity today</div>
                ) : (
                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="w-[50px]">#</TableHead>
                                    <TableHead>Agent</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="text-right">Offers</TableHead>
                                    <TableHead className="text-right">Groups</TableHead>
                                    <TableHead className="text-right">Median Resp.</TableHead>
                                    <TableHead className="text-right">
                                        <Clock className="inline-block w-4 h-4 mr-1 mb-0.5" />
                                        Away Time
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {team.sort((a, b) => b.offers - a.offers).map((member, i) => (
                                    <TableRow key={member.id} className="cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors">
                                        <TableCell className="font-medium text-zinc-500">{i + 1}</TableCell>
                                        <TableCell className="font-semibold text-zinc-900 dark:text-zinc-100">{member.display_name}</TableCell>
                                        <TableCell>
                                            <div className="flex items-center gap-2">
                                                <span className={`w-2 h-2 rounded-full ${getStatusColor(member.status)}`} />
                                                <span className="capitalize text-zinc-600 dark:text-zinc-400 text-sm">{member.status}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-right font-medium">{member.offers}</TableCell>
                                        <TableCell className="text-right">{member.groups}</TableCell>
                                        <TableCell className="text-right text-zinc-600">{formatMin(member.median_min)}</TableCell>
                                        <TableCell className="text-right text-red-500 font-medium">
                                            {member.away_min > 0 ? formatMin(member.away_min) : '--'}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                )}
            </CardContent>
        </Card>
    )
}
