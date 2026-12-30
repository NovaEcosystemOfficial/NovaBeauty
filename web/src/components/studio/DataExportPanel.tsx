"use client";

import { collection, getDocs } from "firebase/firestore";
import { Download, FileSpreadsheet, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { ErrorMessage } from "@/components/ui/ErrorMessage";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { SecondaryButton } from "@/components/ui/SecondaryButton";
import { SuccessMessage } from "@/components/ui/SuccessMessage";
import { useAuth } from "@/contexts/AuthContext";
import { db } from "@/lib/firebase/client";
import {
  appointmentsPath,
  clientsPath,
  productsPath,
  servicesPath,
  stockMovementsPath,
  suppliersPath,
  treatmentPackagesPath
} from "@/lib/firebase/paths";
import { buildBackupPayload, recordsToCsv } from "@/lib/export/data-export";

type ExportCollection = {
  key: string;
  path: (userId: string) => string;
};

const exportCollections: ExportCollection[] = [
  { key: "clients", path: clientsPath },
  { key: "services", path: servicesPath },
  { key: "appointments", path: appointmentsPath },
  { key: "products", path: productsPath },
  { key: "suppliers", path: suppliersPath },
  { key: "stockMovements", path: stockMovementsPath },
  { key: "treatmentPackages", path: treatmentPackagesPath }
];

function downloadFile(fileName: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

export function DataExportPanel() {
  const { user } = useAuth();
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadCollections(): Promise<Record<string, Record<string, unknown>[]>> {
    if (!user) {
      throw new Error("Sessione non valida. Accedi di nuovo.");
    }

    const entries = await Promise.all(
      exportCollections.map(async (item) => {
        const snapshot = await getDocs(collection(db, item.path(user.uid)));
        return [
          item.key,
          snapshot.docs.map((document) => ({ id: document.id, ...document.data() }))
        ] as const;
      })
    );
    return Object.fromEntries(entries);
  }

  async function exportBackup() {
    setIsExporting(true);
    setError("");
    setSuccess("");
    try {
      const collections = await loadCollections();
      const payload = buildBackupPayload(collections);
      downloadFile(
        `beautysouls-backup-${new Date().toISOString().slice(0, 10)}.json`,
        JSON.stringify(payload, null, 2),
        "application/json"
      );
      setSuccess("Backup JSON scaricato.");
    } catch (exportError) {
      console.error("Backup export failed", exportError);
      setError("Non siamo riusciti a esportare il backup.");
    } finally {
      setIsExporting(false);
    }
  }

  async function exportCsv(collectionKey: "clients" | "appointments") {
    setIsExporting(true);
    setError("");
    setSuccess("");
    try {
      const collections = await loadCollections();
      const csv = recordsToCsv(collections[collectionKey]);
      downloadFile(
        `beautysouls-${collectionKey}-${new Date().toISOString().slice(0, 10)}.csv`,
        `\uFEFF${csv}`,
        "text/csv;charset=utf-8"
      );
      setSuccess(collectionKey === "clients" ? "CSV clienti scaricato." : "CSV appuntamenti scaricato.");
    } catch (exportError) {
      console.error("CSV export failed", exportError);
      setError("Non siamo riusciti a esportare il CSV.");
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <Card className="space-y-4">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-beauty-mint/15 text-beauty-mint">
          <ShieldCheck className="size-5" aria-hidden="true" />
        </span>
        <div>
          <h3 className="text-[16px] font-bold text-beauty-text">Backup ed esportazione</h3>
          <p className="mt-1 text-[13px] leading-5 text-beauty-muted">
            Scarica i dati della tua attività. Il backup JSON include clienti, servizi, appuntamenti,
            prodotti, fornitori e movimenti. Le fotografie del diario restano su Firebase Storage e non
            sono incluse nel file.
          </p>
        </div>
      </div>
      {error ? <ErrorMessage message={error} /> : null}
      {success ? <SuccessMessage message={success} /> : null}
      <div className="flex flex-wrap gap-2">
        <PrimaryButton type="button" disabled={isExporting} onClick={() => void exportBackup()}>
          <Download className="size-5" aria-hidden="true" />
          {isExporting ? "Esportazione..." : "Backup JSON"}
        </PrimaryButton>
        <SecondaryButton type="button" disabled={isExporting} onClick={() => void exportCsv("clients")}>
          <FileSpreadsheet className="size-5" aria-hidden="true" />
          CSV clienti
        </SecondaryButton>
        <SecondaryButton type="button" disabled={isExporting} onClick={() => void exportCsv("appointments")}>
          <FileSpreadsheet className="size-5" aria-hidden="true" />
          CSV appuntamenti
        </SecondaryButton>
      </div>
    </Card>
  );
}
