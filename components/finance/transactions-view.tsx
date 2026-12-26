"use client";

import { useMemo, useState } from "react";
import type { TransactionType } from "@prisma/client";
import {
  ArrowDownRight,
  ArrowUpRight,
  Edit,
  FileText,
  Loader2,
  Plus,
  Search,
  Trash2,
  User,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeroBanner } from "@/components/ui/page-banner";
import { ViewModeToggle } from "@/components/ui/view-mode-toggle";
import { DataPagination, usePagination } from "@/components/ui/pagination-controls";
import { SearchClearButton } from "@/components/ui/search-clear-button";
import {
  deleteTransaction,
  listTransactions,
  type FounderEquityRow,
  type SerializedTransaction,
  type TransactionsLedgerPayload,
} from "@/app/actions/transactions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FlatDatePicker } from "@/components/ui/flat-date-picker";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency, formatDate } from "@/lib/format";
import { TransactionFormSheet } from "./transaction-form-sheet";

interface TransactionsViewProps {
  initialData: TransactionsLedgerPayload;
  clients: Array<{ id: string; companyName: string }>;
  invoices: Array<{ id: string; invoiceNumber: string; title: string; clientId: string }>;
  employees: Array<{ id: string; fullName: string }>;
  founders: Array<{ id: string; name: string; email: string }>;
}

function typeBadgeStyle(type: TransactionType): string {
  switch (type) {
    case "INCOME":
      return "bg-emerald-500/10 text-emerald-600 border-emerald-500/20";
    case "EXPENSE":
      return "bg-rose-500/10 text-rose-500 border-rose-500/20";
    case "INVESTMENT":
      return "bg-amber-500/10 text-amber-600 border-amber-500/20";
    case "FOUNDER_REPAYMENT":
      return "bg-sky-500/10 text-sky-600 border-sky-500/20";
  }
}

function typeLabel(type: TransactionType): string {
  switch (type) {
    case "INCOME":
      return "Income";
    case "EXPENSE":
      return "Expense";
    case "INVESTMENT":
      return "Investment";
    case "FOUNDER_REPAYMENT":
      return "Repayment";
  }
}

export function TransactionsView({
  initialData,
  clients,
  invoices,
  employees,
  founders,
}: TransactionsViewProps) {
  const [data, setData] = useState<TransactionsLedgerPayload>(initialData);
  const [activeTab, setActiveTab] = useState<"all" | "INCOME" | "EXPENSE" | "founders">("all");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [viewMode, setViewMode] = useState<"card" | "list">("list");

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<SerializedTransaction | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const uniqueCategories = useMemo(
    () => Array.from(new Set(data.transactions.map((t) => t.category))).sort(),
    [data.transactions]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.transactions.filter((tx) => {
      if (activeTab === "INCOME" && tx.type !== "INCOME") return false;
      if (activeTab === "EXPENSE" && tx.type !== "EXPENSE") return false;
      if (
        activeTab === "founders" &&
        tx.type !== "INVESTMENT" &&
        tx.type !== "FOUNDER_REPAYMENT"
      ) {
        return false;
      }
      if (categoryFilter !== "all" && tx.category !== categoryFilter) return false;
      if (startDate && tx.date < startDate) return false;
      if (endDate && tx.date > endDate) return false;
      if (!q) return true;
      return (
        (tx.description ?? "").toLowerCase().includes(q) ||
        tx.category.toLowerCase().includes(q) ||
        (tx.clientName ?? "").toLowerCase().includes(q) ||
        (tx.invoiceNumber ?? "").toLowerCase().includes(q) ||
        (tx.founderName ?? "").toLowerCase().includes(q)
      );
    });
  }, [data.transactions, activeTab, categoryFilter, startDate, endDate, search]);

  const totalFounderDue = useMemo(
    () => data.founderEquity.reduce((sum, f) => sum + Math.max(0, f.remainingDue), 0),
    [data.founderEquity]
  );

  async function refreshLedger() {
    const res = await listTransactions();
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setData(res.data);
  }

  async function confirmDelete() {
    if (!deleteId) return;
    setDeleting(true);
    const res = await deleteTransaction(deleteId);
    setDeleting(false);
    setDeleteId(null);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Transaction deleted.");
    await refreshLedger();
  }

  const pager = usePagination(filtered, 20);
  return (
    <div className="space-y-4">
      <PageHeroBanner
        icon={<Wallet className="h-5 w-5" />}
        title="Ledger Transactions"
        description="General accounting ledger recording cash flow, salaries, business expenses, and dynamic founder equity."
        actions={
          <Button
            onClick={() => {
              setEditing(null);
              setSheetOpen(true);
            }}
            className="gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 transition-all h-10 px-4 rounded-xl font-semibold cursor-pointer"
          >
            <Plus className="h-4 w-4 mr-1.5" /> Record Transaction
          </Button>
        }
      />

      {/* Primary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="p-5 flex items-start justify-between">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Total Income
              </p>
              <p className="text-2xl font-bold text-emerald-500">
                {formatCurrency(data.summary.incomeBDT, "BDT")}
              </p>
              {data.summary.incomeUSD > 0 && (
                <p className="text-xs text-muted-foreground">
                  +{formatCurrency(data.summary.incomeUSD, "USD")}
                </p>
              )}
            </div>
            <div className="h-9 w-9 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center border border-emerald-500/20">
              <ArrowUpRight className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="p-5 flex items-start justify-between">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Total Expenses
              </p>
              <p className="text-2xl font-bold text-rose-500">
                {formatCurrency(data.summary.expenseBDT, "BDT")}
              </p>
              {data.summary.expenseUSD > 0 && (
                <p className="text-xs text-muted-foreground">
                  +{formatCurrency(data.summary.expenseUSD, "USD")}
                </p>
              )}
            </div>
            <div className="h-9 w-9 rounded-lg bg-rose-500/10 text-rose-500 flex items-center justify-center border border-rose-500/20">
              <ArrowDownRight className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="p-5 flex items-start justify-between">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Net Cash Balance
              </p>
              <p
                className={`text-2xl font-bold ${
                  data.summary.netBDT >= 0 ? "text-emerald-500" : "text-rose-500"
                }`}
              >
                {formatCurrency(data.summary.netBDT, "BDT")}
              </p>
              {data.summary.netUSD !== 0 && (
                <p className="text-xs text-muted-foreground">
                  {formatCurrency(data.summary.netUSD, "USD")} USD
                </p>
              )}
            </div>
            <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center border border-primary/20">
              <Wallet className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="p-5 flex items-start justify-between">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Founder Equity Due
              </p>
              <p className="text-2xl font-bold text-amber-500">
                {formatCurrency(totalFounderDue, "BDT")}
              </p>
              <p className="text-xs text-muted-foreground">
                Across {data.founderEquity.length} founder account
                {data.founderEquity.length === 1 ? "" : "s"}
              </p>
            </div>
            <div className="h-9 w-9 rounded-lg bg-amber-500/10 text-amber-500 flex items-center justify-center border border-amber-500/20">
              <User className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs + Filters */}
      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as typeof activeTab)}
        className="space-y-4"
      >
        <div className="overflow-x-auto pb-2 -mx-4 px-4 md:mx-0 md:px-0 scrollbar-hide bg-transparent border-none">
          <TabsList className="inline-flex w-auto md:grid md:w-full md:max-w-[750px] md:grid-cols-4 p-1 h-auto bg-card/70 border border-border/60 rounded-2xl shadow-sm backdrop-blur-sm gap-1 whitespace-nowrap">
            <TabsTrigger
              value="all"
              className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
            >
              <FileText className="h-4 w-4" /> All Entries ({data.transactions.length})
            </TabsTrigger>
            <TabsTrigger
              value="INCOME"
              className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
            >
              <ArrowUpRight className="h-4 w-4" /> Income
            </TabsTrigger>
            <TabsTrigger
              value="EXPENSE"
              className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
            >
              <ArrowDownRight className="h-4 w-4" /> Expenses
            </TabsTrigger>
            <TabsTrigger
              value="founders"
              className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
            >
              <User className="h-4 w-4" /> Founders Equity
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Dynamic Founder Equity Cards (shown prominently in Founders Equity tab) */}
        {activeTab === "founders" && data.founderEquity.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.founderEquity.map((f: FounderEquityRow) => (
              <Card
                key={f.founderUserId ?? f.founderName}
                className="group overflow-hidden transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5 bg-card/75 border border-primary/12"
              >
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold flex items-center justify-between">
                    <span className="truncate">{f.founderName}</span>
                    <Badge
                      variant="outline"
                      className="bg-amber-500/10 text-amber-600 border-amber-500/20 text-[10px]"
                    >
                      Founder Equity
                    </Badge>
                  </CardTitle>
                  {f.founderEmail && (
                    <CardDescription className="text-xs truncate">{f.founderEmail}</CardDescription>
                  )}
                </CardHeader>
                <CardContent className="grid grid-cols-3 gap-2 text-xs pt-1">
                  <div>
                    <div className="text-muted-foreground">Invested</div>
                    <div className="font-semibold font-mono">
                      {formatCurrency(f.totalInvested, "BDT")}
                    </div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Repaid</div>
                    <div className="font-semibold font-mono text-emerald-500">
                      {formatCurrency(f.totalRepaid, "BDT")}
                    </div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Remaining</div>
                    <div className="font-bold font-mono text-amber-500">
                      {formatCurrency(f.remainingDue, "BDT")}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Filter Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-center">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search description, category, client, or founder..."
              className="h-10 rounded-xl pl-9 pr-9 bg-card/70 border-border/60 shadow-sm"
            />
            {search && <SearchClearButton onClick={() => setSearch("")} />}
          </div>

          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="cursor-pointer capitalize">
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              {uniqueCategories.map((c) => (
                <SelectItem key={c} value={c} className="capitalize">
                  {c.replace(/_/g, " ")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <FlatDatePicker date={startDate} onChange={setStartDate} placeholder="From date" />
          <div className="flex items-center gap-1.5">
            <FlatDatePicker date={endDate} onChange={setEndDate} placeholder="To date" />
            <ViewModeToggle value={viewMode} onChange={setViewMode} />
            {(startDate || endDate || search || categoryFilter !== "all") && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                onClick={() => {
                  setStartDate("");
                  setEndDate("");
                  setSearch("");
                  setCategoryFilter("all");
                }}
                className="shrink-0 cursor-pointer"
                title="Clear filters"
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>

        <TabsContent value={activeTab} className="outline-none space-y-3">
          {filtered.length === 0 ? (
            <Card className="bg-card/75 border-primary/12 shadow-sm">
              <CardContent className="py-14 text-center text-sm text-muted-foreground">
                No transactions match your current filter.
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Desktop Table */}
              <Card
                className={
                  viewMode === "list"
                    ? "hidden md:block bg-card/75 border-primary/12 shadow-sm overflow-hidden"
                    : "hidden"
                }
              >
                <Table>
                  <TableHeader className="bg-muted/30">
                    <TableRow className="hover:bg-muted/30">
                      <TableHead className="text-[10px] font-semibold uppercase tracking-wider">
                        Date
                      </TableHead>
                      <TableHead className="text-[10px] font-semibold uppercase tracking-wider">
                        Type
                      </TableHead>
                      <TableHead className="text-[10px] font-semibold uppercase tracking-wider">
                        Category &amp; Description
                      </TableHead>
                      <TableHead className="text-[10px] font-semibold uppercase tracking-wider">
                        Reference Link
                      </TableHead>
                      <TableHead className="text-right text-[10px] font-semibold uppercase tracking-wider">
                        Amount
                      </TableHead>
                      <TableHead className="text-right text-[10px] font-semibold uppercase tracking-wider">
                        Actions
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pager.pageItems.map((tx) => (
                      <TableRow key={tx.id} className="hover:bg-muted/20 transition-colors">
                        <TableCell className="text-xs whitespace-nowrap">
                          {formatDate(tx.date)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={`text-[10px] capitalize ${typeBadgeStyle(tx.type)}`}
                          >
                            {typeLabel(tx.type)}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-md">
                          <div className="font-medium text-sm capitalize">
                            {tx.category.replace(/_/g, " ")}
                          </div>
                          {tx.description && (
                            <div className="text-xs text-muted-foreground truncate">
                              {tx.description}
                            </div>
                          )}
                          {tx.founderName && (
                            <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">
                              Founder: {tx.founderName}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          <div className="space-y-0.5">
                            {tx.clientName && (
                              <span className="flex items-center gap-1">
                                <User className="h-3 w-3 shrink-0" /> {tx.clientName}
                              </span>
                            )}
                            {tx.invoiceNumber && (
                              <span className="flex items-center gap-1 font-mono text-[11px]">
                                <FileText className="h-3 w-3 shrink-0" /> {tx.invoiceNumber}
                              </span>
                            )}
                            {tx.employeeName && (
                              <span className="flex items-center gap-1">
                                <User className="h-3 w-3 shrink-0" /> Salary: {tx.employeeName}
                              </span>
                            )}
                            {!tx.founderName &&
                              !tx.clientName &&
                              !tx.invoiceNumber &&
                              !tx.employeeName &&
                              "—"}
                          </div>
                        </TableCell>
                        <TableCell
                          className={`text-right font-bold font-mono text-sm whitespace-nowrap ${
                            tx.type === "INCOME"
                              ? "text-emerald-500"
                              : tx.type === "EXPENSE"
                                ? "text-rose-500"
                                : "text-foreground"
                          }`}
                        >
                          {tx.type === "EXPENSE" ? "-" : tx.type === "INCOME" ? "+" : ""}{" "}
                          {formatCurrency(tx.amount, tx.currency)}
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <div className="flex justify-end gap-1">
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => {
                                setEditing(tx);
                                setSheetOpen(true);
                              }}
                              className="h-8 w-8 cursor-pointer"
                              aria-label="Edit transaction"
                            >
                              <Edit className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => setDeleteId(tx.id)}
                              className="h-8 w-8 text-destructive hover:bg-destructive/10 cursor-pointer"
                              aria-label="Delete transaction"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>

              {/* Mobile Stacked Cards / Desktop Grid */}
              <div
                className={
                  viewMode === "card"
                    ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5"
                    : "grid grid-cols-1 gap-3 md:hidden"
                }
              >
                {pager.pageItems.map((tx) => (
                  <Card
                    key={tx.id}
                    className="group overflow-hidden transition-all duration-300 bg-card/75 border border-primary/12"
                  >
                    <CardContent className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-sm capitalize">
                            {tx.category.replace(/_/g, " ")}
                          </div>
                          <div className="text-xs text-muted-foreground">{formatDate(tx.date)}</div>
                        </div>
                        <div className="text-right">
                          <div
                            className={`font-bold text-sm ${
                              tx.type === "INCOME"
                                ? "text-emerald-500"
                                : tx.type === "EXPENSE"
                                  ? "text-rose-500"
                                  : "text-amber-500"
                            }`}
                          >
                            {tx.type === "EXPENSE" ? "-" : "+"}
                            {formatCurrency(tx.amount, tx.currency)}
                          </div>
                          <Badge
                            variant="outline"
                            className={`text-[10px] mt-0.5 ${typeBadgeStyle(tx.type)}`}
                          >
                            {typeLabel(tx.type)}
                          </Badge>
                        </div>
                      </div>
                      {tx.description && (
                        <p className="text-xs text-muted-foreground">{tx.description}</p>
                      )}
                      <div className="flex items-center justify-between pt-2 border-t border-border/40 text-xs text-muted-foreground">
                        <span className="truncate">
                          {tx.founderName || tx.clientName || tx.employeeName || "General Ledger"}
                        </span>
                        <div className="flex gap-1 shrink-0">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setEditing(tx);
                              setSheetOpen(true);
                            }}
                            className="h-7 px-2 cursor-pointer"
                          >
                            <Edit className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setDeleteId(tx.id)}
                            className="h-7 px-2 text-destructive cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </>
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
        </TabsContent>
      </Tabs>

      <TransactionFormSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        editing={editing}
        allTransactions={data.transactions}
        clients={clients}
        invoices={invoices}
        employees={employees}
        founders={founders}
        onSaved={refreshLedger}
      />

      <AlertDialog open={Boolean(deleteId)} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent className="p-5 space-y-3">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Transaction Entry?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the ledger record and recalculates P&amp;L and founder equity balances.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer"
            >
              {deleting && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
