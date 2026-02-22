'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import { Card, CardContent } from '@/components/ui/card'
import { Circle, Settings, CheckCircle2 } from 'lucide-react'

interface QueueCounts {
    pending: number
    working: number
    completed: number
}

export function OfferQueueStrip({ companyId }: { companyId: string }) {
    const [counts, setCounts] = useState<QueueCounts>({ pending: 0, working: 0, completed: 0 })
    const supabase = createClient()

    useEffect(() => {
        async function fetchInitialCounts() {
            // In a real app with high volume, you might use a materialized view or custom RPC.
            // For the V1 dashboard we fetch the rows created in the last 24h.
            const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()

            const { data } = await supabase
                .from('offer_queue')
                .select('status')
                .eq('company_id', companyId)
                .gte('detected_at', yesterday)

            if (data) {
                setCounts({
                    pending: data.filter(r => r.status === 'pending').length,
                    working: data.filter(r => r.status === 'working').length,
                    completed: data.filter(r => r.status === 'completed').length,
                })
            }
        }
        fetchInitialCounts()

        const subscription = supabase
            .channel('queue_changes')
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'offer_queue', filter: `company_id=eq.${companyId}` },
                (payload) => {
                    // Simplistic dynamic sync: just re-fetch to avoid complex state management
                    // during rapid concurrent updates for MVP accuracy.
                    fetchInitialCounts()
                }
            )
            .subscribe()

        return () => {
            supabase.removeChannel(subscription)
        }
    }, [companyId, supabase])

    return (
        <Card className="rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-sm bg-white dark:bg-zinc-950 overflow-hidden">
            <CardContent className="p-0 flex flex-col sm:flex-row items-center divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 dark:divide-zinc-800">
                <div className="flex-1 flex items-center justify-center p-4 gap-3 bg-zinc-50 dark:bg-zinc-900/50">
                    <Circle className="text-zinc-400 fill-zinc-200 dark:fill-zinc-800" size={18} />
                    <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">{counts.pending}</span>
                        <span className="text-sm font-medium text-zinc-500 uppercase tracking-wider">Pending</span>
                    </div>
                </div>
                <div className="flex-1 flex items-center justify-center p-4 gap-3">
                    <Settings className="text-blue-500 animate-[spin_4s_linear_infinite]" size={18} />
                    <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">{counts.working}</span>
                        <span className="text-sm font-medium text-zinc-500 uppercase tracking-wider">Working</span>
                    </div>
                </div>
                <div className="flex-1 flex items-center justify-center p-4 gap-3 bg-green-50/50 dark:bg-green-950/20">
                    <CheckCircle2 className="text-green-500 relative top-px" size={18} />
                    <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">{counts.completed}</span>
                        <span className="text-sm font-medium text-zinc-500 uppercase tracking-wider">Completed</span>
                    </div>
                </div>
            </CardContent>
        </Card>
    )
}
