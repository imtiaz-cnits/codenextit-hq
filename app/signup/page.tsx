"use client";

import Link from "next/link";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import { Sparkles, ShieldAlert } from "lucide-react";

export default function SignupPage() {
  return (
    <div className="min-h-screen flex items-center justify-center px-4 gradient-subtle">
      <div className="w-full max-w-md">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl gradient-primary shadow-elegant">
            <Sparkles className="h-6 w-6 text-primary-foreground" />
          </div>
          <h1 className="mt-4 text-3xl font-bold tracking-tight">
            CodeNext <span className="text-gradient">HQ</span>
          </h1>
        </div>

        <Card className="shadow-elegant border-border/60">
          <CardHeader className="text-center">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-warning/15 text-warning">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <CardTitle>Invite-Only Workspace</CardTitle>
            <CardDescription>
              Public self-registration is disabled for security. Accounts are provisioned by a workspace administrator.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-center text-sm text-muted-foreground">
              Need access to CodeNext IT HQ? Please contact your workspace administrator to have your account and role configured.
            </p>
            <Button asChild className="w-full">
              <Link href="/login">Go to Sign In</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
