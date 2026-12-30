export type PackageDateLike = Date | string | number | { toDate: () => Date } | null | undefined;

export type TreatmentPackageLike = {
  clientId: string;
  totalSessions: number;
  usedSessions?: number | null;
  remainingSessions?: number | null;
  price?: number | null;
  expiresAt?: PackageDateLike;
};

export type TreatmentPackageStatus = "active" | "expiring" | "exhausted" | "expired";

export function packageDate(value: PackageDateLike): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === "object" && "toDate" in value) {
    const date = value.toDate();
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function startOfDay(date: Date) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export function packageRemainingSessions(item: TreatmentPackageLike) {
  const total = Math.max(0, Math.floor(item.totalSessions || 0));
  if (typeof item.remainingSessions === "number") {
    return Math.max(0, Math.min(total, Math.floor(item.remainingSessions)));
  }
  const used = Math.max(0, Math.floor(item.usedSessions || 0));
  return Math.max(0, total - used);
}

export function packageUsedSessions(item: TreatmentPackageLike) {
  const total = Math.max(0, Math.floor(item.totalSessions || 0));
  return Math.max(0, total - packageRemainingSessions(item));
}

export function packageStatus(item: TreatmentPackageLike, now = new Date()): TreatmentPackageStatus {
  if (packageRemainingSessions(item) <= 0) return "exhausted";
  const expiresAt = packageDate(item.expiresAt);
  if (!expiresAt) return "active";
  const today = startOfDay(now).getTime();
  const expiryDay = startOfDay(expiresAt).getTime();
  if (expiryDay < today) return "expired";
  const days = Math.round((expiryDay - today) / 86_400_000);
  return days <= 14 ? "expiring" : "active";
}

export function packageResidualValue(item: TreatmentPackageLike) {
  const total = Math.max(0, Math.floor(item.totalSessions || 0));
  if (!total) return 0;
  return Math.round(((item.price || 0) * packageRemainingSessions(item)) / total * 100) / 100;
}

export function isPackageEligibleForClient(
  item: TreatmentPackageLike,
  clientId: string,
  appointmentDate = new Date()
) {
  if (!clientId || item.clientId !== clientId) return false;
  const status = packageStatus(item, appointmentDate);
  return status === "active" || status === "expiring";
}

export function planPackageSessionDeduction(
  item: TreatmentPackageLike,
  clientId: string,
  appointmentDate = new Date()
) {
  if (item.clientId !== clientId) {
    throw new Error("Il pacchetto selezionato appartiene a un'altra cliente.");
  }
  const remainingBefore = packageRemainingSessions(item);
  if (remainingBefore <= 0) throw new Error("Pacchetto esaurito: nessuna seduta residua.");
  const expiresAt = packageDate(item.expiresAt);
  if (expiresAt && startOfDay(expiresAt).getTime() < startOfDay(appointmentDate).getTime()) {
    throw new Error("Pacchetto scaduto: rinnova o scollega il pacchetto prima di completare.");
  }
  const total = Math.max(0, Math.floor(item.totalSessions || 0));
  const remainingAfter = remainingBefore - 1;
  return {
    totalSessions: total,
    usedSessions: total - remainingAfter,
    remainingBefore,
    remainingAfter
  };
}

export function packageNeedsAttention(item: TreatmentPackageLike, now = new Date()) {
  const status = packageStatus(item, now);
  const remaining = packageRemainingSessions(item);
  return status === "expired" || status === "expiring" || (remaining > 0 && remaining <= 2);
}

export function summarizeTreatmentPackages<T extends TreatmentPackageLike>(items: T[], now = new Date()) {
  return {
    total: items.length,
    active: items.filter((item) => ["active", "expiring"].includes(packageStatus(item, now))).length,
    remainingSessions: items.reduce((sum, item) => sum + packageRemainingSessions(item), 0),
    residualValue: Math.round(items.reduce((sum, item) => sum + packageResidualValue(item), 0) * 100) / 100,
    attention: items.filter((item) => packageNeedsAttention(item, now))
  };
}
