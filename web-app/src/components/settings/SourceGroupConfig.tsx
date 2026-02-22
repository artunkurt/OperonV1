'use client'

import { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { createClient } from '@/utils/supabase/client'

export function SourceGroupConfig({ companyId, initialGroupName }: { companyId: string, initialGroupName: string }) {
    const [groupName, setGroupName] = useState(initialGroupName)
    const [saving, setSaving] = useState(false)
    const supabase = createClient()

    async function handleSave() {
        setSaving(true)
        await supabase
            .from('companies')
            .update({ source_group_name: groupName })
            .eq('id', companyId)
        setSaving(false)
        // The Chrome Extension listens for changes or fetches this on load to know
        // which WhatsApp group is designated as the Source Group.
    }

    return (
        <Card className="rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm bg-white dark:bg-zinc-950">
            <CardHeader>
                <CardTitle className="text-lg text-blue-600 dark:text-blue-400">Offer Source Group</CardTitle>
                <CardDescription>The WhatsApp group your team monitors for new WTS offers.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="space-y-2">
                    <Label>Source Group Name</Label>
                    <Input
                        value={groupName}
                        onChange={e => setGroupName(e.target.value)}
                        placeholder="e.g. OFFER FORMAT ONLY"
                    />
                </div>
                <Button onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save Source Group'}</Button>
            </CardContent>
        </Card>
    )
}
