'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/utils/supabase/client'
import { Button } from '@/components/ui/button'
import { User } from '@supabase/supabase-js'

export function StatusToggle({ user }: { user: User }) {
    const [status, setStatus] = useState<'active' | 'focus' | 'away'>('active')
    const supabase = createClient()

    useEffect(() => {
        async function loadCurrentStatus() {
            // Find the most recent focus log without an ended_at
            const { data } = await supabase
                .from('focus_logs')
                .select('status')
                .eq('user_id', user.id)
                .is('ended_at', null)
                .order('started_at', { ascending: false })
                .limit(1)
                .single()

            if (data) {
                setStatus(data.status as 'active' | 'focus' | 'away')
            }
        }
        loadCurrentStatus()
    }, [user.id, supabase])

    const handleStatusChange = async (newStatus: 'active' | 'focus' | 'away') => {
        setStatus(newStatus)
        const now = new Date().toISOString()
        const company_id = user.user_metadata.company_id

        // Close open logs
        await supabase
            .from('focus_logs')
            .update({ ended_at: now })
            .eq('user_id', user.id)
            .is('ended_at', null)

        // Open new log
        await supabase
            .from('focus_logs')
            .insert({
                user_id: user.id,
                company_id: company_id,
                status: newStatus,
                started_at: now,
            })
    }

    return (
        <div className="flex gap-2">
            <Button
                variant={status === 'active' ? 'default' : 'outline'}
                size="sm"
                className={status === 'active' ? 'bg-green-100 text-green-700 hover:bg-green-200 border-green-200' : ''}
                onClick={() => handleStatusChange('active')}
            >
                {status === 'active' && '● '}Active
            </Button>
            <Button
                variant={status === 'focus' ? 'default' : 'outline'}
                size="sm"
                className={status === 'focus' ? 'bg-yellow-100 text-yellow-700 hover:bg-yellow-200 border-yellow-200' : ''}
                onClick={() => handleStatusChange('focus')}
            >
                {status === 'focus' && '● '}Focus
            </Button>
            <Button
                variant={status === 'away' ? 'default' : 'outline'}
                size="sm"
                className={status === 'away' ? 'bg-red-100 text-red-700 hover:bg-red-200 border-red-200' : ''}
                onClick={() => handleStatusChange('away')}
            >
                {status === 'away' && '● '}Away
            </Button>
        </div>
    )
}
