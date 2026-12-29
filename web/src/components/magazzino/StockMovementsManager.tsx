"use client";

import {
  Timestamp,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp
} from "firebase/firestore";
import { ArrowDownCircle, ArrowUpCircle, Plus, RefreshCcw } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { SubpageHeader } from "@/components/layout/SubpageHeader";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorMessage } from "@/components/ui/ErrorMessage";
import { FormField } from "@/components/ui/FormField";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { Skeleton } from "@/components/ui/Skeleton";
import { SuccessMessage } from "@/components/ui/SuccessMessage";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { routes } from "@/lib/constants/routes";
import { db } from "@/lib/firebase/client";
import { productsPath, stockMovementsPath } from "@/lib/firebase/paths";
import { inventoryMovementLabels } from "@/lib/magazzino/inventory";
import { calculateStockAfterMovement, stockMovementLabel } from "@/lib/magazzino/stock-movements";
import type {
  MagazzinoProductDocument,
  StockMovementDocument,
  StockMovementType
} from "@/types/firestore";

type ProductItem = MagazzinoProductDocument & { id: string };
type MovementItem = StockMovementDocument & { id: string };

function movementIcon(type: StockMovementType) {
  if (type === "carico" || type === "carico_fornitore") return ArrowUpCircle;
  if (type !== "correzione" && type !== "correzione_inventario") return ArrowDownCircle;
  return RefreshCcw;
}

export function StockMovementsManager() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [movements, setMovements] = useState<MovementItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [productId, setProductId] = useState("");
  const [type, setType] = useState<StockMovementType>("carico_fornitore");
  const [quantity, setQuantity] = useState("1");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!user) {
      setProducts([]);
      setMovements([]);
      setIsLoading(false);
      return;
    }

    const unsubscribers = [
      onSnapshot(
        query(collection(db, productsPath(user.uid)), orderBy("name", "asc")),
        (snapshot) => {
          setProducts(
            snapshot.docs.map((productDoc) => ({
              id: productDoc.id,
              ...(productDoc.data() as MagazzinoProductDocument)
            }))
          );
        },
        (snapshotError) => {
          console.error("Products subscription failed", snapshotError);
          setError("Non siamo riusciti a caricare i prodotti.");
        }
      ),
      onSnapshot(
        query(collection(db, stockMovementsPath(user.uid)), orderBy("date", "desc")),
        (snapshot) => {
          setMovements(
            snapshot.docs.map((movementDoc) => ({
              id: movementDoc.id,
              ...(movementDoc.data() as StockMovementDocument)
            }))
          );
          setIsLoading(false);
        },
        (snapshotError) => {
          console.error("Stock movements subscription failed", snapshotError);
          setError("Non siamo riusciti a caricare i movimenti.");
          setIsLoading(false);
        }
      )
    ];

    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [user]);

  const selectedProduct = useMemo(
    () => products.find((product) => product.id === productId),
    [productId, products]
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !selectedProduct) {
      setError("Seleziona un prodotto.");
      return;
    }

    const parsedQuantity = Number(quantity);
    setIsSubmitting(true);
    setError("");
    setSuccess("");

    try {
      const productRef = doc(db, productsPath(user.uid), selectedProduct.id);
      const movementRef = doc(collection(db, stockMovementsPath(user.uid)));

      await runTransaction(db, async (transaction) => {
        const productSnapshot = await transaction.get(productRef);
        if (!productSnapshot.exists()) {
          throw new Error("Prodotto non trovato.");
        }

        const product = productSnapshot.data() as MagazzinoProductDocument;
        const nextQuantity = calculateStockAfterMovement(product.quantity || 0, type, parsedQuantity);

        transaction.update(productRef, {
          quantity: nextQuantity,
          updatedAt: serverTimestamp()
        });
        transaction.set(movementRef, {
          ownerId: user.uid,
          syncId: movementRef.id,
          type,
          date: Timestamp.now(),
          productId: selectedProduct.id,
          productNameSnapshot: product.name,
          quantity: parsedQuantity,
          quantityBefore: product.quantity || 0,
          quantityAfter: nextQuantity,
          unit: product.unit ?? "pz",
          reason: notes.trim() || stockMovementLabel(type),
          referenceId: null,
          operatorName: user.displayName || null,
          notes: notes.trim() || null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      });

      setSuccess("Movimento registrato e quantità aggiornata.");
      showToast("Movimento di magazzino registrato.");
      setQuantity("1");
      setNotes("");
    } catch (saveError) {
      console.error("Stock movement save failed", saveError);
      const message =
        saveError instanceof Error && saveError.message
          ? saveError.message
          : "Non siamo riusciti a registrare il movimento.";
      setError(message);
      showToast("Movimento non registrato.", "error");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <SubpageHeader
        title="Movimenti"
        subtitle="Carichi fornitore, consumi, inventario, rotture, scadenze e resi."
        backHref={routes.studioMagazzino}
      />

      <Card className="space-y-4">
        <div>
          <h2 className="text-[18px] font-bold text-beauty-text">Nuovo movimento</h2>
          <p className="mt-1 text-[13px] text-beauty-muted">
            Per la correzione inventario inserisci la nuova quantità totale contata.
          </p>
        </div>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="grid gap-4 md:grid-cols-3">
            <label className="block space-y-2 text-[15px] font-medium">
              <span>Prodotto</span>
              <select
                className="h-11 w-full rounded-beauty border border-beauty-border bg-beauty-card px-3 text-beauty-text outline-none"
                value={productId}
                onChange={(event) => setProductId(event.target.value)}
                required
              >
                <option value="">Seleziona prodotto</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name} · quantità {product.quantity}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-2 text-[15px] font-medium">
              <span>Tipo</span>
              <select
                className="h-11 w-full rounded-beauty border border-beauty-border bg-beauty-card px-3 text-beauty-text outline-none"
                value={type}
                onChange={(event) => setType(event.target.value as StockMovementType)}
              >
                {Object.entries(inventoryMovementLabels).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </label>
            <FormField
              label={type === "correzione_inventario" ? "Nuova quantità contata" : "Quantità"}
              name="quantity"
              type="number"
              min={type === "correzione_inventario" ? 0 : 0.01}
              step="0.01"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              required
            />
          </div>
          <FormField
            label="Motivo / riferimento"
            name="notes"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Es. consegna fornitore, rottura in cabina, inventario mensile"
          />
          {products.length === 0 && !isLoading ? (
            <p className="text-[13px] text-beauty-muted">Aggiungi prima un prodotto per registrare movimenti.</p>
          ) : null}
          {error ? <ErrorMessage message={error} /> : null}
          {success ? <SuccessMessage message={success} /> : null}
          <PrimaryButton type="submit" disabled={isSubmitting || products.length === 0}>
            <Plus className="size-5" aria-hidden="true" />
            {isSubmitting ? "Registrazione..." : "Registra movimento"}
          </PrimaryButton>
        </form>
      </Card>

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      ) : movements.length === 0 ? (
        <EmptyState
          title="Nessun movimento"
          description="La cronologia dei carichi, scarichi e correzioni apparirà qui."
        />
      ) : (
        <div className="space-y-3">
          {movements.map((movement) => {
            const Icon = movementIcon(movement.type);
            return (
              <Card key={movement.id} className="flex items-center gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-beauty-primary/12 text-beauty-primary">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-bold text-beauty-text">{movement.productNameSnapshot}</p>
                  <p className="text-[13px] text-beauty-muted">
                    {stockMovementLabel(movement.type)} · quantità {movement.quantity} {movement.unit ?? ""}
                    {movement.quantityBefore !== null && movement.quantityBefore !== undefined && movement.quantityAfter !== null && movement.quantityAfter !== undefined ? ` · ${movement.quantityBefore} → ${movement.quantityAfter}` : ""}
                    {movement.reason || movement.notes ? ` · ${movement.reason || movement.notes}` : ""}
                    {movement.referenceId ? ` · riferimento ${movement.referenceId}` : ""}
                  </p>
                </div>
                <p className="shrink-0 text-[12px] text-beauty-subtle">
                  {movement.date.toDate().toLocaleDateString("it-IT")}
                </p>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
