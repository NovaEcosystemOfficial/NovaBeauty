"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import {
  applyDemoInventoryCount,
  applyDemoStockMovement,
  demoProductToInventory,
  demoSupplierToInventory,
  type DemoProduct,
  type DemoState,
  type DemoSupplier
} from "@/lib/demo/demo-data";
import {
  buildReorderGroups,
  inventoryCsv,
  inventoryMovementLabels,
  inventoryValue,
  parseProductsCsv,
  productAlerts,
  reorderCsv,
  serviceMargin,
  type InventoryMovementKind,
  type ParsedProductCsv
} from "@/lib/magazzino/inventory";

const inputClass =
  "min-h-12 w-full rounded-[14px] border border-beauty-border bg-beauty-surface px-4 py-3 text-base text-beauty-text outline-none transition focus:border-beauty-primary focus:ring-2 focus:ring-beauty-ring/50";
const cardClass = "rounded-beauty-lg border border-beauty-border bg-beauty-surface p-5 shadow-beauty-soft";
const primaryButton =
  "inline-flex min-h-12 items-center justify-center rounded-[15px] bg-beauty-primary px-5 py-3 font-semibold text-white shadow-beauty-soft focus:outline-none focus:ring-2 focus:ring-beauty-ring";
const secondaryButton =
  "inline-flex min-h-11 items-center justify-center rounded-full border border-beauty-border bg-beauty-surface px-4 py-2 font-semibold focus:outline-none focus:ring-2 focus:ring-beauty-ring";

function money(value: number) {
  return new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(value);
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block space-y-2 text-sm font-semibold"><span>{label}</span>{children}</label>;
}
function downloadCsv(filename: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
function numberValue(value: string) {
  return Number(value.replace(",", "."));
}

type Props = {
  state: DemoState;
  setState: (state: DemoState) => void;
  announce: (text: string) => void;
  fail: (text: string) => void;
};

export function DemoInventory({ state, setState, announce, fail }: Props) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("Tutte");
  const [supplierFilter, setSupplierFilter] = useState("tutti");
  const [statusFilter, setStatusFilter] = useState("tutti");
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productForm, setProductForm] = useState({
    name: "", brand: "", category: "Generale", quantity: "5", threshold: "2", targetQuantity: "10",
    unit: "pz", purchasePrice: "0", salePrice: "0", supplierId: "", expiryDate: "", barcode: ""
  });
  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(null);
  const [supplierForm, setSupplierForm] = useState({ name: "", phone: "", whatsapp: "", email: "", notes: "" });
  const [movementKinds, setMovementKinds] = useState<Record<string, InventoryMovementKind>>({});
  const [movementAmounts, setMovementAmounts] = useState<Record<string, string>>({});
  const [movementReasons, setMovementReasons] = useState<Record<string, string>>({});
  const [counted, setCounted] = useState<Record<string, string>>({});
  const [reorderOverrides, setReorderOverrides] = useState<Record<string, string>>({});
  const [csvPreview, setCsvPreview] = useState<ParsedProductCsv | null>(null);
  const [scannerMessage, setScannerMessage] = useState("");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const supplierById = useMemo(() => new Map(state.suppliers.map((supplier) => [supplier.id, supplier])), [state.suppliers]);
  const categories = useMemo(() => ["Tutte", ...new Set(state.products.map((product) => product.category || "Generale"))], [state.products]);
  const alertsByProduct = useMemo(
    () => new Map(state.products.map((product) => [product.id, productAlerts(demoProductToInventory(product))])),
    [state.products]
  );
  const visibleProducts = state.products.filter((product) => {
    const haystack = [product.name, product.brand, product.category, product.barcode, supplierById.get(product.supplierId ?? "")?.name ?? ""]
      .join(" ").toLocaleLowerCase("it-IT");
    const alerts = alertsByProduct.get(product.id) ?? [];
    return haystack.includes(search.trim().toLocaleLowerCase("it-IT")) &&
      (category === "Tutte" || product.category === category) &&
      (supplierFilter === "tutti" || product.supplierId === supplierFilter || (supplierFilter === "nessuno" && !product.supplierId)) &&
      (statusFilter === "tutti" || alerts.some((alert) => alert.kind === statusFilter) || (statusFilter === "ok" && alerts.length === 0));
  });
  const overrides = Object.fromEntries(
    Object.entries(reorderOverrides).flatMap(([id, value]) => {
      const parsed = Number(value);
      return Number.isFinite(parsed) && parsed >= 0 ? [[id, parsed]] : [];
    })
  );
  const reorderGroups = buildReorderGroups(
    state.products.map(demoProductToInventory),
    state.suppliers.map(demoSupplierToInventory),
    state.business.name,
    overrides
  );
  const totalAlerts = [...alertsByProduct.values()].reduce((sum, alerts) => sum + alerts.length, 0);

  function resetProductForm() {
    setEditingProductId(null);
    setProductForm({ name: "", brand: "", category: "Generale", quantity: "5", threshold: "2", targetQuantity: "10", unit: "pz", purchasePrice: "0", salePrice: "0", supplierId: "", expiryDate: "", barcode: "" });
  }
  function editProduct(product: DemoProduct) {
    setEditingProductId(product.id);
    setProductForm({
      name: product.name, brand: product.brand, category: product.category, quantity: String(product.quantity),
      threshold: String(product.threshold), targetQuantity: String(product.targetQuantity), unit: product.unit,
      purchasePrice: String(product.purchasePrice), salePrice: String(product.salePrice),
      supplierId: product.supplierId ?? "", expiryDate: product.expiryDate ?? "", barcode: product.barcode
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function saveProduct(event: FormEvent) {
    event.preventDefault();
    const values = {
      quantity: numberValue(productForm.quantity), threshold: numberValue(productForm.threshold),
      targetQuantity: numberValue(productForm.targetQuantity), purchasePrice: numberValue(productForm.purchasePrice),
      salePrice: numberValue(productForm.salePrice)
    };
    if (productForm.name.trim().length < 2) return fail("Inserisci il nome del prodotto.");
    if (Object.values(values).some((value) => !Number.isFinite(value) || value < 0)) return fail("Controlla quantità, soglie e prezzi: devono essere numeri non negativi.");
    if (productForm.barcode.trim() && state.products.some((product) => product.id !== editingProductId && product.barcode === productForm.barcode.trim())) {
      return fail("Barcode già associato a un altro prodotto demo.");
    }
    const product: DemoProduct = {
      id: editingProductId ?? `product-${Date.now()}`,
      name: productForm.name.trim(), brand: productForm.brand.trim(), category: productForm.category.trim() || "Generale",
      ...values, unit: productForm.unit.trim() || "pz", supplierId: productForm.supplierId || null,
      expiryDate: productForm.expiryDate || null, barcode: productForm.barcode.trim()
    };
    setState({
      ...state,
      products: editingProductId
        ? state.products.map((item) => item.id === editingProductId ? product : item)
        : [...state.products, product]
    });
    resetProductForm();
    announce(editingProductId ? "Prodotto aggiornato." : "Prodotto aggiunto al magazzino demo.");
  }
  function deleteProduct(product: DemoProduct) {
    if (!window.confirm(`Eliminare ${product.name} dalla demo?`)) return;
    setState({
      ...state,
      products: state.products.filter((item) => item.id !== product.id),
      services: state.services.map((service) => ({ ...service, consumptions: service.consumptions.filter((item) => item.productId !== product.id) }))
    });
    announce("Prodotto eliminato e rimosso dalle ricette servizio.");
  }

  function saveSupplier(event: FormEvent) {
    event.preventDefault();
    if (supplierForm.name.trim().length < 2) return fail("Inserisci il nome del fornitore.");
    const supplier: DemoSupplier = {
      id: editingSupplierId ?? `supplier-${Date.now()}`,
      name: supplierForm.name.trim(), phone: supplierForm.phone.trim(), whatsapp: supplierForm.whatsapp.trim(),
      email: supplierForm.email.trim(), notes: supplierForm.notes.trim()
    };
    setState({
      ...state,
      suppliers: editingSupplierId
        ? state.suppliers.map((item) => item.id === editingSupplierId ? supplier : item)
        : [...state.suppliers, supplier]
    });
    setEditingSupplierId(null);
    setSupplierForm({ name: "", phone: "", whatsapp: "", email: "", notes: "" });
    announce(editingSupplierId ? "Fornitore aggiornato." : "Fornitore aggiunto.");
  }
  function deleteSupplier(supplier: DemoSupplier) {
    if (!window.confirm(`Eliminare ${supplier.name}? I prodotti resteranno senza fornitore.`)) return;
    setState({
      ...state,
      suppliers: state.suppliers.filter((item) => item.id !== supplier.id),
      products: state.products.map((product) => product.supplierId === supplier.id ? { ...product, supplierId: null } : product)
    });
    announce("Fornitore eliminato.");
  }

  function registerMovement(product: DemoProduct) {
    const kind = movementKinds[product.id] ?? "carico_fornitore";
    const amount = numberValue(movementAmounts[product.id] ?? "1");
    try {
      setState(applyDemoStockMovement(state, product.id, kind, amount, movementReasons[product.id] || inventoryMovementLabels[kind]));
      announce(`${inventoryMovementLabels[kind]} registrato per ${product.name}.`);
    } catch (error) {
      fail(error instanceof Error ? error.message : "Movimento non registrato.");
    }
  }
  function applyInventory() {
    const counts = Object.fromEntries(Object.entries(counted).flatMap(([id, value]) => {
      const parsed = numberValue(value);
      return value.trim() && Number.isFinite(parsed) && parsed >= 0 ? [[id, parsed]] : [];
    }));
    if (!Object.keys(counts).length) return fail("Inserisci almeno una quantità contata.");
    const next = applyDemoInventoryCount(state, counts);
    if (next === state) return announce("Inventario già allineato: nessuna differenza.");
    setState(next);
    setCounted({});
    announce("Inventario applicato con correzioni tracciate nello storico.");
  }

  async function scanBarcode() {
    type BarcodeDetectorLike = { detect: (source: CanvasImageSource) => Promise<{ rawValue?: string }[]> };
    const Detector = (window as unknown as { BarcodeDetector?: new (options?: { formats?: string[] }) => BarcodeDetectorLike }).BarcodeDetector;
    if (!Detector || !navigator.mediaDevices?.getUserMedia) {
      setScannerMessage("Scansione non supportata da questo browser. Inserisci il barcode manualmente: su iPhone Safari BarcodeDetector può non essere disponibile.");
      return;
    }
    try {
      setScannerMessage("Fotocamera attiva: inquadra il codice a barre.");
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const detector = new Detector({ formats: ["ean_13", "ean_8", "code_128", "upc_a", "upc_e"] });
      const started = Date.now();
      while (Date.now() - started < 20000 && videoRef.current) {
        const results = await detector.detect(videoRef.current);
        const value = results[0]?.rawValue;
        if (value) {
          setProductForm((current) => ({ ...current, barcode: value }));
          setSearch(value);
          setScannerMessage(`Barcode letto: ${value}. Controlla il prodotto o salvalo nel form.`);
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 350));
      }
      if (Date.now() - started >= 20000) setScannerMessage("Nessun barcode letto entro 20 secondi. Riprova o inseriscilo manualmente.");
    } catch {
      setScannerMessage("Fotocamera non disponibile o permesso negato. Inserisci il barcode manualmente.");
    } finally {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
    }
  }

  async function previewCsv(file: File | undefined) {
    if (!file) return;
    const parsed = parseProductsCsv(await file.text());
    setCsvPreview(parsed);
    announce(`Anteprima CSV: ${parsed.products.length} prodotti validi, ${parsed.errors.length} errori.`);
  }
  function importCsv() {
    if (!csvPreview?.products.length) return fail("Nessun prodotto valido da importare.");
    const suppliers = [...state.suppliers];
    const products = csvPreview.products.map((item, index) => {
      let supplierId: string | null = null;
      if (item.supplierName) {
        let supplier = suppliers.find((candidate) => candidate.name.toLocaleLowerCase("it-IT") === item.supplierName?.toLocaleLowerCase("it-IT"));
        if (!supplier) {
          supplier = { id: `supplier-${Date.now()}-${index}`, name: item.supplierName, phone: "", whatsapp: "", email: "", notes: "Creato da import CSV" };
          suppliers.push(supplier);
        }
        supplierId = supplier.id;
      }
      return {
        id: `product-${Date.now()}-${index}`, name: item.name, brand: item.brand ?? "", category: item.category ?? "Generale",
        quantity: item.quantity, threshold: item.minimumQuantity, targetQuantity: item.targetQuantity ?? Math.max(2, item.minimumQuantity * 2),
        unit: item.unit ?? "pz", purchasePrice: item.purchasePrice ?? 0, salePrice: item.salePrice ?? 0,
        supplierId, expiryDate: item.expiryDate ?? null, barcode: item.barcode ?? ""
      } satisfies DemoProduct;
    });
    setState({ ...state, suppliers, products: [...state.products, ...products] });
    setCsvPreview(null);
    announce(`${products.length} prodotti importati nella demo locale.`);
  }

  return (
    <section className="mt-6 space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Valore magazzino", money(inventoryValue(state.products.map(demoProductToInventory)))],
          ["Prodotti", String(state.products.length)],
          ["Alert", String(totalAlerts)],
          ["Da riordinare", String(reorderGroups.reduce((sum, group) => sum + group.lines.length, 0))]
        ].map(([label, value]) => (
          <article key={label} className={cardClass}><p className="text-sm text-beauty-muted">{label}</p><p className="mt-2 text-3xl font-bold">{value}</p></article>
        ))}
      </div>
      {totalAlerts ? <p className="rounded-beauty border border-beauty-danger/40 bg-beauty-danger/10 px-4 py-3 font-medium" role="alert">Controlla {totalAlerts} alert tra scorte e scadenze.</p> : null}

      <div className={`${cardClass} grid gap-4 sm:grid-cols-2 lg:grid-cols-4`}>
        <Field label="Cerca nome, marca, barcode o fornitore"><input className={inputClass} type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Es. cera, maschera viso, 8000…" /></Field>
        <Field label="Categoria"><select className={inputClass} value={category} onChange={(e) => setCategory(e.target.value)}>{categories.map((item) => <option key={item}>{item}</option>)}</select></Field>
        <Field label="Fornitore"><select className={inputClass} value={supplierFilter} onChange={(e) => setSupplierFilter(e.target.value)}><option value="tutti">Tutti</option><option value="nessuno">Senza fornitore</option>{state.suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select></Field>
        <Field label="Stato"><select className={inputClass} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}><option value="tutti">Tutti</option><option value="ok">OK</option><option value="sotto_scorta">Sotto scorta</option><option value="esaurito">Esaurito</option><option value="in_scadenza">In scadenza</option><option value="scaduto">Scaduto</option></select></Field>
      </div>

      <form className={`${cardClass} grid gap-4 sm:grid-cols-2 lg:grid-cols-4`} onSubmit={saveProduct}>
        <div className="sm:col-span-2 lg:col-span-4"><h2 className="text-xl font-bold">{editingProductId ? "Modifica prodotto" : "Nuovo prodotto"}</h2><p className="text-sm text-beauty-muted">Costo e ricette servizio determinano margine e scarico automatico demo.</p></div>
        <Field label="Nome"><input className={inputClass} value={productForm.name} onChange={(e) => setProductForm({ ...productForm, name: e.target.value })} required /></Field>
        <Field label="Marca"><input className={inputClass} value={productForm.brand} onChange={(e) => setProductForm({ ...productForm, brand: e.target.value })} /></Field>
        <Field label="Categoria"><input className={inputClass} value={productForm.category} onChange={(e) => setProductForm({ ...productForm, category: e.target.value })} /></Field>
        <Field label="Fornitore"><select className={inputClass} value={productForm.supplierId} onChange={(e) => setProductForm({ ...productForm, supplierId: e.target.value })}><option value="">Nessun fornitore</option>{state.suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select></Field>
        <Field label="Quantità"><input className={inputClass} type="number" min="0" step="0.01" value={productForm.quantity} onChange={(e) => setProductForm({ ...productForm, quantity: e.target.value })} required /></Field>
        <Field label="Unità"><input className={inputClass} value={productForm.unit} onChange={(e) => setProductForm({ ...productForm, unit: e.target.value })} /></Field>
        <Field label="Soglia minima"><input className={inputClass} type="number" min="0" step="0.01" value={productForm.threshold} onChange={(e) => setProductForm({ ...productForm, threshold: e.target.value })} required /></Field>
        <Field label="Quantità obiettivo"><input className={inputClass} type="number" min="0" step="0.01" value={productForm.targetQuantity} onChange={(e) => setProductForm({ ...productForm, targetQuantity: e.target.value })} required /></Field>
        <Field label="Costo acquisto (€)"><input className={inputClass} type="number" min="0" step="0.01" value={productForm.purchasePrice} onChange={(e) => setProductForm({ ...productForm, purchasePrice: e.target.value })} required /></Field>
        <Field label="Prezzo vendita (€)"><input className={inputClass} type="number" min="0" step="0.01" value={productForm.salePrice} onChange={(e) => setProductForm({ ...productForm, salePrice: e.target.value })} required /></Field>
        <Field label="Scadenza"><input className={inputClass} type="date" value={productForm.expiryDate} onChange={(e) => setProductForm({ ...productForm, expiryDate: e.target.value })} /></Field>
        <Field label="Barcode"><input className={inputClass} value={productForm.barcode} onChange={(e) => setProductForm({ ...productForm, barcode: e.target.value })} inputMode="numeric" /></Field>
        <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4">
          <button className={primaryButton} type="submit">{editingProductId ? "Salva prodotto" : "Aggiungi prodotto"}</button>
          <button className={secondaryButton} type="button" onClick={scanBarcode}>Scansiona barcode</button>
          {editingProductId ? <button className={secondaryButton} type="button" onClick={resetProductForm}>Annulla modifica</button> : null}
        </div>
        <video ref={videoRef} className="max-h-64 w-full rounded-beauty bg-black object-cover sm:col-span-2 lg:col-span-4" muted playsInline aria-label="Anteprima fotocamera barcode" />
        {scannerMessage ? <p className="text-sm text-beauty-muted sm:col-span-2 lg:col-span-4" role="status">{scannerMessage}</p> : null}
      </form>

      <div className="grid gap-3 lg:grid-cols-2">
        {visibleProducts.length ? visibleProducts.map((product) => {
          const alerts = alertsByProduct.get(product.id) ?? [];
          return (
            <article key={product.id} className={`${cardClass} ${alerts.length ? "border-beauty-danger/50" : ""}`}>
              <div className="flex items-start justify-between gap-3">
                <div><h3 className="text-lg font-bold">{product.name}</h3><p className="text-sm text-beauty-muted">{[product.brand, product.category, supplierById.get(product.supplierId ?? "")?.name].filter(Boolean).join(" · ") || "Senza fornitore"}</p></div>
                <p className="text-3xl font-bold">{product.quantity}<span className="ml-1 text-sm">{product.unit}</span></p>
              </div>
              <div className="mt-3 flex flex-wrap gap-2 text-sm">
                {alerts.length ? alerts.map((alert) => <span key={alert.kind} className="rounded-full bg-beauty-danger/10 px-3 py-1 font-semibold text-beauty-danger">{alert.label}</span>) : <span className="rounded-full bg-beauty-mint/10 px-3 py-1 font-semibold">OK</span>}
                <span className="rounded-full bg-beauty-card px-3 py-1">Soglia {product.threshold} · obiettivo {product.targetQuantity}</span>
                <span className="rounded-full bg-beauty-card px-3 py-1">Costo {money(product.purchasePrice)}</span>
                {product.expiryDate ? <span className="rounded-full bg-beauty-card px-3 py-1">Scadenza {product.expiryDate}</span> : null}
                {product.barcode ? <span className="rounded-full bg-beauty-card px-3 py-1">Barcode {product.barcode}</span> : null}
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <Field label="Tipo movimento"><select className={inputClass} value={movementKinds[product.id] ?? "carico_fornitore"} onChange={(e) => setMovementKinds({ ...movementKinds, [product.id]: e.target.value as InventoryMovementKind })}>{Object.entries(inventoryMovementLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
                <Field label={(movementKinds[product.id] ?? "carico_fornitore") === "correzione_inventario" ? "Nuova quantità contata" : "Quantità"}><input className={inputClass} type="number" min="0" step="0.01" value={movementAmounts[product.id] ?? "1"} onChange={(e) => setMovementAmounts({ ...movementAmounts, [product.id]: e.target.value })} /></Field>
                <div className="sm:col-span-2"><Field label="Motivo / riferimento"><input className={inputClass} value={movementReasons[product.id] ?? ""} onChange={(e) => setMovementReasons({ ...movementReasons, [product.id]: e.target.value })} placeholder="Es. consegna fornitore, rottura in cabina" /></Field></div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button className={primaryButton} type="button" onClick={() => registerMovement(product)}>Registra movimento</button>
                <button className={secondaryButton} type="button" onClick={() => editProduct(product)}>Modifica</button>
                <button className={secondaryButton} type="button" onClick={() => deleteProduct(product)}>Elimina</button>
              </div>
            </article>
          );
        }) : <div className={`${cardClass} text-center lg:col-span-2`}><strong>Nessun prodotto trovato</strong><p className="text-beauty-muted">Cambia filtri o aggiungi un prodotto.</p></div>}
      </div>

      <article className={cardClass}>
        <h2 className="text-xl font-bold">Inventario rapido</h2>
        <p className="mt-1 text-sm text-beauty-muted">Inserisci solo le quantità contate diverse da quelle a sistema. Le differenze diventano correzioni tracciate.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {state.products.map((product) => (
            <Field key={product.id} label={`${product.name} · sistema ${product.quantity} ${product.unit}`}>
              <input className={inputClass} type="number" min="0" step="0.01" value={counted[product.id] ?? ""} onChange={(e) => setCounted({ ...counted, [product.id]: e.target.value })} placeholder="Quantità contata" />
            </Field>
          ))}
        </div>
        <button className={`${primaryButton} mt-4`} type="button" onClick={applyInventory}>Applica differenze inventario</button>
      </article>

      <article className={cardClass}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h2 className="text-xl font-bold">Ordini da riordinare</h2><p className="text-sm text-beauty-muted">Quantità consigliata fino all’obiettivo, modificabile prima di inviare.</p></div>
          <button className={secondaryButton} type="button" disabled={!reorderGroups.length} onClick={() => downloadCsv("beautysouls-ordini.csv", reorderCsv(reorderGroups))}>Export ordini CSV</button>
        </div>
        <div className="mt-4 space-y-4">
          {reorderGroups.length ? reorderGroups.map((group) => {
            const whatsappPhone = group.supplier.whatsapp?.replace(/\D/g, "");
            const whatsapp = whatsappPhone ? `https://wa.me/${whatsappPhone.startsWith("39") ? whatsappPhone : `39${whatsappPhone}`}?text=${encodeURIComponent(group.message)}` : null;
            const email = group.supplier.email ? `mailto:${group.supplier.email}?subject=${encodeURIComponent(`Ordine ${state.business.name}`)}&body=${encodeURIComponent(group.message)}` : null;
            return (
              <section key={group.supplier.id} className="rounded-beauty bg-beauty-card p-4">
                <div className="flex flex-wrap justify-between gap-2"><h3 className="font-bold">{group.supplier.name}</h3><strong>{money(group.estimatedTotal)}</strong></div>
                <div className="mt-3 space-y-3">
                  {group.lines.map((line) => (
                    <div key={line.product.id} className="grid items-end gap-2 sm:grid-cols-[1fr_150px]">
                      <p>{line.product.name}<span className="block text-sm text-beauty-muted">Giacenza {line.product.quantity} · obiettivo {line.product.targetQuantity} · {money(line.estimatedCost)}</span></p>
                      <Field label={`Quantità ${line.product.unit || "pz"}`}><input className={inputClass} type="number" min="0" step="1" value={reorderOverrides[line.product.id] ?? String(line.suggestedQuantity)} onChange={(e) => setReorderOverrides({ ...reorderOverrides, [line.product.id]: e.target.value })} /></Field>
                    </div>
                  ))}
                </div>
                <pre className="mt-4 whitespace-pre-wrap rounded-beauty bg-beauty-surface p-3 text-sm">{group.message}</pre>
                <div className="mt-3 flex flex-wrap gap-2">
                  {whatsapp ? <a className={secondaryButton} href={whatsapp} target="_blank" rel="noreferrer">Invia ordine WhatsApp</a> : null}
                  {email ? <a className={secondaryButton} href={email}>Invia ordine email</a> : null}
                  {!whatsapp && !email ? <p className="text-sm text-beauty-muted">Aggiungi WhatsApp o email al fornitore per inviare l’ordine.</p> : null}
                </div>
              </section>
            );
          }) : <p className="text-beauty-muted">Nessun prodotto sotto soglia.</p>}
        </div>
      </article>

      <div className="grid gap-5 lg:grid-cols-2">
        <form className={`${cardClass} grid gap-4`} onSubmit={saveSupplier}>
          <h2 className="text-xl font-bold">{editingSupplierId ? "Modifica fornitore" : "Nuovo fornitore"}</h2>
          <Field label="Nome"><input className={inputClass} value={supplierForm.name} onChange={(e) => setSupplierForm({ ...supplierForm, name: e.target.value })} required /></Field>
          <Field label="Telefono"><input className={inputClass} value={supplierForm.phone} onChange={(e) => setSupplierForm({ ...supplierForm, phone: e.target.value })} inputMode="tel" /></Field>
          <Field label="WhatsApp"><input className={inputClass} value={supplierForm.whatsapp} onChange={(e) => setSupplierForm({ ...supplierForm, whatsapp: e.target.value })} inputMode="tel" /></Field>
          <Field label="Email ordini"><input className={inputClass} type="email" value={supplierForm.email} onChange={(e) => setSupplierForm({ ...supplierForm, email: e.target.value })} /></Field>
          <Field label="Note"><input className={inputClass} value={supplierForm.notes} onChange={(e) => setSupplierForm({ ...supplierForm, notes: e.target.value })} /></Field>
          <div className="flex flex-wrap gap-2"><button className={primaryButton} type="submit">{editingSupplierId ? "Salva fornitore" : "Aggiungi fornitore"}</button>{editingSupplierId ? <button className={secondaryButton} type="button" onClick={() => setEditingSupplierId(null)}>Annulla</button> : null}</div>
          <div className="space-y-2">
            {state.suppliers.map((supplier) => (
              <div key={supplier.id} className="flex flex-wrap items-center justify-between gap-2 rounded-beauty bg-beauty-card px-4 py-3">
                <div><strong>{supplier.name}</strong><p className="text-sm text-beauty-muted">{[supplier.whatsapp, supplier.email].filter(Boolean).join(" · ") || "Contatti da aggiungere"}</p></div>
                <div className="flex gap-2"><button className={secondaryButton} type="button" onClick={() => { setEditingSupplierId(supplier.id); setSupplierForm(supplier); }}>Modifica</button><button className={secondaryButton} type="button" onClick={() => deleteSupplier(supplier)}>Elimina</button></div>
              </div>
            ))}
          </div>
        </form>

        <article className={cardClass}>
          <h2 className="text-xl font-bold">Import / export CSV</h2>
          <p className="mt-1 text-sm text-beauty-muted">Colonne supportate: nome, marca, categoria, quantita, unita, soglia_minima, quantita_obiettivo, costo_acquisto, prezzo_vendita, fornitore, scadenza, barcode.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <label className={`${secondaryButton} cursor-pointer`}>Scegli CSV prodotti<input className="sr-only" type="file" accept=".csv,text/csv" onChange={(e) => previewCsv(e.target.files?.[0])} /></label>
            <button className={secondaryButton} type="button" onClick={() => downloadCsv("beautysouls-magazzino.csv", inventoryCsv(state.products.map(demoProductToInventory), state.suppliers.map(demoSupplierToInventory)))}>Export magazzino CSV</button>
          </div>
          {csvPreview ? (
            <div className="mt-4 rounded-beauty bg-beauty-card p-4">
              <p><strong>{csvPreview.products.length}</strong> prodotti validi · <strong>{csvPreview.errors.length}</strong> errori</p>
              {csvPreview.products.slice(0, 5).map((product, index) => <p key={`${product.name}-${index}`} className="mt-1 text-sm">{product.name} · {product.quantity} {product.unit}</p>)}
              {csvPreview.errors.map((error) => <p key={`${error.row}-${error.message}`} className="mt-1 text-sm text-beauty-danger">Riga {error.row}: {error.message}</p>)}
              <button className={`${primaryButton} mt-4`} type="button" disabled={!csvPreview.products.length} onClick={importCsv}>Importa prodotti validi</button>
            </div>
          ) : null}
        </article>
      </div>

      <article className={cardClass}>
        <h2 className="text-xl font-bold">Storico movimenti</h2>
        <div className="mt-4 space-y-2">
          {state.stockMovements.length ? state.stockMovements.slice(0, 30).map((movement) => (
            <div key={movement.id} className="rounded-beauty bg-beauty-card px-4 py-3">
              <div className="flex flex-wrap justify-between gap-2"><strong>{movement.productNameSnapshot}</strong><span>{new Date(movement.createdAt).toLocaleString("it-IT")}</span></div>
              <p className="text-sm text-beauty-muted">{inventoryMovementLabels[movement.kind]} · {movement.quantity} {movement.unit} · {movement.quantityBefore} → {movement.quantityAfter}{movement.reason ? ` · ${movement.reason}` : ""}</p>
            </div>
          )) : <p className="text-beauty-muted">Nessun movimento registrato in questa demo v3.</p>}
        </div>
      </article>
    </section>
  );
}

export function DemoServiceRecipeEditor({ state, setState, serviceId, announce, fail }: Props & { serviceId: string }) {
  const service = state.services.find((item) => item.id === serviceId);
  const [productId, setProductId] = useState(state.products[0]?.id ?? "");
  const [quantity, setQuantity] = useState("1");
  if (!service) return null;
  const currentService = service;
  const margin = serviceMargin(service.price, service.consumptions, state.products.map(demoProductToInventory));
  function updateConsumptions(consumptions: typeof currentService.consumptions) {
    setState({ ...state, services: state.services.map((item) => item.id === serviceId ? { ...item, consumptions } : item) });
  }
  function addConsumption() {
    const parsed = numberValue(quantity);
    if (!productId || !Number.isFinite(parsed) || parsed <= 0) return fail("Seleziona prodotto e quantità consumata maggiore di zero.");
    const existing = currentService.consumptions.find((item) => item.productId === productId);
    updateConsumptions(existing
      ? currentService.consumptions.map((item) => item.productId === productId ? { ...item, quantity: parsed } : item)
      : [...currentService.consumptions, { productId, quantity: parsed }]);
    announce("Ricetta servizio aggiornata.");
  }
  return (
    <div className="mt-4 rounded-beauty bg-beauty-card p-4">
      <h4 className="font-bold">Prodotti consumati</h4>
      <p className="mt-1 text-sm text-beauty-muted">Costo prodotti {money(margin.productCost)} · margine indicativo {money(margin.grossMargin)} ({margin.marginPercent}%)</p>
      <div className="mt-3 space-y-2">
        {service.consumptions.length ? currentService.consumptions.map((consumption) => {
          const product = state.products.find((item) => item.id === consumption.productId);
          return (
            <div key={consumption.productId} className="flex flex-wrap items-center justify-between gap-2 rounded-beauty bg-beauty-surface px-3 py-2">
              <span>{product?.name ?? consumption.productId} · {consumption.quantity} {consumption.unit || product?.unit || "pz"}</span>
              <button className={secondaryButton} type="button" onClick={() => updateConsumptions(service.consumptions.filter((item) => item.productId !== consumption.productId))}>Rimuovi</button>
            </div>
          );
        }) : <p className="text-sm text-beauty-muted">Nessun prodotto collegato: completando non verrà scaricato nulla.</p>}
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_130px_auto]">
        <Field label="Prodotto"><select className={inputClass} value={productId} onChange={(e) => setProductId(e.target.value)}>{state.products.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.quantity} {product.unit}</option>)}</select></Field>
        <Field label="Quantità"><input className={inputClass} type="number" min="0.01" step="0.01" value={quantity} onChange={(e) => setQuantity(e.target.value)} /></Field>
        <div className="flex items-end"><button className={secondaryButton} type="button" onClick={addConsumption}>Collega / aggiorna</button></div>
      </div>
    </div>
  );
}
