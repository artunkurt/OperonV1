'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import { KPICard } from './KPICard'
import { ResponseTimeDisplay } from './ResponseTimeDisplay'
import { OfferActivityChart } from './OfferActivityChart'
import { MonthlyProgress } from './MonthlyProgress'
import { format } from 'date-fns'

interface KPI {
    offers_processed: number
    labels_used: number
    groups_reached: number
    first_time_contacts: number
    median_response_minutes?: number
    slowest_response_minutes?: number
}

interface ChartData {
    name: string
    offers: number
}

export function DashboardClient({ userId, companyId }: { userId: string, companyId: string }) {
    const [kpi, setKpi] = useState<KPI>({
        offers_processed: 0,
        labels_used: 0,
        groups_reached: 0,
        first_time_contacts: 0
    })

    const [hiddenMetrics, setHiddenMetrics] = useState<Record<string, boolean>>({})
    const [chartData, setChartData] = useState<ChartData[]>([])

    const supabase = createClient()
    const today = format(new Date(), 'yyyy-MM-dd')

    useEffect(() => {
        // Load hidden state from localStorage
        const saved = localStorage.getItem('operon_hidden_metrics')
        if (saved) {
            try { setHiddenMetrics(JSON.parse(saved)) } catch { }
        }

        // Fetch initial today's KPI
        async function fetchTodayKpi() {
            const { data } = await supabase
                .from('daily_kpi_summaries')
                .select('*')
                .eq('user_id', userId)
                .eq('date', today)
                .single()

            if (data) {
                setKpi(data as KPI)
            }
        }
        fetchTodayKpi()

        // Fetch last 7 days for chart
        async function fetchChartData() {
            const { data } = await supabase
                .from('daily_kpi_summaries')
                .select('date, offers_processed')
                .eq('user_id', userId)
                .order('date', { ascending: false })
                .limit(7)

            if (data) {
                const formatted = data.reverse().map(d => ({
                    name: format(new Date(d.date), 'EEE'),
                    offers: d.offers_processed
                }))
                setChartData(formatted)
            }
        }
        fetchChartData()

        // Subscribe to realtime updates for today's KPI
        const subscription = supabase
            .channel('kpi_changes')
            .on(
                'postgres_changes',
                {
                    event: '*', // INSERT or UPDATE
                    schema: 'public',
                    table: 'daily_kpi_summaries',
                    filter: `user_id=eq.${userId}`,
                },
                (payload) => {
                    const newRow = payload.new as any
                    if (newRow.date === today) {
                        setKpi(newRow as KPI)
                    } else {
                        // If it's an older date, refresh chart
                        fetchChartData()
                    }
                }
            )
            .subscribe()

        return () => {
            supabase.removeChannel(subscription)
        }
    }, [userId, supabase, today])

    const toggleHide = (key: string) => {
        const next = { ...hiddenMetrics, [key]: !hiddenMetrics[key] }
        setHiddenMetrics(next)
        localStorage.setItem('operon_hidden_metrics', JSON.stringify(next))
    }

    return (
        <>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                <KPICard
                    label="Offers Processed"
                    value={kpi.offers_processed}
                    isHidden={!!hiddenMetrics['offers']}
                    onToggleHide={() => toggleHide('offers')}
                />
                <KPICard
                    label="Labels Used"
                    value={kpi.labels_used}
                    isHidden={!!hiddenMetrics['labels']}
                    onToggleHide={() => toggleHide('labels')}
                />
                <KPICard
                    label="Groups Reached"
                    value={kpi.groups_reached}
                    isHidden={!!hiddenMetrics['groups']}
                    onToggleHide={() => toggleHide('groups')}
                />
                <KPICard
                    label="First-Time Contacts"
                    value={kpi.first_time_contacts}
                    isHidden={!!hiddenMetrics['contacts']}
                    onToggleHide={() => toggleHide('contacts')}
                />
            </div>

            <ResponseTimeDisplay
                median={kpi.median_response_minutes}
                slowest={kpi.slowest_response_minutes}
            />

            <OfferActivityChart data={chartData} />

            {/* Target logic can be configured later, defaulting to 1000 for demo */}
            <MonthlyProgress current={kpi.offers_processed} target={100} />
        </>
    )
}
