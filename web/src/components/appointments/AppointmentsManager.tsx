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
import { CalendarPlus, CheckCircle2, Clock, X } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AppointmentCardMenu } from "@/components/appointments/AppointmentCardMenu";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorMessage } from "@/components/ui/ErrorMessage";
import { FormField } from "@/components/ui/FormField";
import { IconBadge } from "@/components/ui/IconBadge";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { SecondaryButton } from "@/components/ui/SecondaryButton";
import { Skeleton } from "@/components/ui/Skeleton";
import { SuccessMessage } from "@/components/ui/SuccessMessage";
import { TextAreaField } from "@/components/ui/TextAreaField";
import { localDateKey } from "@/lib/utils/local-date";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { db } from "@/lib/firebase/client";
import { completeAppointmentWithStock } from "@/lib/firebase/complete-appointment";
import { appointmentsPath, clientsPath, servicesPath, treatmentPackagesPath } from "@/lib/firebase/paths";
import { createNotification } from "@/lib/notifications/notifications";
import { appointmentEndTime, findAppointmentConflict } from "@/lib/scheduling/appointment-conflicts";
import { isPackageEligibleForClient, packageRemainingSessions } from "@/lib/packages/treatment-packages";
import { cn } from "@/lib/utils/cn";
import type { AppointmentDocument, ClientDocument, ServiceDocument, TreatmentPackageDocument } from "@/types/firestore";

type AppointmentItem = AppointmentDocument & { id: string };
type ClientItem = ClientDocument & { id: string };
type ServiceItem = ServiceDocument & { id: string };
type PackageItem = TreatmentPackageDocument & { id: string };
type OperatorItem = { id: string; displayName: string; email: string; role: string; status: string };
type AppointmentStatus = AppointmentDocument["status"];

type AppointmentFormState = {
  clientId: string;
  serviceId: string;
  serviceName: string;
  date: string;
  startTime: string;
  durationMinutes: string;
  price: string;
  notes: string;
  status: AppointmentStatus;
  reminderMinutes: string;
  locationType: "centro" | "studio" | "domicilio";
  room: string;
  operatorId: string;
  operatorName: string;
  address: string;
  travelBufferMinutes: string;
  packageId: string;
};

const emptyForm: AppointmentFormState = {
  clientId: "",
  serviceId: "",
  serviceName: "",
  date: localDateKey(new Date()),
  startTime: "09:00",
  durationMinutes: "60",
  price: "0",
  notes: "",
  status: "Prenotato",
  reminderMinutes: "1440",
  locationType: "centro",
  room: "",
  operatorId: "",
  operatorName: "",
  address: "",
  travelBufferMinutes: "20",
  packageId: ""
};

const statuses: AppointmentStatus[] = ["Prenotato", "Confermato", "Completato", "Annullato"];

function toDateTime(date: string, time: string) {
  return new Date(`${date}T${time}:00`);
}

function formatDate(timestamp: Timestamp) {
  return new Intl.DateTimeFormat("it-IT", {
    weekday: "short",
    day: "2-digit",
    month: "short"
  }).format(timestamp.toDate());
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(value || 0);
}

function appointmentToForm(appointment: AppointmentItem): AppointmentFormState {
  return {
    clientId: appointment.clientId,
    serviceId: appointment.serviceId ?? "",
    serviceName: appointment.serviceName,
    date: localDateKey(appointment.date.toDate()),
    startTime: appointment.startTime,
    durationMinutes: String(appointment.durationMinutes),
    price: String(appointment.price),
    notes: appointment.notes ?? "",
    status: appointment.status,
    reminderMinutes: String(appointment.reminderMinutes ?? 0),
    locationType: appointment.locationType ?? "centro",
    room: appointment.room ?? "",
    operatorId: appointment.operatorId ?? "",
    operatorName: appointment.operatorName ?? "",
    address: appointment.address ?? "",
    travelBufferMinutes: String(appointment.travelBufferMinutes ?? 20),
    packageId: appointment.packageId ?? ""
  };
}

export function AppointmentsManager({ androidChromeHidden = false }: { androidChromeHidden?: boolean }) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [packages, setPackages] = useState<PackageItem[]>([]);
  const [operators, setOperators] = useState<OperatorItem[]>([]);
  const [form, setForm] = useState<AppointmentFormState>(emptyForm);
  const [editingAppointmentId, setEditingAppointmentId] = useState<string | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [openMenuAppointmentId, setOpenMenuAppointmentId] = useState<string | null>(null);
  const [appointmentToDelete, setAppointmentToDelete] = useState<AppointmentItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const paths = useMemo(
    () =>
      user
        ? {
            appointments: appointmentsPath(user.uid),
            clients: clientsPath(user.uid),
            services: servicesPath(user.uid),
            packages: treatmentPackagesPath(user.uid)
          }
        : null,
    [user]
  );

  useEffect(() => {
    if (!user || !paths) {
      return;
    }

    const unsubscribers = [
      onSnapshot(
        query(collection(db, paths.appointments), orderBy("date", "asc"), limit(200)),
        (snapshot) => {
          setAppointments(snapshot.docs.map((item) => ({ id: item.id, ...(item.data() as AppointmentDocument) })));
          setIsLoading(false);
        },
        (snapshotError) => {
          console.error("Appointments subscription failed", snapshotError);
          setError("Non siamo riusciti a caricare l'agenda.");
          setIsLoading(false);
        }
      ),
      onSnapshot(query(collection(db, paths.clients), orderBy("name", "asc"), limit(500)), (snapshot) => {
        setClients(snapshot.docs.map((item) => ({ id: item.id, ...(item.data() as ClientDocument) })));
      }),
      onSnapshot(query(collection(db, paths.services), orderBy("name", "asc"), limit(200)), (snapshot) => {
        setServices(snapshot.docs.map((item) => ({ id: item.id, ...(item.data() as ServiceDocument) })));
      }),
      onSnapshot(query(collection(db, paths.packages), orderBy("createdAt", "desc"), limit(300)), (snapshot) => {
        setPackages(snapshot.docs.map((item) => ({ id: item.id, ...(item.data() as TreatmentPackageDocument) })));
      }),
      onSnapshot(collection(db, `novabeautyUsers/${user.uid}/operators`), (snapshot) => {
        setOperators(snapshot.docs.map((item) => ({ id: item.id, ...(item.data() as Omit<OperatorItem, "id">) })));
      })
    ];

    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [paths, user]);

  function updateField(field: keyof AppointmentFormState, value: string) {
    setForm((current) => {
      if (field === "serviceId") {
        const selectedService = services.find((service) => service.id === value);
        return {
          ...current,
          serviceId: value,
          serviceName: selectedService?.name ?? current.serviceName,
          durationMinutes:
            selectedService?.durationMinutes != null && selectedService.durationMinutes > 0
              ? String(selectedService.durationMinutes)
              : "",
          price: selectedService && typeof selectedService.price === "number" ? String(selectedService.price) : current.price
        };
      }

      if (field === "clientId") return { ...current, clientId: value, packageId: "" };
      return { ...current, [field]: value };
    });
    setSuccess("");
  }

  const eligiblePackages = useMemo(() => {
    const appointmentDate = form.date ? toDateTime(form.date, form.startTime || "12:00") : new Date();
    return packages.filter((item) => isPackageEligibleForClient(item, form.clientId, appointmentDate));
  }, [form.clientId, form.date, form.startTime, packages]);

  function hasConflict(startTime: string, durationMinutes: number, excludeAppointmentId?: string) {
    const relevant = appointments.filter((appointment) => {
      if (form.locationType !== "centro") return true;
      const sameRoom = Boolean(form.room.trim() && appointment.room && form.room.trim() === appointment.room);
      const sameOperator = Boolean(
        (form.operatorId && appointment.operatorId && form.operatorId === appointment.operatorId) ||
          (form.operatorName.trim() && appointment.operatorName && form.operatorName.trim() === appointment.operatorName)
      );
      return (!form.room.trim() && !form.operatorId && !form.operatorName.trim()) || (!appointment.room && !appointment.operatorId && !appointment.operatorName) || sameRoom || sameOperator;
    });
    return Boolean(
      findAppointmentConflict(
        relevant.map((appointment) => ({
          id: appointment.id,
          date: localDateKey(appointment.date.toDate()),
          time: appointment.startTime,
          durationMinutes: appointment.durationMinutes + (appointment.locationType === "domicilio" ? appointment.travelBufferMinutes ?? 0 : 0),
          status: appointment.status
        })),
        {
          date: form.date,
          time: startTime,
          durationMinutes: durationMinutes + (form.locationType === "domicilio" ? Number(form.travelBufferMinutes || 0) : 0)
        },
        excludeAppointmentId
      )
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!user || !paths) {
      setError("Sessione non valida. Accedi di nuovo.");
      return;
    }

    const selectedClient = clients.find((client) => client.id === form.clientId);
    const durationMinutes = Number(form.durationMinutes);
    const price = Number(form.price || 0);
    const serviceName = form.serviceName.trim();

    if (!selectedClient || !serviceName || !form.date || !form.startTime || !durationMinutes) {
      setError("Compila cliente, servizio, data, ora e durata.");
      return;
    }

    const selectedPackage = form.packageId ? packages.find((item) => item.id === form.packageId) : undefined;
    const existingForPackage = editingAppointmentId
      ? appointments.find((appointment) => appointment.id === editingAppointmentId)
      : undefined;
    const packageAlreadyDeducted = Boolean(
      existingForPackage?.packageId === form.packageId && existingForPackage?.packageSessionDeductedAt
    );
    if (form.packageId && !selectedPackage) {
      setError("Pacchetto selezionato non trovato. Scegline un altro o scollegalo.");
      return;
    }
    if (
      selectedPackage &&
      !packageAlreadyDeducted &&
      !isPackageEligibleForClient(selectedPackage, selectedClient.id, toDateTime(form.date, form.startTime))
    ) {
      setError("Questo pacchetto non è utilizzabile per la cliente selezionata: controlla sedute residue e scadenza.");
      return;
    }

    if (hasConflict(form.startTime, durationMinutes, editingAppointmentId ?? undefined)) {
      setError("Esiste gia un appuntamento in questa fascia oraria.");
      return;
    }

    setIsSubmitting(true);
    setError("");
    setSuccess("");

    const endTime = appointmentEndTime(form.startTime, durationMinutes) ?? form.startTime;
    const appointmentDate = Timestamp.fromDate(toDateTime(form.date, form.startTime));
    const clientNameSnapshot = `${selectedClient.name} ${selectedClient.surname ?? ""}`.trim();
    const existingAppointment = editingAppointmentId
      ? appointments.find((appointment) => appointment.id === editingAppointmentId)
      : undefined;
    const shouldCompleteWithStock =
      form.status === "Completato" &&
      (!existingAppointment?.stockDeductedAt ||
        Boolean(form.packageId && !existingAppointment?.packageSessionDeductedAt));
    const appointmentPayload = {
      ownerId: user.uid,
      date: appointmentDate,
      clientId: selectedClient.id,
      clientNameSnapshot,
      serviceName,
      serviceId: form.serviceId || null,
      price,
      startTime: form.startTime,
      endTime,
      durationMinutes,
      notes: form.notes.trim() || null,
      status: shouldCompleteWithStock ? "Confermato" as AppointmentStatus : form.status,
      reminderMinutes: Number(form.reminderMinutes || 0),
      locationType: form.locationType,
      room: form.locationType === "centro" ? form.room.trim() || null : null,
      operatorId: form.locationType === "centro" ? form.operatorId || null : null,
      operatorName:
        form.locationType === "centro"
          ? operators.find((operator) => operator.id === form.operatorId)?.displayName ||
            form.operatorName.trim() ||
            null
          : null,
      address: form.locationType === "domicilio" ? form.address.trim() || null : null,
      travelBufferMinutes: form.locationType === "domicilio" ? Math.max(0, Math.min(180, Number(form.travelBufferMinutes || 0))) : 0,
      packageId: form.packageId.trim() || null,
      packageNameSnapshot: selectedPackage?.name ?? null,
      updatedAt: serverTimestamp()
    };

    try {
      let savedAppointmentId = editingAppointmentId;
      if (editingAppointmentId) {
        await updateDoc(doc(db, paths.appointments, editingAppointmentId), appointmentPayload);
        setSuccess("Appuntamento aggiornato correttamente.");
        showToast("Appuntamento aggiornato correttamente.");
      } else {
        const appointmentRef = doc(collection(db, paths.appointments));
        savedAppointmentId = appointmentRef.id;
        await setDoc(appointmentRef, {
          ...appointmentPayload,
          syncId: appointmentRef.id,
          notificationIdentifier: null,
          createdAt: serverTimestamp()
        });

        await createNotification({
          userId: user.uid,
          title: "Nuovo appuntamento",
          description: `${clientNameSnapshot} - ${serviceName} - ${form.date} ${form.startTime}`,
          type: "appointment",
          priority: "normal",
          action: "/appointments"
        });

        setSuccess("Appuntamento creato correttamente.");
        showToast("Appuntamento creato correttamente.");
      }

      if (shouldCompleteWithStock && savedAppointmentId) {
        const result = await completeAppointmentWithStock(user.uid, savedAppointmentId);
        setSuccess(
          `Appuntamento completato e prodotti scaricati. Costo prodotti ${formatCurrency(result.productCost)}.${
            result.packageRemainingAfter != null ? ` Sedute pacchetto residue: ${result.packageRemainingAfter}.` : ""
          }`
        );
      }
      setForm(emptyForm);
      setEditingAppointmentId(null);
      setIsFormOpen(false);
    } catch (saveError) {
      console.error("Appointment save failed", saveError);
      const message = saveError instanceof Error ? saveError.message : "Operazione non riuscita.";
      setError(shouldCompleteWithStock ? `Appuntamento salvato ma non completato: ${message}` : message);
      showToast(message, "error");
    } finally {
      setIsSubmitting(false);
    }
  }

  function openCreateForm() {
    setEditingAppointmentId(null);
    setForm(emptyForm);
    setError("");
    setSuccess("");
    setIsFormOpen(true);
  }

  function openEditAppointment(appointment: AppointmentItem) {
    setEditingAppointmentId(appointment.id);
    setForm(appointmentToForm(appointment));
    setError("");
    setSuccess("");
    setIsFormOpen(true);
  }

  function duplicateAppointment(appointment: AppointmentItem) {
    setEditingAppointmentId(null);
    setForm({
      ...appointmentToForm(appointment),
      status: "Prenotato"
    });
    setError("");
    setSuccess("");
    setIsFormOpen(true);
  }

  function requestDeleteAppointment(appointment: AppointmentItem) {
    setAppointmentToDelete(appointment);
  }

  async function confirmDeleteAppointment() {
    if (!paths || !appointmentToDelete) {
      return;
    }

    setIsDeleting(true);

    try {
      await deleteDoc(doc(db, paths.appointments, appointmentToDelete.id));
      showToast("Appuntamento eliminato");
      setAppointmentToDelete(null);

      if (editingAppointmentId === appointmentToDelete.id) {
        setEditingAppointmentId(null);
        setForm(emptyForm);
        setIsFormOpen(false);
      }
    } catch (deleteError) {
      console.error("Appointment delete failed", deleteError);
      showToast("Impossibile eliminare l'appuntamento.", "error");
    } finally {
      setIsDeleting(false);
    }
  }

  async function updateStatus(appointment: AppointmentItem, status: AppointmentStatus) {
    if (!user || !paths) return;
    setError("");
    try {
      if (status === "Completato") {
        const result = await completeAppointmentWithStock(user.uid, appointment.id);
        setSuccess(result.alreadyCompleted
          ? "Appuntamento già completato: nessuno scarico duplicato."
          : `Appuntamento completato e prodotti scaricati. Costo prodotti ${formatCurrency(result.productCost)}.${
              result.packageRemainingAfter != null ? ` Sedute pacchetto residue: ${result.packageRemainingAfter}.` : ""
            }`);
        showToast("Appuntamento completato e magazzino aggiornato.");
        return;
      }
      await updateDoc(doc(db, paths.appointments, appointment.id), {
        status,
        updatedAt: serverTimestamp()
      });
      showToast("Stato appuntamento aggiornato.");
    } catch (statusError) {
      console.error("Appointment status update failed", statusError);
      const message = statusError instanceof Error ? statusError.message : "Stato non aggiornato.";
      setError(message);
      showToast(message, "error");
    }
  }

  return (
    <div className={cn("space-y-5", androidChromeHidden && "android-manager-compact")}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[14px] text-beauty-muted">Agenda reale salvata in Firestore.</p>
        <PrimaryButton type="button" onClick={openCreateForm}>
          <CalendarPlus className="size-5" aria-hidden="true" />
          Nuovo appuntamento
        </PrimaryButton>
      </div>

      {isFormOpen ? (
        <Card className="space-y-5">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-[20px] font-semibold">{editingAppointmentId ? "Modifica appuntamento" : "Crea appuntamento"}</h2>
              <p className="mt-1 text-[14px] text-beauty-muted">Il controllo conflitti usa gli appuntamenti gia presenti nella stessa giornata.</p>
            </div>
            <SecondaryButton
              type="button"
              className="h-10 px-3"
              onClick={() => {
                setIsFormOpen(false);
                setEditingAppointmentId(null);
                setForm(emptyForm);
              }}
            >
              <X className="size-4" aria-hidden="true" />
            </SecondaryButton>
          </div>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block space-y-2 text-[15px] font-medium">
                <span>Cliente</span>
                <select className="h-11 w-full rounded-beauty border border-beauty-border bg-beauty-card px-3 text-beauty-text outline-none" value={form.clientId} onChange={(event) => updateField("clientId", event.target.value)} required>
                  <option value="">Seleziona cliente</option>
                  {clients.map((client) => (
                    <option key={client.id} value={client.id}>{`${client.name} ${client.surname ?? ""}`.trim()}</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-2 text-[15px] font-medium">
                <span>Servizio</span>
                <select className="h-11 w-full rounded-beauty border border-beauty-border bg-beauty-card px-3 text-beauty-text outline-none" value={form.serviceId} onChange={(event) => updateField("serviceId", event.target.value)}>
                  <option value="">Servizio libero</option>
                  {services.map((service) => (
                    <option key={service.id} value={service.id}>{service.name}</option>
                  ))}
                </select>
              </label>
              <FormField label="Nome servizio" name="serviceName" value={form.serviceName} onChange={(event) => updateField("serviceName", event.target.value)} required />
              <FormField label="Data" name="date" type="date" value={form.date} onChange={(event) => updateField("date", event.target.value)} required />
              <FormField label="Ora" name="startTime" type="time" value={form.startTime} onChange={(event) => updateField("startTime", event.target.value)} required />
              <FormField label="Durata minuti" name="durationMinutes" type="number" min={15} step={15} value={form.durationMinutes} onChange={(event) => updateField("durationMinutes", event.target.value)} required />
              <label className="block space-y-2 text-[15px] font-medium">
                <span>Promemoria</span>
                <select className="h-11 w-full rounded-beauty border border-beauty-border bg-beauty-card px-3 text-beauty-text outline-none" value={form.reminderMinutes} onChange={(event) => updateField("reminderMinutes", event.target.value)}>
                  <option value="0">Nessun promemoria</option>
                  <option value="60">1 ora prima</option>
                  <option value="180">3 ore prima</option>
                  <option value="1440">1 giorno prima</option>
                  <option value="2880">2 giorni prima</option>
                </select>
                <span className="block text-[12px] font-normal text-beauty-muted">Preferenza salvata sull&apos;appuntamento; l&apos;invio automatico richiede il servizio promemoria server.</span>
              </label>
              <FormField label="Prezzo" name="price" type="number" min={0} step="0.01" value={form.price} onChange={(event) => updateField("price", event.target.value)} />
              <label className="block space-y-2 text-[15px] font-medium">
                <span>Luogo trattamento</span>
                <select className="h-11 w-full rounded-beauty border border-beauty-border bg-beauty-card px-3 text-beauty-text outline-none" value={form.locationType} onChange={(event) => updateField("locationType", event.target.value)}>
                  <option value="centro">Centro estetico</option>
                  <option value="studio">Casa / studio estetista</option>
                  <option value="domicilio">Domicilio cliente</option>
                </select>
              </label>
              {form.locationType === "centro" ? (
                <>
                  <FormField label="Cabina" name="room" value={form.room} onChange={(event) => updateField("room", event.target.value)} placeholder="Cabina 1" />
                  <label className="block space-y-2 text-[15px] font-medium">
                    <span>Operatrice</span>
                    <select className="h-12 w-full rounded-beauty border border-beauty-border bg-beauty-card px-3 text-beauty-text outline-none" value={form.operatorId} onChange={(event) => updateField("operatorId", event.target.value)}>
                      <option value="">Titolare / da assegnare</option>
                      {operators.filter((operator) => operator.status !== "disabled" || operator.id === form.operatorId).map((operator) => (
                        <option key={operator.id} value={operator.id}>
                          {operator.displayName || operator.email}{operator.status === "invited" ? " (invitata)" : operator.status === "disabled" ? " (disattivata)" : ""}
                        </option>
                      ))}
                    </select>
                    <span className="block text-[12px] font-normal text-beauty-muted">
                      {operators.length === 0 ? "Nessuna dipendente ancora: invitala in Studio → Dipendenti." : "La dipendente vedrà questo appuntamento nella sua vista."}
                    </span>
                  </label>
                </>
              ) : null}
              {form.locationType === "domicilio" ? (
                <>
                  <FormField label="Indirizzo cliente" name="address" value={form.address} onChange={(event) => updateField("address", event.target.value)} placeholder="Via, civico, città" />
                  <FormField label="Spostamento dopo (minuti)" name="travelBufferMinutes" type="number" min={0} max={180} step={5} value={form.travelBufferMinutes} onChange={(event) => updateField("travelBufferMinutes", event.target.value)} />
                </>
              ) : null}
              <label className="block space-y-2 text-[15px] font-medium">
                <span>Pacchetto sedute (facoltativo)</span>
                <select className="h-12 w-full rounded-beauty border border-beauty-border bg-beauty-card px-3 text-beauty-text outline-none disabled:opacity-60" value={form.packageId} onChange={(event) => updateField("packageId", event.target.value)} disabled={!form.clientId}>
                  <option value="">{form.clientId ? "Nessun pacchetto" : "Prima seleziona la cliente"}</option>
                  {eligiblePackages.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} · {packageRemainingSessions(item)} sedute residue
                    </option>
                  ))}
                  {form.packageId && !eligiblePackages.some((item) => item.id === form.packageId) ? (
                    <option value={form.packageId}>Pacchetto collegato non più utilizzabile</option>
                  ) : null}
                </select>
                <span className="block text-[12px] font-normal text-beauty-muted">
                  {form.clientId && eligiblePackages.length === 0
                    ? "Nessun pacchetto attivo per questa cliente. Crealo in Studio → Pacchetti sedute."
                    : "Al completamento verrà scalata una seduta, una sola volta."}
                </span>
              </label>
            </div>
            <TextAreaField label="Note" name="notes" value={form.notes} onChange={(event) => updateField("notes", event.target.value)} />
            {error ? <ErrorMessage message={error} /> : null}
            <PrimaryButton type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Salvataggio..." : editingAppointmentId ? "Salva modifiche" : "Crea appuntamento"}
            </PrimaryButton>
          </form>
        </Card>
      ) : null}

      {success ? <SuccessMessage message={success} /> : null}

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : appointments.length === 0 ? (
        <EmptyState title="Nessun appuntamento" description="Crea il primo appuntamento per iniziare a popolare l'agenda." />
      ) : (
        <div className="space-y-3">
          {appointments.map((appointment) => (
            <Card key={appointment.id} className="relative flex flex-col gap-4 pr-3 sm:flex-row sm:items-center sm:justify-between">
              <AppointmentCardMenu
                appointment={appointment}
                isOpen={openMenuAppointmentId === appointment.id}
                onToggle={setOpenMenuAppointmentId}
                onEdit={openEditAppointment}
                onDuplicate={duplicateAppointment}
                onDelete={requestDeleteAppointment}
              />
              <div className="flex min-w-0 gap-3 pr-10">
                <IconBadge icon={Clock} tone={appointment.status === "Completato" ? "mint" : "primary"} />
                <div>
                  <p className="text-[16px] font-bold">{appointment.clientNameSnapshot}</p>
                  <p className="text-[13px] text-beauty-muted">
                    {formatDate(appointment.date)} - {appointment.startTime}-{appointment.endTime} - {appointment.serviceName}
                  </p>
                  <p className="mt-1 text-[12px] text-beauty-subtle">
                    {appointment.durationMinutes} min - {formatCurrency(appointment.price)} - {appointment.locationType === "domicilio" ? `Domicilio${appointment.address ? `: ${appointment.address}` : ""}, spostamento ${appointment.travelBufferMinutes ?? 0} min` : appointment.locationType === "studio" ? "Casa/studio" : `${appointment.room ?? "Cabina da assegnare"}, ${appointment.operatorName ?? "operatrice da assegnare"}`} - {appointment.reminderMinutes ? `Promemoria ${appointment.reminderMinutes >= 1440 ? `${appointment.reminderMinutes / 1440} giorno/i prima` : `${appointment.reminderMinutes} minuti prima`}` : "Promemoria disattivato"} - {appointment.notes ?? "Nessuna nota"}
                  </p>
                  {appointment.packageId ? (
                    <p className="mt-2 inline-flex rounded-full bg-beauty-primary/12 px-3 py-1 text-[12px] font-bold text-beauty-primary">
                      {appointment.packageNameSnapshot || "Pacchetto sedute"}
                      {appointment.packageSessionDeductedAt
                        ? ` · seduta scalata${appointment.packageRemainingAfter != null ? `, ${appointment.packageRemainingAfter} residue` : ""}`
                        : " · seduta da scalare al completamento"}
                    </p>
                  ) : null}
                  {appointment.startedAt && appointment.status !== "Completato" ? (
                    <p className="mt-2 inline-flex rounded-full bg-beauty-mint/15 px-3 py-1 text-[12px] font-bold text-beauty-mint">Trattamento iniziato dalla dipendente</p>
                  ) : null}
                  {appointment.issueNote ? (
                    <p className="mt-2 rounded-[14px] border border-beauty-danger/30 bg-beauty-danger/10 px-3 py-2 text-[13px] font-semibold text-beauty-danger">
                      Segnalazione{appointment.operatorName ? ` di ${appointment.operatorName}` : ""}: {appointment.issueNote}
                      {appointment.issueDelayMinutes ? ` · ritardo ${appointment.issueDelayMinutes} min` : ""}
                    </p>
                  ) : null}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {statuses.map((status) => (
                  <SecondaryButton key={status} type="button" className="h-9 px-3 text-[13px]" onClick={() => updateStatus(appointment, status)}>
                    {status === appointment.status ? <CheckCircle2 className="size-4" aria-hidden="true" /> : null}
                    {status}
                  </SecondaryButton>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(appointmentToDelete)}
        title="Eliminare questo appuntamento?"
        description="L'operazione è definitiva e non può essere annullata."
        confirmLabel="Elimina"
        isConfirming={isDeleting}
        onConfirm={() => void confirmDeleteAppointment()}
        onCancel={() => {
          if (!isDeleting) {
            setAppointmentToDelete(null);
          }
        }}
      />
    </div>
  );
}
