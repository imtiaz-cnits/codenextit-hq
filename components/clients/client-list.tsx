"use client";

import {
  Archive,
  Building2,
  Edit,
  Eye,
  Info,
  Mail,
  MoreHorizontal,
  Phone,
} from "lucide-react";
import type { SerializedClientSummary } from "@/app/actions/clients";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataPagination, usePagination } from "@/components/ui/pagination-controls";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { avatarColor, formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

export function clientStatusBadge(status: string): string {
  switch (status) {
    case "active":
      return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
    case "inactive":
      return "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30";
    case "archived":
      return "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

function getCategoryBadge(category: string | null | undefined) {
  if (!category || category === "direct") return null;
  const key = category.toLowerCase();
  if (key === "freelancer") {
    return (
      <Badge className="bg-sky-500/10 text-sky-500 border border-sky-500/20 hover:bg-sky-500/10 text-[10px] py-0 px-1.5 font-normal h-5 shrink-0">
        Freelancer
      </Badge>
    );
  }
  if (key === "upwork") {
    return (
      <Badge className="bg-emerald-600/10 text-emerald-500 border border-emerald-600/20 hover:bg-emerald-600/10 text-[10px] py-0 px-1.5 font-normal h-5 shrink-0">
        Upwork
      </Badge>
    );
  }
  if (key === "fiverr") {
    return (
      <Badge className="bg-green-500/10 text-green-500 border border-green-500/20 hover:bg-green-500/10 text-[10px] py-0 px-1.5 font-normal h-5 shrink-0">
        Fiverr
      </Badge>
    );
  }
  if (key === "injaaz") {
    return (
      <Badge className="bg-amber-500/10 text-amber-500 border border-amber-500/20 hover:bg-amber-500/10 text-[10px] py-0 px-1.5 font-normal h-5 shrink-0">
        Injaaz
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="text-[10px] py-0 px-1.5 font-normal h-5 shrink-0 capitalize">
      {category.replace(/_/g, " ")}
    </Badge>
  );
}

interface ClientListProps {
  clients: SerializedClientSummary[];
  viewMode: "table" | "card";
  onView: (clientId: string) => void;
  onEdit: (client: SerializedClientSummary) => void;
  onArchive: (client: SerializedClientSummary) => void;
}

export function ClientList({
  clients,
  viewMode,
  onView,
  onEdit,
  onArchive,
}: ClientListProps) {
  const pager = usePagination(clients, 20);
  const renderCard = (client: SerializedClientSummary) => (
    <Card
      key={client.id}
      onClick={() => onView(client.id)}
      className="group relative overflow-hidden transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5 bg-card/75 border border-primary/12 hover:border-primary/20 cursor-pointer"
    >
      <CardHeader className="pb-3">
        <div className="flex items-start gap-3">
          <Avatar className="h-12 w-12 shrink-0">
            <AvatarFallback className={cn("text-white", avatarColor(client.companyName))}>
              <Building2 className="h-5 w-5" />
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <CardTitle className="text-base truncate group-hover:text-primary transition-colors">
              {client.companyName}
            </CardTitle>
            <CardDescription className="text-xs truncate">{client.name || "—"}</CardDescription>
            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
              <Badge
                variant="outline"
                className={cn("capitalize text-[10px] h-5 py-0 px-1.5", clientStatusBadge(client.status))}
              >
                {client.status}
              </Badge>
              {getCategoryBadge(client.category)}
            </div>
          </div>
          <div onClick={(e) => e.stopPropagation()} className="shrink-0">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-8 w-8 p-0 cursor-pointer rounded-lg hover:bg-muted/50"
                  aria-label={`Actions for ${client.companyName}`}
                >
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-36">
                <DropdownMenuItem className="cursor-pointer" onClick={() => onView(client.id)}>
                  <Info className="h-4 w-4 mr-2" /> View Details
                </DropdownMenuItem>
                <DropdownMenuItem className="cursor-pointer" onClick={() => onEdit(client)}>
                  <Edit className="h-4 w-4 mr-2" /> Edit Client
                </DropdownMenuItem>
                {client.status !== "archived" && (
                  <DropdownMenuItem
                    className="cursor-pointer text-destructive focus:text-destructive"
                    onClick={() => onArchive(client)}
                  >
                    <Archive className="h-4 w-4 mr-2" /> Archive
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 pb-4">
        <div className="space-y-1.5 text-xs text-muted-foreground min-h-[38px]">
          {client.email && (
            <div className="flex items-center gap-2 truncate">
              <Mail className="h-3.5 w-3.5 shrink-0 text-primary/70" />
              <span className="truncate">{client.email}</span>
            </div>
          )}
          {client.phone && (
            <div className="flex items-center gap-2">
              <Phone className="h-3.5 w-3.5 shrink-0 text-primary/70" />
              <span>{client.phone}</span>
            </div>
          )}
          {!client.email && !client.phone && (
            <div className="text-muted-foreground/60 italic text-[11px]">
              No contact email or phone.
            </div>
          )}
        </div>

        <div className="flex items-center justify-between pt-2.5 mt-2 border-t border-border/30">
          <div>
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">
              {client.totalDue > 0 ? "Outstanding Due" : "Lifetime Value"}
            </span>
            <span className="text-[10px] text-muted-foreground">
              {client.activeServicesCount} svc · {client.invoicesCount} inv
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Badge variant="outline" className="text-[10px] py-0 px-1.5 h-5 shrink-0">
              {client.currency}
            </Badge>
            <span
              className={cn(
                "font-bold text-sm font-mono",
                client.totalDue > 0 ? "text-rose-600 dark:text-rose-400" : "text-foreground"
              )}
            >
              {formatCurrency(
                client.totalDue > 0 ? client.totalDue : client.totalInvoiced,
                client.currency
              )}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <>
      {/* Mobile Stacked Card Layout */}
      <div className="md:hidden space-y-3">{pager.pageItems.map(renderCard)}</div>

      {/* Desktop View: Card Grid or Table */}
      {viewMode === "card" ? (
        <div className="hidden md:grid md:grid-cols-2 xl:grid-cols-4 gap-4">
          {pager.pageItems.map(renderCard)}
        </div>
      ) : (
        <Card className="hidden md:block bg-card/75 border-primary/12 shadow-sm overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead className="w-[240px]">Company</TableHead>
                <TableHead>Contact Info</TableHead>
                <TableHead>Category</TableHead>
                <TableHead className="text-center">Services</TableHead>
                <TableHead className="text-right">Lifetime Value</TableHead>
                <TableHead className="text-right">Outstanding Due</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pager.pageItems.map((client) => (
                <TableRow
                  key={client.id}
                  onClick={() => onView(client.id)}
                  className="cursor-pointer hover:bg-muted/30 transition-colors"
                >
                  <TableCell>
                    <div className="flex items-center gap-2.5">
                      <Avatar className="h-8 w-8 shrink-0">
                        <AvatarFallback className={cn("text-white", avatarColor(client.companyName))}>
                          <Building2 className="h-4 w-4" />
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <span className="font-semibold text-sm block truncate">
                          {client.companyName}
                        </span>
                        <span className="text-[11px] text-muted-foreground block truncate">
                          {client.name}
                        </span>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    <div className="truncate max-w-[180px]">{client.email || "—"}</div>
                    <div>{client.phone || "—"}</div>
                  </TableCell>
                  <TableCell>
                    {getCategoryBadge(client.category) ?? (
                      <span className="text-xs text-muted-foreground">Direct</span>
                    )}
                  </TableCell>
                  <TableCell className="text-center font-medium text-xs">
                    {client.activeServicesCount}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs font-bold">
                    {formatCurrency(client.totalInvoiced, client.currency)}
                  </TableCell>
                  <TableCell
                    className={cn(
                      "text-right font-mono text-xs font-semibold",
                      client.totalDue > 0 ? "text-rose-600 dark:text-rose-400" : ""
                    )}
                  >
                    {formatCurrency(client.totalDue, client.currency)}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={cn("capitalize text-xs", clientStatusBadge(client.status))}
                    >
                      {client.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 cursor-pointer"
                        onClick={() => onView(client.id)}
                        aria-label="View client details"
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 cursor-pointer"
                        onClick={() => onEdit(client)}
                        aria-label="Edit client"
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      {client.status !== "archived" && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive cursor-pointer"
                          onClick={() => onArchive(client)}
                          aria-label="Archive client"
                        >
                          <Archive className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
      <DataPagination
        page={pager.page}
        totalPages={pager.totalPages}
        totalItems={pager.totalItems}
        startIndex={pager.startIndex}
        endIndex={pager.endIndex}
        onPageChange={pager.setPage}
        className="mt-3"
      />
    </>
  );
}
