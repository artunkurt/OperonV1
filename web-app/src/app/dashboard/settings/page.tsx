import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import { WorkingHoursForm } from '@/components/settings/WorkingHoursForm'
import { SourceGroupConfig } from '@/components/settings/SourceGroupConfig'
import { TeamMembersList } from '@/components/settings/TeamMembersList'

export default async function SettingsPage() {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
        redirect('/login')
    }

    const { data: profile } = await supabase
        .from('users')
        .select('*')
        .eq('id', user.id)
        .single()

    if (!profile) return <div>Error loading profile</div>

    const isBoss = profile.role === 'boss'

    // Boss level data
    let companyData = null
    let teamMembers = []

    if (isBoss) {
        const { data: cData } = await supabase
            .from('companies')
            .select('source_group_name, subscription_plan')
            .eq('id', profile.company_id)
            .single()
        companyData = cData

        const { data: users } = await supabase
            .from('users')
            .select('id, display_name, role, created_at')
            .eq('company_id', profile.company_id)
            .order('created_at', { ascending: true })

        if (users) teamMembers = users
    }

    return (
        <div className="max-w-3xl space-y-8 pb-12">
            <h2 className="text-2xl font-bold tracking-tight">Settings</h2>

            <div className="space-y-4">
                <h3 className="text-xl font-semibold opacity-50">Personal</h3>
                <WorkingHoursForm
                    userId={profile.id}
                    initialStart={profile.working_start_time}
                    initialEnd={profile.working_end_time}
                    initialTimezone={profile.timezone}
                />
            </div>

            {isBoss && (
                <div className="space-y-4 pt-4">
                    <div className="flex items-center gap-4">
                        <h3 className="text-xl font-semibold opacity-50 uppercase tracking-widest text-sm">Company Settings (Boss Only)</h3>
                        <div className="h-px bg-zinc-200 dark:bg-zinc-800 flex-1" />
                    </div>

                    <div className="grid md:grid-cols-2 gap-6">
                        <SourceGroupConfig
                            companyId={profile.company_id}
                            initialGroupName={companyData?.source_group_name || ''}
                        />
                        <TeamMembersList
                            companyId={profile.company_id}
                            userId={user.id}
                            members={teamMembers}
                        />
                    </div>
                </div>
            )}
        </div>
    )
}
