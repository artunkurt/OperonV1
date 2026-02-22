'use client'

import { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { createClient } from '@/utils/supabase/client'
import { LinkIcon, Trash } from 'lucide-react'

interface TeamMember {
    id: string
    display_name: string
    role: string
    created_at: string
}

export function TeamMembersList({ companyId, members, userId }: { companyId: string, members: TeamMember[], userId: string }) {
    const [loading, setLoading] = useState(false)
    const [inviteLink, setInviteLink] = useState('')
    const supabase = createClient()

    async function generateInviteLink() {
        setLoading(true)
        const { data, error } = await supabase
            .from('invite_tokens')
            .insert({
                company_id: companyId,
                created_by: userId,
                role: 'sales'
            })
            .select('token')
            .single()

        if (data && !error) {
            const link = `${window.location.origin}/invite/${data.token}`
            setInviteLink(link)
        }
        setLoading(false)
    }

    async function removeMember(id: string) {
        if (confirm('Remove this member from the company?')) {
            await supabase.from('users').delete().eq('id', id)
            window.location.reload()
        }
    }

    return (
        <Card className="rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm bg-white dark:bg-zinc-950">
            <CardHeader>
                <CardTitle className="text-lg">Team Members</CardTitle>
                <CardDescription>Manage your sales team.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                {members.map(member => (
                    <div key={member.id} className="flex items-center justify-between border-b pb-2 last:border-0 last:pb-0">
                        <div>
                            <p className="font-semibold">{member.display_name}</p>
                            <p className="text-xs text-zinc-500 uppercase">{member.role}</p>
                        </div>
                        {member.id !== userId && (
                            <Button variant="ghost" size="sm" onClick={() => removeMember(member.id)}>
                                <Trash className="w-4 h-4 text-red-500" />
                            </Button>
                        )}
                    </div>
                ))}

                <div className="pt-4 mt-4 border-t border-zinc-200 dark:border-zinc-800">
                    <Button onClick={generateInviteLink} disabled={loading} variant="outline" className="w-full">
                        <LinkIcon className="w-4 h-4 mr-2" />
                        Generate Invite Link
                    </Button>
                    {inviteLink && (
                        <div className="mt-4 p-3 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md">
                            <p className="text-sm font-medium mb-1 shrink-0">Send this link to your new team member:</p>
                            <input
                                onClick={(e) => e.currentTarget.select()}
                                readOnly
                                className="w-full p-2 text-sm bg-white dark:bg-black border rounded focus:outline-blue-500"
                                value={inviteLink}
                            />
                        </div>
                    )}
                </div>
            </CardContent>
        </Card>
    )
}
