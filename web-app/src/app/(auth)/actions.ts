'use server'

import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'

export async function login(formData: FormData) {
    const email = formData.get('email') as string
    const password = formData.get('password') as string
    const supabase = createClient()

    const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
    })

    if (error) {
        return redirect('/login?message=Could not authenticate user')
    }

    return redirect('/dashboard')
}

export async function signup(formData: FormData) {
    const email = formData.get('email') as string
    const password = formData.get('password') as string
    const company_name = formData.get('company_name') as string
    const display_name = formData.get('display_name') as string

    const supabase = createClient()

    const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
            data: {
                display_name: display_name,
                // In a real app we'd create the company and link it via a trigger or here with service role
                role: 'boss'
            }
        }
    })

    if (error) {
        return redirect('/register?message=Could not create user: ' + error.message)
    }

    return redirect('/dashboard')
}
