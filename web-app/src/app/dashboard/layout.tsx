import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { StatusToggle } from '@/components/dashboard/StatusToggle'

export default async function DashboardLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
        redirect('/login')
    }

    // Get user profile to check role
    const { data: profile } = await supabase
        .from('users')
        .select('role, display_name')
        .eq('id', user.id)
        .single()

    const isBoss = profile?.role === 'boss'

    return (
        <div className="flex min-h-screen w-full bg-zinc-50 dark:bg-zinc-950">
            {/* Sidebar */}
            <aside className="w-64 border-r hidden md:block bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800">
                <div className="p-6 h-full flex flex-col">
                    <div className="font-bold text-xl text-zinc-900 dark:text-zinc-50 mb-8">
                        Operon V1
                    </div>
                    <nav className="space-y-2 flex-grow">
                        <Link
                            href="/dashboard"
                            className="flex items-center space-x-2 w-full p-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 font-medium text-sm text-zinc-900 dark:text-zinc-100"
                        >
                            📊 Sales KPI
                        </Link>
                        {isBoss && (
                            <Link
                                href="/dashboard/boss"
                                className="flex items-center space-x-2 w-full p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 font-medium text-sm text-zinc-600 dark:text-zinc-400"
                            >
                                👑 Boss Panel
                            </Link>
                        )}
                        <Link
                            href="/dashboard/settings"
                            className="flex items-center space-x-2 w-full p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 font-medium text-sm text-zinc-600 dark:text-zinc-400"
                        >
                            ⚙️ Settings
                        </Link>
                    </nav>

                    <div className="mt-auto border-t pt-4 border-zinc-200 dark:border-zinc-800">
                        <form action="/auth/signout" method="post">
                            <button className="text-sm font-medium text-red-500 hover:text-red-600 w-full text-left p-2">
                                Sign Out
                            </button>
                        </form>
                    </div>
                </div>
            </aside>

            {/* Main Content */}
            <main className="flex-1 flex flex-col min-h-screen">
                <header className="h-16 border-b px-6 flex items-center justify-between border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
                    <div className="font-medium text-zinc-900 dark:text-zinc-50">
                        Good morning, {profile?.display_name || user.email}
                    </div>
                    <div className="flex items-center space-x-4">
                        <span className="text-sm text-zinc-500">
                            {new Date().toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' })}
                        </span>
                        <StatusToggle user={user} />
                    </div>
                </header>

                <div className="p-6 flex-1 space-y-6">
                    {children}
                </div>
            </main>
        </div>
    )
}
