import { NextRequest, NextResponse } from "next/server";
import type { LicenseStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hashSha256 } from "@/lib/billing/helpers";
import { evaluateServiceLicenseState } from "@/lib/billing/license-engine";

function extractLicenseKey(req: NextRequest): string | null {
  const authHeader = req.headers.get("authorization");
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token.length > 0) return token;
  }

  const headerKey = req.headers.get("x-license-key")?.trim();
  if (headerKey && headerKey.length > 0) {
    return headerKey;
  }

  return null;
}

function extractClientIp(req: NextRequest): string | null {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  return realIp ? realIp.slice(0, 64) : null;
}

function normalizeDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/:\d+$/, "");
}

function resolveCacheTtl(status: LicenseStatus): number {
  switch (status) {
    case "ACTIVE":
      return 7200;
    case "WARNING":
      return 3600;
    case "GRACE":
    case "SUSPENDED":
      return 900;
  }
}

function resolveStatusMessage(params: {
  status: LicenseStatus;
  customLockMessage: string | null;
  earliestDueDate: string | null;
  dueAmount: number;
  currency: string;
}): string | null {
  if (params.status === "SUSPENDED") {
    return (
      params.customLockMessage ||
      "Service temporarily suspended due to an overdue invoice. Please clear your pending balance to restore immediate access."
    );
  }
  if (params.status === "GRACE") {
    return `Payment overdue (${params.currency} ${params.dueAmount.toFixed(2)}). Service is currently in grace period and will lock soon unless settled.`;
  }
  if (params.status === "WARNING" && params.earliestDueDate) {
    return `Invoice due on ${params.earliestDueDate} (${params.currency} ${params.dueAmount.toFixed(2)}).`;
  }
  return null;
}

export async function GET(req: NextRequest) {
  try {
    const rawKey = extractLicenseKey(req);
    if (!rawKey) {
      return NextResponse.json(
        { valid: false, error: "Missing license key" },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const licenseKeyHash = hashSha256(rawKey);
    const instance = await prisma.softwareInstance.findUnique({
      where: { licenseKeyHash },
      select: {
        id: true,
        serviceId: true,
        appName: true,
        appDomain: true,
        customLockMessage: true,
      },
    });

    if (!instance) {
      return NextResponse.json(
        { valid: false, error: "Invalid license key" },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const reportedDomainRaw = req.headers.get("x-app-domain");
    const reportedVersion = req.headers.get("x-app-version")?.trim().slice(0, 32) || null;
    const pingIp = extractClientIp(req);

    let domainMismatch = false;
    if (reportedDomainRaw && reportedDomainRaw.trim().length > 0) {
      const normalizedReported = normalizeDomain(reportedDomainRaw);
      const normalizedRegistered = normalizeDomain(instance.appDomain);
      if (normalizedReported !== normalizedRegistered) {
        domainMismatch = true;
        console.warn(
          `[license-status] Domain mismatch for instance ${instance.id}: expected "${normalizedRegistered}", got "${normalizedReported}"`
        );
      }
    }

    const evaluation = await evaluateServiceLicenseState(instance.serviceId);
    if (!evaluation) {
      return NextResponse.json(
        { valid: false, error: "Associated service not found" },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    // Non-blocking heartbeat telemetry update so ping metadata never delays response
    void prisma.softwareInstance
      .update({
        where: { id: instance.id },
        data: {
          lastPingAt: new Date(),
          ...(pingIp ? { lastPingIp: pingIp } : {}),
          ...(reportedVersion ? { appVersion: reportedVersion } : {}),
        },
      })
      .catch((pingErr: unknown) => {
        console.warn(`[license-status] Heartbeat update failed for ${instance.id}:`, pingErr);
      });

    const cacheTtlSeconds = resolveCacheTtl(evaluation.status);
    const message = resolveStatusMessage({
      status: evaluation.status,
      customLockMessage: evaluation.customLockMessage,
      earliestDueDate: evaluation.earliestDueDate,
      dueAmount: evaluation.dueAmount,
      currency: evaluation.currency,
    });

    return NextResponse.json(
      {
        valid: true,
        status: evaluation.status,
        locked: evaluation.locked,
        appName: evaluation.appName ?? instance.appName,
        serviceName: evaluation.serviceName,
        dueAmount: evaluation.dueAmount,
        currency: evaluation.currency,
        overdueCount: evaluation.overdueCount,
        earliestDueDate: evaluation.earliestDueDate,
        overrideUntil: evaluation.overrideUntil,
        message,
        ...(domainMismatch ? { domainMismatch: true } : {}),
        cacheTtlSeconds,
        checkedAt: new Date().toISOString(),
      },
      {
        status: 200,
        headers: {
          "Cache-Control": `private, max-age=${Math.min(cacheTtlSeconds, 300)}`,
        },
      }
    );
  } catch (err: unknown) {
    console.error("GET /api/v1/license/status error:", err);
    return NextResponse.json(
      { valid: false, error: "License verification failed" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
