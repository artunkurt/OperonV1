import Link from 'next/link'
import { signup } from '../actions'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export default function RegisterPage({
    searchParams,
}: {
    searchParams: { message: string }
}) {
    return (
        <div className="flex min-h-screen items-center justify-center p-4 bg-zinc-50 dark:bg-zinc-950">
            <Card className="w-full max-w-sm">
                <CardHeader className="space-y-1">
                    <CardTitle className="text-2xl font-bold tracking-tight">Create workspace</CardTitle>
                    <CardDescription>
                        Enter your details below to create your company workspace
                    </CardDescription>
                </CardHeader>
                <form action={signup}>
                    <CardContent className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="company_name">Company Name</Label>
                            <Input id="company_name" name="company_name" type="text" placeholder="Acme Inc." required />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="display_name">Your Name</Label>
                            <Input id="display_name" name="display_name" type="text" placeholder="John Doe" required />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="email">Email</Label>
                            <Input id="email" name="email" type="email" placeholder="m@example.com" required />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="password">Password</Label>
                            <Input id="password" name="password" type="password" required />
                        </div>
                        {searchParams?.message && (
                            <div className="text-sm font-medium text-destructive">
                                {searchParams.message}
                            </div>
                        )}
                    </CardContent>
                    <CardFooter className="flex flex-col gap-4 gap-y-2">
                        <Button className="w-full" type="submit">
                            Sign Up
                        </Button>
                        <div className="text-sm text-center text-muted-foreground w-full">
                            Already have an account?{' '}
                            <Link href="/login" className="underline underline-offset-4 hover:text-primary">
                                Sign in
                            </Link>
                        </div>
                    </CardFooter>
                </form>
            </Card>
        </div>
    )
}
