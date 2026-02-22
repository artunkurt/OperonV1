'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import { OfferQueueStrip } from './OfferQueueStrip'
import { LeaderboardTable } from './LeaderboardTable'
import { TeamTrendChart } from './TeamTrendChart'
import { AwayTimeSummary } from './AwayTimeSummary'
import { format, subDays } from 'date-fns'

interface TeamMemberStat {
    id: string
    display_name: string
    status: 'active' | 'focus' | 'away'
    offers: number
    groups: number
    median_min?: number
    away_min: number
}

interface TrendData {
    dateStr: string
    [name: string]: string | number
}

export function BossPanelClient({ companyId }: { companyId: string }) {
    const [team, setTeam] = useState<TeamMemberStat[]>([])
    const [trendData, setTrendData] = useState<TrendData[]>([])
    const [teamNames, setTeamNames] = useState<string[]>([])
    const supabase = createClient()
    const today = format(new Date(), 'yyyy-MM-dd')

    useEffect(() => {
        async function loadTeamData() {
            // 1. Fetch Users
            const { data: users } = await supabase
                .from('users')
                .select('id, display_name')
                .eq('company_id', companyId)

            if (!users) return

            const names = users.map(u => u.display_name)
            setTeamNames(names)

            // 2. Fetch today's KPI
            const { data: kpis } = await supabase
                .from('daily_kpi_summaries')
                .select('*')
                .eq('company_id', companyId)
                .eq('date', today)

            // 3. Fetch latest status
            const { data: logs } = await supabase
                .from('focus_logs')
                .select('user_id, status')
                .eq('company_id', companyId)
                .is('ended_at', null)

            const mergedTeam: TeamMemberStat[] = users.map(u => {
                const k = kpis?.find(kpi => kpi.user_id === u.id)
                const l = logs?.find(log => log.user_id === u.id)
                return {
                    id: u.id,
                    display_name: u.display_name,
                    status: (l?.status as any) || 'away',
                    offers: k?.offers_processed || 0,
                    groups: k?.groups_reached || 0,
                    median_min: k?.median_response_minutes,
                    away_min: k?.away_minutes || 0
                }
            })

            setTeam(mergedTeam)

            // 4. Fetch 7 day trend
            const lastWeek = format(subDays(new Date(), 6), 'yyyy-MM-dd')
            const { data: history } = await supabase
                .from('daily_kpi_summaries')
                .select('date, user_id, offers_processed')
                .eq('company_id', companyId)
                .gte('date', lastWeek)
                .order('date', { ascending: true })

            if (history) {
                // Pivot data for Recharts
                const dateMap: Record<string, TrendData> = {}
                history.forEach(row => {
                    const dStr = format(new Date(row.date), 'EEE')
                    if (!dateMap[dStr]) dateMap[dStr] = { dateStr: dStr }
                    const user = users.find(u => u.id === row.user_id)
                    if (user) {
                        dateMap[dStr][user.display_name] = row.offers_processed
                    }
                })
                setTrendData(Object.values(dateMap))
            }
        }

        loadTeamData()

        // Realtime Subscriptions for Boss Panel heartbeat
        const channel = supabase.channel('boss_panel')
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'daily_kpi_summaries', filter: `company_id=eq.${companyId}` },
                () => loadTeamData() // Simple naive reload for now
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'focus_logs', filter: `company_id=eq.${companyId}` },
                () => loadTeamData() // Simple naive reload for now
            )
            .subscribe()

        return () => {
            supabase.removeChannel(channel)
        }
    }, [companyId, supabase, today])

    const awayRank = team.map(t => ({ name: t.display_name, away_min: t.away_min }))

    return (
        <div className="space-y-6">
            <OfferQueueStrip companyId={companyId} />
            <LeaderboardTable team={team} />

            <div className="grid md:grid-cols-3 gap-6">
                <TeamTrendChart data={trendData} teamNames={teamNames} />
                <AwayTimeSummary team={awayRank} />
            </div>
        </div>
    )
}
