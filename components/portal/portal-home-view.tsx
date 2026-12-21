"use client";

import Link from "next/link";
import type { LicenseStatus, ProjectStatus } from "@prisma/client";
import {
  ArrowRight,
  Briefcase,
  Calendar,
  CheckCircle2,
  CreditCard,
  Globe,
  KeyRound,
  LifeBuoy,
  Receipt,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeroBanner } from "@/components/ui/page-banner";
import { Progress } from "@/components/ui/progress";
import { formatCurrency, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface PortalServiceSummary {
  id: string;
  name: string;
  billingModel: string;
  billingCycle: string | null;
  recurringAmount: number;
  currency: string;
  nextBillingDate: string | null;
  status: string;
  licenseStatus: LicenseStatus | null;
  appDomain: string | null;
}

export interface PortalProjectSummary {
  id: string;
  name: string;
  category: string;
  status: ProjectStatus;
  progress: number;
  deadline: string | null;
  budget: number;
  currency: string;
}

export interface PortalHomeData {
  userName: string;
  companyName: string;
  contactPerson: string | null;
  projects: PortalProjectSummary[];
  services: PortalServiceSummary[];
  invoiceStats: Array<{
    currency: string;
    outstanding: number;
    paid: number;
    openCount: number;
    overdueCount: number;
  }>;
  pendingProofCount: number;
  openTicketsCount: number;
  expiringDomainsCount: number;
}

function licenseBadgeClass(status: LicenseStatus): string {
  switch (status) {
    case "ACTIVE":
      return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
    case "WARNING":
      return "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30";
    case "GRACE":
      return "bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30";
    case "SUSPENDED":
    default:
      return "bg-destructive/15 text-destructive border-destructive/30";
  }
}

export function PortalHomeView({ data }: { data: PortalHomeData }) {
  const activeProjects = data.projects.filter(
    (p) => p.status !== "COMPLETED" && p.status !== "CANCELLED"
  );
  const primaryInvoice = data.invoiceStats[0] ?? {
    currency: "BDT",
    outstanding: 0,
    paid: 0,
    openCount: 0,
    overdueCount: 0,
  };

  return (
    <div className="space-y-4">
      <PageHeroBanner
        icon={<Briefcase className="h-5 w-5" />}
        title={data.companyName}
        description={`Welcome back, ${data.userName}`}
        actions={
          <>
            <Button variant="outline" asChild className="h-10 px-3.5 rounded-xl border-primary/25 bg-primary/[0.06] text-primary hover:bg-primary/15 hover:text-primary font-medium">
              <Link href="/portal/invoices">
                <Receipt className="h-4 w-4 mr-1.5" />
                Invoices &amp; Payments
              </Link>
            </Button>
            <Button asChild className="gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 h-10 px-4 rounded-xl font-semibold">
              <Link href="/portal/tickets">
                <LifeBuoy className="h-4 w-4 mr-1.5" />
                Support Desk
              </Link>
            </Button>
          </>
        }
      />

      {/* KPI Row (v1 icon-boxed cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="p-5 flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <p className="text-xs uppercase tracking-wider font-semibold text-muted-foreground">
                Active Projects
              </p>
              <p className="text-3xl font-bold font-mono">{activeProjects.length}</p>
              <p className="text-xs text-muted-foreground">{data.projects.length} total engagements</p>
            </div>
            <div className="h-10 w-10 rounded-xl border border-primary/25 bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Briefcase className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="p-5 flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <p className="text-xs uppercase tracking-wider font-semibold text-muted-foreground">
                Outstanding ({primaryInvoice.currency})
              </p>
              <p className="text-2xl font-bold font-mono truncate">
                {formatCurrency(primaryInvoice.outstanding, primaryInvoice.currency)}
              </p>
              <p className="text-xs text-muted-foreground">
                {data.pendingProofCount > 0
                  ? `${data.pendingProofCount} payment proof(s) verifying`
                  : `${primaryInvoice.openCount} open invoice(s)`}
              </p>
            </div>
            <div
              className={cn(
                "h-10 w-10 rounded-xl border flex items-center justify-center shrink-0",
                primaryInvoice.outstanding > 0
                  ? "border-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                  : "border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              )}
            >
              <Receipt className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="p-5 flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <p className="text-xs uppercase tracking-wider font-semibold text-muted-foreground">
                Open Tickets
              </p>
              <p className="text-3xl font-bold font-mono">{data.openTicketsCount}</p>
              <p className="text-xs text-muted-foreground">Active support threads</p>
            </div>
            <div className="h-10 w-10 rounded-xl border border-sky-500/25 bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <LifeBuoy className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="p-5 flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <p className="text-xs uppercase tracking-wider font-semibold text-muted-foreground">
                Active Services
              </p>
              <p className="text-3xl font-bold font-mono">{data.services.length}</p>
              <p className="text-xs text-muted-foreground">
                {data.expiringDomainsCount > 0
                  ? `${data.expiringDomainsCount} domain(s) due < 30d`
                  : "All renewals healthy"}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <CreditCard className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Services & Software Licenses */}
      {data.services.length > 0 && (
        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">Active Services & Software Licenses</CardTitle>
              <CardDescription>
                Live subscription status and next billing schedule for your applications.
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/portal/invoices">
                Pay Now <ArrowRight className="h-3.5 w-3.5 ml-1" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.services.map((svc) => (
              <div
                key={svc.id}
                className="rounded-xl border border-border/50 bg-card/65 hover:border-primary/40 hover:shadow-md transition-all p-4 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm">{svc.name}</div>
                    {svc.appDomain && (
                      <div className="text-xs text-muted-foreground inline-flex items-center gap-1 mt-0.5">
                        <Globe className="h-3 w-3" />
                        {svc.appDomain}
                      </div>
                    )}
                  </div>
                  {svc.licenseStatus ? (
                    <Badge
                      variant="outline"
                      className={cn("text-[10px]", licenseBadgeClass(svc.licenseStatus))}
                    >
                      <KeyRound className="h-2.5 w-2.5 mr-1" />
                      {svc.licenseStatus}
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="text-[10px]">
                      {svc.status}
                    </Badge>
                  )}
                </div>

                <div className="flex items-center justify-between text-xs text-muted-foreground pt-1 border-t border-border/40">
                  <span>
                    {svc.recurringAmount > 0
                      ? `${formatCurrency(svc.recurringAmount, svc.currency)} / ${
                          svc.billingCycle?.toLowerCase() ?? "cycle"
                        }`
                      : svc.billingModel.replace(/_/g, " ")}
                  </span>
                  {svc.nextBillingDate && (
                    <span>Next bill: {formatDate(svc.nextBillingDate)}</span>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Projects Progress */}
      <Card className="bg-card/60 border-border/60 shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Your Projects</CardTitle>
          <CardDescription>Live progress across every active engagement.</CardDescription>
        </CardHeader>
        <CardContent>
          {data.projects.length === 0 ? (
            <p className="text-center text-sm text-muted-foreground py-8">
              No projects yet — your active engagements will appear here.
            </p>
          ) : (
            <div className="space-y-3">
              {data.projects.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-border/50 bg-card/65 hover:border-primary/40 transition-colors p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-sm">{p.name}</h3>
                      <div className="text-xs text-muted-foreground mt-0.5 flex flex-wrap items-center gap-3">
                        {p.deadline && (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            Due {formatDate(p.deadline)}
                          </span>
                        )}
                        <span>Budget: {formatCurrency(p.budget, p.currency)}</span>
                      </div>
                    </div>
                    <Badge
                      variant={p.status === "COMPLETED" ? "default" : "outline"}
                      className="text-xs whitespace-nowrap"
                    >
                      {p.status === "COMPLETED" && (
                        <CheckCircle2 className="h-3 w-3 mr-1" />
                      )}
                      {p.status.replace(/_/g, " ")}
                    </Badge>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-muted-foreground">Progress</span>
                      <span className="font-mono font-semibold">{p.progress}%</span>
                    </div>
                    <Progress value={p.progress} className="h-2" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
