"use client";

import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import { SubpageHeader } from "@/components/layout/SubpageHeader";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorMessage } from "@/components/ui/ErrorMessage";
import { FormField } from "@/components/ui/FormField";
import { SecondaryButton } from "@/components/ui/SecondaryButton";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { routes } from "@/lib/constants/routes";
import { db } from "@/lib/firebase/client";
import { productsPath, suppliersPath } from "@/lib/firebase/paths";
import { buildReorderGroups, reorderCsv } from "@/lib/magazzino/inventory";
import type { MagazzinoProductDocument, SupplierDocument } from "@/types/firestore";

type ProductItem = MagazzinoProductDocument & { id: string };
type SupplierItem = SupplierDocument & { id: string };

function money(value: number) {
  return new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(value);
}

export function ReorderList() {
  const { user } = useAuth();
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierItem[]>([]);
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    const unsubscribers = [
      onSnapshot(
        query(collection(db, productsPath(user.uid)), orderBy("name", "asc")),
        (snapshot) => {
          setProducts(snapshot.docs.map((item) => ({ id: item.id, ...(item.data() as MagazzinoProductDocument) })));
          setIsLoading(false);
        },
        (snapshotError) => {
          console.error("Reorder products subscription failed", snapshotError);
          setError("Non siamo riusciti a caricare i prodotti da ordinare.");
          setIsLoading(false);
        }
      ),
      onSnapshot(
        query(collection(db, suppliersPath(user.uid)), orderBy("name", "asc")),
        (snapshot) => setSuppliers(snapshot.docs.map((item) => ({ id: item.id, ...(item.data() as SupplierDocument) }))),
        (snapshotError) => console.error("Reorder suppliers subscription failed", snapshotError)
      )
    ];
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [user]);

  const groups = useMemo(() => {
    const parsedOverrides = Object.fromEntries(
      Object.entries(overrides).flatMap(([id, value]) => {
        const parsed = Number(value);
        return Number.isFinite(parsed) && parsed >= 0 ? [[id, parsed]] : [];
      })
    );
    return buildReorderGroups(
      products.map((product) => ({ ...product, supplierName: product.supplierNameSnapshot ?? null })),
      suppliers,
      user?.displayName || "Beauty&Souls",
      parsedOverrides
    );
  }, [overrides, products, suppliers, user?.displayName]);

  function exportCsv() {
    const url = URL.createObjectURL(new Blob([reorderCsv(groups)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "beautysouls-ordini.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <SubpageHeader title="Da ordinare" subtitle="Quantità consigliate fino all’obiettivo, raggruppate per fornitore." backHref={routes.studioMagazzino} />
      {error ? <ErrorMessage message={error} /> : null}
      {groups.length ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-semibold">Totale stimato {money(groups.reduce((sum, group) => sum + group.estimatedTotal, 0))}</p>
          <SecondaryButton type="button" onClick={exportCsv}>Export ordini CSV</SecondaryButton>
        </div>
      ) : null}
      {isLoading ? (
        <div className="space-y-3"><Skeleton className="h-32" /><Skeleton className="h-32" /></div>
      ) : groups.length === 0 ? (
        <EmptyState title="Nessun prodotto da ordinare" description="Tutti i prodotti sono sopra la soglia minima impostata." />
      ) : (
        <div className="space-y-4">
          {groups.map((group) => {
            const whatsappDigits = group.supplier.whatsapp?.replace(/\D/g, "") ?? "";
            const whatsapp = whatsappDigits
              ? `https://wa.me/${whatsappDigits.startsWith("39") ? whatsappDigits : `39${whatsappDigits}`}?text=${encodeURIComponent(group.message)}`
              : null;
            const email = group.supplier.email
              ? `mailto:${group.supplier.email}?subject=${encodeURIComponent("Ordine Beauty&Souls")}&body=${encodeURIComponent(group.message)}`
              : null;
            return (
              <Card key={group.supplier.id} className="space-y-4 p-4">
                <div className="flex flex-wrap justify-between gap-2">
                  <h2 className="text-lg font-bold">{group.supplier.name}</h2>
                  <strong>{money(group.estimatedTotal)}</strong>
                </div>
                <div className="space-y-3">
                  {group.lines.map((line) => (
                    <div key={line.product.id} className="grid items-end gap-3 sm:grid-cols-[1fr_160px]">
                      <div>
                        <p className="font-semibold">{line.product.name}</p>
                        <p className="text-sm text-beauty-muted">
                          Giacenza {line.product.quantity} · soglia {line.product.minimumQuantity} · obiettivo {line.product.targetQuantity ?? "—"} · totale {money(line.estimatedCost)}
                        </p>
                      </div>
                      <FormField
                        label={`Quantità ${line.product.unit ?? "pz"}`}
                        type="number"
                        min="0"
                        step="1"
                        value={overrides[line.product.id] ?? String(line.suggestedQuantity)}
                        onChange={(event) => setOverrides({ ...overrides, [line.product.id]: event.target.value })}
                      />
                    </div>
                  ))}
                </div>
                <pre className="whitespace-pre-wrap rounded-beauty bg-beauty-card p-3 text-sm">{group.message}</pre>
                <div className="flex flex-wrap gap-2">
                  {whatsapp ? <a href={whatsapp} target="_blank" rel="noreferrer"><SecondaryButton type="button">Invia ordine WhatsApp</SecondaryButton></a> : null}
                  {email ? <a href={email}><SecondaryButton type="button">Invia ordine email</SecondaryButton></a> : null}
                  {!whatsapp && !email ? <p className="text-sm text-beauty-muted">Aggiungi WhatsApp o email al fornitore per inviare l’ordine.</p> : null}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
