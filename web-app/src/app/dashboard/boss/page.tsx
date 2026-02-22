import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import { BossPanelClient } from '@/components/dashboard/BossPanelClient'

export default async function BossPanelPage() {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
        redirect('/login')
    }

    // Server-side role check
    const { data: profile } = await supabase
        .from('users')
        .select('role')
        .eq('id', user.id)
        .single()

    if (profile?.role !== 'boss') {
        redirect('/dashboard') // Bounce sales users back to personal dashboard
    }

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">Team Overview</h2>
                <div className="flex items-center space-x-2">
                    {/* Calendar placeholder for "Today" dropdown */}
                    <button className="px-3 py-1.5 text-sm font-medium rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors">
                        Today ▾
                    </button>
                </div>
            </div>
            <BossPanelClient companyId={user.user_metadata.company_id} />
        </div>
    )
}
