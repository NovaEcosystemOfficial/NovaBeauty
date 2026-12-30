type TimestampLike = { toDate: () => Date };

function isTimestampLike(value: unknown): value is TimestampLike {
  return (
    typeof value === "object" &&
    value !== null &&
    "toDate" in value &&
    typeof (value as TimestampLike).toDate === "function"
  );
}

export function serializeForExport(value: unknown): unknown {
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (isTimestampLike(value)) {
    return value.toDate().toISOString();
  }
  if (Array.isArray(value)) {
    return value.map(serializeForExport);
  }
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, entryValue]) => entryValue !== undefined)
        .map(([key, entryValue]) => [key, serializeForExport(entryValue)])
    );
  }
  return value;
}

export function buildBackupPayload(
  collections: Record<string, unknown[]>,
  exportedAt = new Date()
): { app: string; version: number; exportedAt: string; collections: Record<string, unknown> } {
  return {
    app: "Beauty&Souls",
    version: 1,
    exportedAt: exportedAt.toISOString(),
    collections: Object.fromEntries(
      Object.entries(collections).map(([name, records]) => [name, serializeForExport(records)])
    )
  };
}

function csvCell(value: unknown): string {
  const serialized = serializeForExport(value);
  const text =
    serialized === null || serialized === undefined
      ? ""
      : typeof serialized === "object"
        ? JSON.stringify(serialized)
        : String(serialized);
  return `"${text.replaceAll('"', '""')}"`;
}

export function recordsToCsv(records: Record<string, unknown>[]): string {
  if (records.length === 0) {
    return "";
  }

  const headers = [...new Set(records.flatMap((record) => Object.keys(record)))];
  const rows = records.map((record) => headers.map((header) => csvCell(record[header])).join(";"));
  return [headers.map(csvCell).join(";"), ...rows].join("\n");
}
