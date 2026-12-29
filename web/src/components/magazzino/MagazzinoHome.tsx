"use client";

import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import { SubpageHeader } from "@/components/layout/SubpageHeader";
import { StudioHubCard } from "@/components/studio/StudioHubCard";
import { useAuth } from "@/contexts/AuthContext";
import { magazzinoHubSections } from "@/lib/constants/magazzino-hub";
import { routes } from "@/lib/constants/routes";
import { db } from "@/lib/firebase/client";
import { productsPath } from "@/lib/firebase/paths";
import { inventoryValue, productAlerts } from "@/lib/magazzino/inventory";
import { isBelowMinimum } from "@/lib/utils/stock-status";
import type { MagazzinoProductDocument } from "@/types/firestore";

export function MagazzinoHome() {
  const { user } = useAuth();
  const [reorderCount, setReorderCount] = useState(0);
  const [alertCount, setAlertCount] = useState(0);
  const [stockValue, setStockValue] = useState(0);

  useEffect(() => {
    if (!user) {
      return;
    }

    const productsQuery = query(collection(db, productsPath(user.uid)), orderBy("name", "asc"));
    const unsubscribe = onSnapshot(productsQuery, (snapshot) => {
      const products = snapshot.docs.map((productDoc) => ({
        id: productDoc.id,
        ...(productDoc.data() as MagazzinoProductDocument)
      }));
      setReorderCount(products.filter((product) => isBelowMinimum(product.quantity ?? 0, product.minimumQuantity ?? 0)).length);
      setAlertCount(products.reduce((sum, product) => sum + productAlerts(product).length, 0));
      setStockValue(inventoryValue(products));
    });

    return unsubscribe;
  }, [user]);

  const sections = useMemo(
    () =>
      magazzinoHubSections.map((section) => ({
        ...section,
        badgeCount: section.id === "da-ordinare" ? reorderCount : 0
      })),
    [reorderCount]
  );

  return (
    <div className="space-y-5">
      <SubpageHeader
        title="Magazzino"
        subtitle="Gestisci prodotti, fornitori, scorte e movimenti del centro."
        backHref={routes.studio}
      />

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-beauty-lg border border-beauty-border bg-beauty-surface p-4">
          <p className="text-sm text-beauty-muted">Valore magazzino</p>
          <p className="mt-1 text-2xl font-bold">{new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(stockValue)}</p>
        </div>
        <div className="rounded-beauty-lg border border-beauty-border bg-beauty-surface p-4">
          <p className="text-sm text-beauty-muted">Alert scorte/scadenze</p>
          <p className="mt-1 text-2xl font-bold">{alertCount}</p>
        </div>
      </div>
      <div className="grid gap-3">
        {sections.map((section) => (
          <StudioHubCard
            key={section.id}
            title={section.title}
            subtitle={section.description}
            href={section.href}
            icon={section.icon}
            tone={section.tone}
            badgeCount={section.badgeCount}
          />
        ))}
      </div>
    </div>
  );
}
