import { createClient } from '@/utils/supabase/server'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { redirect } from 'next/navigation'
import { acceptInviteAction } from './actions'

export default async function InvitePage({ params }: { params: { token: string } }) {
    const supabase = createClient()

    // 1. Fetch token
    const { data: invite, error } = await supabase
        .from('invite_tokens')
        .select('company_id, role, companies(name)')
        .eq('token', params.token)
        .single()

    if (error || !invite) {
        return (
            <div className="flex min-h-screen items-center justify-center p-6 bg-zinc-50 dark:bg-zinc-950">
                <Card className="max-w-md shadow-lg border-zinc-200 dark:border-zinc-800 rounded-2xl w-full">
                    <CardHeader>
                        <CardTitle className="text-xl text-red-500">Invalid Invite</CardTitle>
                        <CardDescription>This invite link is invalid or has expired.</CardDescription>
                    </CardHeader>
                </Card>
            </div>
        )
    }

    // Cast deeply nested select
    const companyName = (invite.companies as unknown as { name: string })?.name || 'the company'

    return (
        <div className="flex min-h-screen items-center justify-center p-6 bg-zinc-50 dark:bg-zinc-950">
            <Card className="max-w-md w-full shadow-lg border-zinc-200 dark:border-zinc-800 rounded-2xl">
                <CardHeader>
                    <CardTitle className="text-2xl font-bold tracking-tight">Join {companyName}</CardTitle>
                    <CardDescription>
                        You have been invited to join <strong>{companyName}</strong> on Operon V1 as a <strong>{invite.role}</strong>. Create your account below to accept.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <form action={acceptInviteAction} className="space-y-4">
                        <input type="hidden" name="token" value={params.token} />
                        <input type="hidden" name="companyId" value={invite.company_id} />
                        <input type="hidden" name="role" value={invite.role} />

                        <div className="space-y-2">
                            <Label htmlFor="displayName">Display Name</Label>
                            <Input id="displayName" name="displayName" required placeholder="John Doe" />
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="email">Email address</Label>
                            <Input id="email" name="email" type="email" required placeholder="john@example.com" />
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="password">Password</Label>
                            <Input id="password" name="password" type="password" required />
                        </div>

                        <Button type="submit" className="w-full mt-2 font-medium">Create Account & Join</Button>
                    </form>
                </CardContent>
            </Card>
        </div>
    )
}
