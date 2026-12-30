"use client";

import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc
} from "firebase/firestore";
import { Pencil, Plus, Search, TicketPercent, Trash2, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorMessage } from "@/components/ui/ErrorMessage";
import { FormField } from "@/components/ui/FormField";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { SecondaryButton } from "@/components/ui/SecondaryButton";
import { Skeleton } from "@/components/ui/Skeleton";
import { SuccessMessage } from "@/components/ui/SuccessMessage";
import { TextAreaField } from "@/components/ui/TextAreaField";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { db } from "@/lib/firebase/client";
import { clientsPath, servicesPath, treatmentPackagesPath } from "@/lib/firebase/paths";
import {
  packageDate,
  packageRemainingSessions,
  packageResidualValue,
  packageStatus,
  packageUsedSessions,
  summarizeTreatmentPackages,
  type TreatmentPackageStatus
} from "@/lib/packages/treatment-packages";
import { localDateKey } from "@/lib/utils/local-date";
import { cn } from "@/lib/utils/cn";
import type { ClientDocument, ServiceDocument, TreatmentPackageDocument } from "@/types/firestore";

type PackageItem = TreatmentPackageDocument & { id: string };
type ClientItem = ClientDocument & { id: string };
type ServiceItem = ServiceDocument & { id: string };
type Filter = "all" | "active" | "expiring" | "exhausted" | "expired";

type PackageForm = {
  clientId: string;
  serviceId: string;
  name: string;
  totalSessions: string;
  usedSessions: string;
  price: string;
  purchasedAt: string;
  expiresAt: string;
  notes: string;
};

const emptyForm: PackageForm = {
  clientId: "",
  serviceId: "",
  name: "",
  totalSessions: "5",
  usedSessions: "0",
  price: "0",
  purchasedAt: localDateKey(new Date()),
  expiresAt: "",
  notes: ""
};

const filters: { id: Filter; label: string }[] = [
  { id: "all", label: "Tutti" },
  { id: "active", label: "Attivi" },
  { id: "expiring", label: "In scadenza" },
  { id: "exhausted", label: "Esauriti" },
  { id: "expired", label: "Scaduti" }
];

const statusLabels: Record<TreatmentPackageStatus, string> = {
  active: "Attivo",
  expiring: "In scadenza",
  exhausted: "Esaurito",
  expired: "Scaduto"
};

function money(value: number) {
  return new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(value || 0);
}

function dateLabel(value: TreatmentPackageDocument["expiresAt"]) {
  const date = packageDate(value);
  return date
    ? new Intl.DateTimeFormat("it-IT", { day: "2-digit", month: "short", year: "numeric" }).format(date)
    : "Nessuna scadenza";
}

function fullName(client?: ClientItem) {
  return client ? `${client.name} ${client.surname ?? ""}`.trim() : "Cliente";
}

export function PackagesManager() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const searchParams = useSearchParams();
  const initialClientId = searchParams.get("clientId") ?? "";
  const [packages, setPackages] = useState<PackageItem[]>([]);
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [form, setForm] = useState<PackageForm>({ ...emptyForm, clientId: initialClientId });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(Boolean(initialClientId));
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [toDelete, setToDelete] = useState<PackageItem | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (!user) return;
    const unsubscribers = [
      onSnapshot(
        query(collection(db, treatmentPackagesPath(user.uid)), orderBy("createdAt", "desc"), limit(300)),
        (snapshot) => {
          setPackages(snapshot.docs.map((item) => ({ id: item.id, ...(item.data() as TreatmentPackageDocument) })));
          setIsLoading(false);
        },
        (snapshotError) => {
          console.error("Packages subscription failed", snapshotError);
          setError("Non siamo riusciti a caricare i pacchetti.");
          setIsLoading(false);
        }
      ),
      onSnapshot(query(collection(db, clientsPath(user.uid)), orderBy("name", "asc"), limit(500)), (snapshot) => {
        setClients(snapshot.docs.map((item) => ({ id: item.id, ...(item.data() as ClientDocument) })));
      }),
      onSnapshot(query(collection(db, servicesPath(user.uid)), orderBy("name", "asc"), limit(200)), (snapshot) => {
        setServices(snapshot.docs.map((item) => ({ id: item.id, ...(item.data() as ServiceDocument) })));
      })
    ];
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [user]);

  const summary = useMemo(() => summarizeTreatmentPackages(packages), [packages]);
  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return packages.filter((item) => {
      const status = packageStatus(item);
      const matchesFilter = filter === "all" || status === filter || (filter === "active" && status === "expiring");
      const haystack = `${item.name} ${item.clientNameSnapshot ?? ""} ${item.serviceNameSnapshot ?? ""}`.toLowerCase();
      return matchesFilter && (!needle || haystack.includes(needle));
    });
  }, [filter, packages, search]);

  function updateField(field: keyof PackageForm, value: string) {
    setForm((current) => {
      if (field === "serviceId") {
        const service = services.find((item) => item.id === value);
        return {
          ...current,
          serviceId: value,
          name: current.name || (service ? `Pacchetto ${service.name}` : ""),
          price:
            service?.price != null && Number(current.totalSessions) > 0
              ? String(Math.round(service.price * Number(current.totalSessions) * 100) / 100)
              : current.price
        };
      }
      return { ...current, [field]: value };
    });
    setSuccess("");
  }

  function openCreate() {
    setEditingId(null);
    setForm({ ...emptyForm, clientId: initialClientId });
    setError("");
    setSuccess("");
    setIsFormOpen(true);
  }

  function openEdit(item: PackageItem) {
    setEditingId(item.id);
    setForm({
      clientId: item.clientId,
      serviceId: item.serviceId ?? "",
      name: item.name,
      totalSessions: String(item.totalSessions),
      usedSessions: String(packageUsedSessions(item)),
      price: String(item.price ?? 0),
      purchasedAt: localDateKey(packageDate(item.purchasedAt) ?? new Date()),
      expiresAt: packageDate(item.expiresAt) ? localDateKey(packageDate(item.expiresAt) as Date) : "",
      notes: item.notes ?? ""
    });
    setError("");
    setSuccess("");
    setIsFormOpen(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    const client = clients.find((item) => item.id === form.clientId);
    const service = services.find((item) => item.id === form.serviceId);
    const totalSessions = Math.floor(Number(form.totalSessions));
    const usedSessions = Math.floor(Number(form.usedSessions));
    const price = Number(form.price || 0);
    if (!client || !form.name.trim() || totalSessions < 1 || usedSessions < 0 || usedSessions > totalSessions || price < 0) {
      setError("Controlla cliente, nome pacchetto, sedute e prezzo. Le sedute usate non possono superare le totali.");
      return;
    }
    if (form.expiresAt && form.purchasedAt && form.expiresAt < form.purchasedAt) {
      setError("La scadenza non può essere prima della data di acquisto.");
      return;
    }
    setIsSubmitting(true);
    setError("");
    setSuccess("");
    const remainingSessions = totalSessions - usedSessions;
    const expiresAt = form.expiresAt ? Timestamp.fromDate(new Date(`${form.expiresAt}T23:59:59`)) : null;
    const payload = {
      ownerId: user.uid,
      clientId: client.id,
      clientNameSnapshot: fullName(client),
      serviceId: service?.id ?? "",
      serviceNameSnapshot: service?.name ?? form.name.trim(),
      name: form.name.trim(),
      totalSessions,
      usedSessions,
      remainingSessions,
      status: remainingSessions <= 0 ? "exhausted" : expiresAt && expiresAt.toDate() < new Date() ? "expired" : "active",
      price,
      purchasedAt: Timestamp.fromDate(new Date(`${form.purchasedAt || localDateKey(new Date())}T12:00:00`)),
      expiresAt,
      notes: form.notes.trim() || null,
      updatedAt: serverTimestamp()
    };
    try {
      if (editingId) {
        await updateDoc(doc(db, treatmentPackagesPath(user.uid), editingId), payload);
        setSuccess("Pacchetto aggiornato.");
        showToast("Pacchetto aggiornato.");
      } else {
        const ref = doc(collection(db, treatmentPackagesPath(user.uid)));
        await setDoc(ref, { ...payload, syncId: ref.id, createdAt: serverTimestamp() });
        setSuccess("Pacchetto creato e salvato.");
        showToast("Pacchetto creato.");
      }
      setIsFormOpen(false);
      setEditingId(null);
      setForm({ ...emptyForm, clientId: initialClientId });
    } catch (saveError) {
      console.error("Package save failed", saveError);
      const message = saveError instanceof Error ? saveError.message : "Pacchetto non salvato.";
      setError(message);
      showToast(message, "error");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function confirmDelete() {
    if (!user || !toDelete) return;
    setIsDeleting(true);
    try {
      await deleteDoc(doc(db, treatmentPackagesPath(user.uid), toDelete.id));
      showToast("Pacchetto eliminato.");
      setToDelete(null);
    } catch (deleteError) {
      console.error("Package delete failed", deleteError);
      showToast("Impossibile eliminare il pacchetto.", "error");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="mx-auto w-full min-w-0 max-w-[430px] space-y-5 lg:max-w-6xl">
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Riepilogo pacchetti">
        {[
          ["Pacchetti attivi", String(summary.active)],
          ["Sedute residue", String(summary.remainingSessions)],
          ["Valore residuo", money(summary.residualValue)],
          ["Da controllare", String(summary.attention.length)]
        ].map(([label, value]) => (
          <article key={label} className="min-w-0 rounded-[28px] border border-beauty-border/70 bg-beauty-elevated/90 p-5 shadow-beauty-soft">
            <p className="text-[15px] leading-5 text-beauty-muted">{label}</p>
            <p className="mt-3 break-words text-[30px] font-black leading-none text-beauty-text">{value}</p>
          </article>
        ))}
      </section>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[15px] leading-6 text-beauty-muted">
          Pacchetti reali salvati nel tuo account. Completando un appuntamento collegato, una seduta viene scalata una sola volta.
        </p>
        <PrimaryButton type="button" onClick={openCreate}>
          <Plus className="size-5" aria-hidden="true" /> Nuovo pacchetto
        </PrimaryButton>
      </div>

      {isFormOpen ? (
        <Card className="space-y-5 rounded-[28px] p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[22px] font-black text-beauty-text">{editingId ? "Modifica pacchetto" : "Crea pacchetto"}</h2>
              <p className="mt-1 text-[14px] text-beauty-muted">Esempio: 10 sedute massaggio, 3 già usate, 7 residue.</p>
            </div>
            <SecondaryButton type="button" className="h-10 px-3" onClick={() => setIsFormOpen(false)} aria-label="Chiudi">
              <X className="size-4" aria-hidden="true" />
            </SecondaryButton>
          </div>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block space-y-2 text-[15px] font-medium">
                <span>Cliente</span>
                <select className="h-12 w-full rounded-beauty border border-beauty-border bg-beauty-card px-3 text-beauty-text outline-none" value={form.clientId} onChange={(event) => updateField("clientId", event.target.value)} required>
                  <option value="">Seleziona cliente</option>
                  {clients.map((client) => <option key={client.id} value={client.id}>{fullName(client)}</option>)}
                </select>
              </label>
              <label className="block space-y-2 text-[15px] font-medium">
                <span>Servizio</span>
                <select className="h-12 w-full rounded-beauty border border-beauty-border bg-beauty-card px-3 text-beauty-text outline-none" value={form.serviceId} onChange={(event) => updateField("serviceId", event.target.value)}>
                  <option value="">Servizio libero</option>
                  {services.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}
                </select>
              </label>
              <FormField label="Nome pacchetto" name="name" value={form.name} onChange={(event) => updateField("name", event.target.value)} placeholder="Pacchetto massaggio 10 sedute" required />
              <FormField label="Prezzo pacchetto (€)" name="price" type="number" min={0} step="0.01" value={form.price} onChange={(event) => updateField("price", event.target.value)} />
              <FormField label="Sedute totali" name="totalSessions" type="number" min={1} max={200} step={1} value={form.totalSessions} onChange={(event) => updateField("totalSessions", event.target.value)} required />
              <FormField label="Sedute già usate" name="usedSessions" type="number" min={0} max={200} step={1} value={form.usedSessions} onChange={(event) => updateField("usedSessions", event.target.value)} required />
              <FormField label="Data acquisto" name="purchasedAt" type="date" value={form.purchasedAt} onChange={(event) => updateField("purchasedAt", event.target.value)} />
              <FormField label="Scadenza (facoltativa)" name="expiresAt" type="date" value={form.expiresAt} onChange={(event) => updateField("expiresAt", event.target.value)} />
            </div>
            <TextAreaField label="Note" name="notes" value={form.notes} onChange={(event) => updateField("notes", event.target.value)} placeholder="Condizioni, pagamenti o note utili" />
            {error ? <ErrorMessage message={error} /> : null}
            <PrimaryButton type="submit" disabled={isSubmitting}>{isSubmitting ? "Salvataggio..." : editingId ? "Salva pacchetto" : "Crea pacchetto"}</PrimaryButton>
          </form>
        </Card>
      ) : null}

      {success ? <SuccessMessage message={success} /> : null}
      {error && !isFormOpen ? <ErrorMessage message={error} /> : null}

      <div className="space-y-3">
        <label className="flex min-h-12 items-center gap-2 rounded-full border border-beauty-border/70 bg-beauty-elevated/90 px-4 shadow-beauty-soft">
          <Search className="size-5 shrink-0 text-beauty-muted" aria-hidden="true" />
          <input className="min-w-0 flex-1 bg-transparent text-[15px] text-beauty-text outline-none" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cerca cliente o pacchetto" aria-label="Cerca pacchetti" />
        </label>
        <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Filtri pacchetti">
          {filters.map((item) => (
            <button key={item.id} type="button" onClick={() => setFilter(item.id)} className={cn("min-h-11 shrink-0 rounded-full px-4 text-[14px] font-bold transition active:scale-[0.98]", filter === item.id ? "bg-beauty-primary text-white shadow-beauty" : "border border-beauty-border/70 bg-beauty-elevated text-beauty-muted")}>
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3"><Skeleton className="h-36 rounded-[28px]" /><Skeleton className="h-36 rounded-[28px]" /></div>
      ) : visible.length === 0 ? (
        <EmptyState title={packages.length ? "Nessun pacchetto in questo filtro" : "Nessun pacchetto ancora"} description={packages.length ? "Prova un altro filtro o crea un nuovo pacchetto." : "Crea il primo pacchetto: cliente, servizio, sedute totali e prezzo. Poi collegalo agli appuntamenti."} />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {visible.map((item) => {
            const status = packageStatus(item);
            const remaining = packageRemainingSessions(item);
            return (
              <article key={item.id} className="min-w-0 rounded-[28px] border border-beauty-border/70 bg-beauty-elevated/90 p-5 shadow-beauty-soft">
                <div className="flex items-start gap-3">
                  <span className="grid size-12 shrink-0 place-items-center rounded-[18px] bg-beauty-primary/12 text-beauty-primary">
                    <TicketPercent className="size-6" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-[19px] font-black leading-tight text-beauty-text">{item.name}</p>
                    <p className="mt-1 break-words text-[14px] text-beauty-muted">{item.clientNameSnapshot || "Cliente"} · {item.serviceNameSnapshot || "Servizio"}</p>
                  </div>
                  <span className={cn("shrink-0 rounded-full px-3 py-1 text-[12px] font-black", status === "active" ? "bg-beauty-mint/15 text-beauty-mint" : status === "expiring" ? "bg-beauty-gold/15 text-beauty-gold" : "bg-beauty-danger/12 text-beauty-danger")}>
                    {statusLabels[status]}
                  </span>
                </div>
                <div className="mt-5 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-[20px] bg-beauty-card/85 p-3"><p className="text-[12px] text-beauty-muted">Residue</p><p className="mt-1 text-[24px] font-black text-beauty-text">{remaining}</p></div>
                  <div className="rounded-[20px] bg-beauty-card/85 p-3"><p className="text-[12px] text-beauty-muted">Usate</p><p className="mt-1 text-[24px] font-black text-beauty-text">{packageUsedSessions(item)}/{item.totalSessions}</p></div>
                  <div className="rounded-[20px] bg-beauty-card/85 p-3"><p className="text-[12px] text-beauty-muted">Valore residuo</p><p className="mt-1 break-words text-[17px] font-black text-beauty-text">{money(packageResidualValue(item))}</p></div>
                </div>
                <p className="mt-4 text-[14px] text-beauty-muted">Prezzo {money(item.price)} · Scadenza {dateLabel(item.expiresAt)}{item.notes ? ` · ${item.notes}` : ""}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <SecondaryButton type="button" className="min-h-11 px-4" onClick={() => openEdit(item)}><Pencil className="size-4" aria-hidden="true" /> Modifica</SecondaryButton>
                  <SecondaryButton type="button" className="min-h-11 px-4 text-beauty-danger" onClick={() => setToDelete(item)}><Trash2 className="size-4" aria-hidden="true" /> Elimina</SecondaryButton>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Eliminare questo pacchetto?"
        description="Gli appuntamenti già collegati resteranno in agenda, ma non potranno più scalare sedute da questo pacchetto."
        confirmLabel="Elimina pacchetto"
        isConfirming={isDeleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => { if (!isDeleting) setToDelete(null); }}
      />
    </div>
  );
}
