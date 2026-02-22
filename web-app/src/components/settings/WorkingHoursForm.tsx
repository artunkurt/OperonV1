'use client'

import { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { createClient } from '@/utils/supabase/client'

export function WorkingHoursForm({ userId, initialStart, initialEnd, initialTimezone }: { userId: string, initialStart: string, initialEnd: string, initialTimezone: string }) {
    const [start, setStart] = useState(initialStart)
    const [end, setEnd] = useState(initialEnd)
    const [timezone, setTimezone] = useState(initialTimezone)
    const [saving, setSaving] = useState(false)
    const supabase = createClient()

    async function handleSave() {
        setSaving(true)
        await supabase
            .from('users')
            .update({ working_start_time: start, working_end_time: end, timezone })
            .eq('id', userId)
        setSaving(false)
    }

    return (
        <Card className="rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm bg-white dark:bg-zinc-950">
            <CardHeader>
                <CardTitle className="text-lg">Working Hours</CardTitle>
                <CardDescription>Configure your working hours and timezone for accurate metrics.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Label>Start Time</Label>
                        <Input type="time" value={start} onChange={e => setStart(e.target.value)} />
                    </div>
                    <div className="space-y-2">
                        <Label>End Time</Label>
                        <Input type="time" value={end} onChange={e => setEnd(e.target.value)} />
                    </div>
                </div>
                <div className="space-y-2">
                    <Label>Timezone</Label>
                    <Input value={timezone} onChange={e => setTimezone(e.target.value)} />
                </div>
                <Button onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save Changes'}</Button>
            </CardContent>
        </Card>
    )
}
