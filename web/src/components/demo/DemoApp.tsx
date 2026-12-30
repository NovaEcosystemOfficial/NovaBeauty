"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  calculateDemoStats,
  completeDemoAppointment,
  demoProductToInventory,
  createDemoState,
  DEMO_STORAGE_KEY,
  demoAppointmentStatuses,
  findDemoAppointmentConflict,
  getEmployeeAppointments,
  getDemoClientsToRecall,
  getDemoPackageAlerts,
  getNextDemoAppointment,
  markDemoIntroSeen,
  shouldShowDemoIntro,
  packageRemainingSessions,
  parseDemoState,
  searchDemoClients,
  whatsappRecallUrl,
  whatsappReminderUrl,
  type DemoAppointment,
  type DemoAppointmentLocation,
  type DemoAppointmentStatus,
  type DemoBusiness,
  type DemoRole,
  type DemoState,
  type DemoWorkLocation
} from "@/lib/demo/demo-data";
import { DemoInventory, DemoServiceRecipeEditor } from "@/components/demo/DemoInventory";
import { DemoEmployeeView, DemoIntro, DemoRoleWizard } from "@/components/demo/DemoRoleExperience";
import { planServiceConsumption, serviceMargin } from "@/lib/magazzino/inventory";
import { appointmentEndTime } from "@/lib/scheduling/appointment-conflicts";
import { routes } from "@/lib/constants/routes";

type DemoTab = "dashboard" | "agenda" | "clienti" | "servizi" | "magazzino" | "statistiche";
const tabs: { id: DemoTab; label: string }[] = [
  { id: "dashboard", label: "Dashboard" },
  { id: "agenda", label: "Agenda" },
  { id: "clienti", label: "Clienti" },
  { id: "servizi", label: "Servizi" },
  { id: "magazzino", label: "Magazzino" },
  { id: "statistiche", label: "Statistiche" }
];

const inputClass =
  "min-h-12 w-full rounded-[14px] border border-beauty-border bg-beauty-surface px-4 py-3 text-base text-beauty-text outline-none transition focus:border-beauty-primary focus:ring-2 focus:ring-beauty-ring/50";
const cardClass = "rounded-beauty-lg border border-beauty-border bg-beauty-surface p-5 shadow-beauty-soft";
const primaryButton =
  "inline-flex min-h-12 items-center justify-center rounded-[15px] bg-beauty-primary px-5 py-3 font-semibold text-white shadow-beauty-soft transition hover:-translate-y-0.5 focus:outline-none focus:ring-2 focus:ring-beauty-ring focus:ring-offset-2 active:translate-y-0";
const secondaryButton =
  "inline-flex min-h-11 items-center justify-center rounded-full border border-beauty-border bg-beauty-surface px-4 py-2 font-semibold transition hover:border-beauty-primary focus:outline-none focus:ring-2 focus:ring-beauty-ring";

function todayIso() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function currentTime() {
  const date = new Date();
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}
function money(value: number) {
  return new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(value);
}
function formatDate(value: string) {
  return new Intl.DateTimeFormat("it-IT", { weekday: "short", day: "numeric", month: "short" }).format(
    new Date(`${value}T12:00:00`)
  );
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-2 text-sm font-semibold">
      <span>{label}</span>
      {children}
    </label>
  );
}
function EmptyState({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-beauty border border-dashed border-beauty-border bg-beauty-card px-5 py-8 text-center">
      <p className="font-bold">{title}</p>
      <p className="mt-1 text-sm text-beauty-muted">{text}</p>
    </div>
  );
}

export function DemoApp() {
  const [state, setState] = useState<DemoState>(() => createDemoState());
  const [hydrated, setHydrated] = useState(false);
  const [tab, setTab] = useState<DemoTab>("dashboard");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [businessName, setBusinessName] = useState(state.business.name);
  const [businessMode, setBusinessMode] = useState<DemoBusiness["mode"]>(state.business.mode);
  const [workLocation, setWorkLocation] = useState<DemoWorkLocation>(state.business.workLocation);
  const [openingTime, setOpeningTime] = useState(state.business.openingTime);
  const [closingTime, setClosingTime] = useState(state.business.closingTime);
  const [travelBuffer, setTravelBuffer] = useState(String(state.business.defaultTravelBufferMinutes));
  const [roomsText, setRoomsText] = useState(state.business.rooms.join(", "));
  const [operatorsText, setOperatorsText] = useState(state.business.operators.join(", "));

  const [clientSearch, setClientSearch] = useState("");
  const [editingClientId, setEditingClientId] = useState<string | null>(null);
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientNotes, setClientNotes] = useState("");
  const [clientAllergies, setClientAllergies] = useState("");
  const [clientContraindications, setClientContraindications] = useState("");
  const [clientHealthNotes, setClientHealthNotes] = useState("");
  const [clientPreferences, setClientPreferences] = useState("");
  const [clientNextRecall, setClientNextRecall] = useState("");
  const [packageClient, setPackageClient] = useState("client-1");
  const [packageService, setPackageService] = useState("service-1");
  const [packageName, setPackageName] = useState("");
  const [packageSessions, setPackageSessions] = useState("5");
  const [packagePrice, setPackagePrice] = useState("250");
  const [packageExpiry, setPackageExpiry] = useState("");

  const [editingAppointmentId, setEditingAppointmentId] = useState<string | null>(null);
  const [appointmentClient, setAppointmentClient] = useState("client-1");
  const [appointmentService, setAppointmentService] = useState("service-1");
  const [appointmentDate, setAppointmentDate] = useState(todayIso());
  const [appointmentTime, setAppointmentTime] = useState("12:00");
  const [appointmentNotes, setAppointmentNotes] = useState("");
  const [appointmentLocation, setAppointmentLocation] = useState<DemoAppointmentLocation>("centro");
  const [appointmentRoom, setAppointmentRoom] = useState(state.business.rooms[0] ?? "");
  const [appointmentOperator, setAppointmentOperator] = useState(state.business.operators[0] ?? "");
  const [appointmentAddress, setAppointmentAddress] = useState("");
  const [appointmentTravel, setAppointmentTravel] = useState(String(state.business.defaultTravelBufferMinutes));
  const [appointmentPackage, setAppointmentPackage] = useState("");
  const [agendaDateFilter, setAgendaDateFilter] = useState("");
  const [agendaStatusFilter, setAgendaStatusFilter] = useState<"Tutti" | DemoAppointmentStatus>("Tutti");

  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [serviceName, setServiceName] = useState("");
  const [serviceDuration, setServiceDuration] = useState("60");
  const [servicePrice, setServicePrice] = useState("45");
  const [serviceCategory, setServiceCategory] = useState("Viso");
  const [serviceRecallDays, setServiceRecallDays] = useState("");

  const [pendingCompletionId, setPendingCompletionId] = useState<string | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [introOpen, setIntroOpen] = useState(false);
  const [employeeFallbackState, setEmployeeFallbackState] = useState<DemoState>(() => {
    const fresh = createDemoState();
    fresh.demoRole = "employee";
    fresh.introSeen = true;
    fresh.onboardingCompleted = true;
    return fresh;
  });
  useEffect(() => {
    const saved = parseDemoState(window.localStorage.getItem(DEMO_STORAGE_KEY));
    const savedFallback = parseDemoState(window.localStorage.getItem("novabeauty-demo-francesca-v1"));
    if (savedFallback) setEmployeeFallbackState(savedFallback);
    if (saved) {
      setState(saved);
      setBusinessName(saved.business.name);
      setBusinessMode(saved.business.mode);
      setWorkLocation(saved.business.workLocation);
      setOpeningTime(saved.business.openingTime);
      setClosingTime(saved.business.closingTime);
      setTravelBuffer(String(saved.business.defaultTravelBufferMinutes));
      setRoomsText(saved.business.rooms.join(", "));
      setOperatorsText(saved.business.operators.join(", "));
      setAppointmentClient(saved.clients[0]?.id ?? "");
      setAppointmentService(saved.services[0]?.id ?? "");
      setAppointmentLocation(saved.business.mode === "Centro estetico" ? "centro" : saved.business.workLocation === "domicilio" ? "domicilio" : "studio");
      setAppointmentRoom(saved.business.rooms[0] ?? "");
      setAppointmentOperator(saved.business.operators[0] ?? "");
      setAppointmentTravel(String(saved.business.defaultTravelBufferMinutes));
      setPackageClient(saved.clients[0]?.id ?? "");
      setPackageService(saved.services[0]?.id ?? "");
    }
    setIntroOpen(!saved || shouldShowDemoIntro(saved));
    setWizardOpen(Boolean(saved?.introSeen && !saved.demoRole));
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
  }, [hydrated, state]);

  useEffect(() => {
    if (hydrated) {
      window.localStorage.setItem("novabeauty-demo-francesca-v1", JSON.stringify(employeeFallbackState));
    }
  }, [employeeFallbackState, hydrated]);

  const stats = useMemo(() => calculateDemoStats(state, todayIso()), [state]);
  const clientById = useMemo(() => new Map(state.clients.map((client) => [client.id, client])), [state.clients]);
  const serviceById = useMemo(() => new Map(state.services.map((service) => [service.id, service])), [state.services]);
  const sortedAppointments = useMemo(
    () => [...state.appointments].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)),
    [state.appointments]
  );
  const filteredAppointments = sortedAppointments.filter(
    (appointment) =>
      (!agendaDateFilter || appointment.date === agendaDateFilter) &&
      (agendaStatusFilter === "Tutti" || appointment.status === agendaStatusFilter)
  );
  const visibleClients = searchDemoClients(state.clients, clientSearch);
  const nextAppointment = getNextDemoAppointment(state, todayIso(), currentTime());
  const recalls = getDemoClientsToRecall(state, todayIso());
  const lowStock = state.products.filter((product) => product.quantity <= product.threshold);
  const packageAlerts = getDemoPackageAlerts(state, todayIso());
  const availablePackages = state.packages.filter(
    (item) =>
      item.clientId === appointmentClient &&
      item.serviceId === appointmentService &&
      packageRemainingSessions(item) > 0 &&
      (!item.expiresAt || item.expiresAt >= appointmentDate)
  );

  function announce(text: string) {
    setError("");
    setMessage(text);
  }
  function fail(text: string) {
    setMessage("");
    setError(text);
  }

  function completeOnboarding(event: FormEvent) {
    event.preventDefault();
    if (!businessName.trim()) return fail("Inserisci il nome del centro o il tuo nome professionale.");
    if (closingTime <= openingTime) return fail("L’orario di chiusura deve essere dopo l’apertura.");
    const parsedTravel = Number(travelBuffer);
    if (!Number.isFinite(parsedTravel) || parsedTravel < 0 || parsedTravel > 180) {
      return fail("Il tempo di spostamento deve essere tra 0 e 180 minuti.");
    }
    const rooms = [...new Set(roomsText.split(",").map((item) => item.trim()).filter(Boolean))];
    const operators = [...new Set(operatorsText.split(",").map((item) => item.trim()).filter(Boolean))];
    if (businessMode === "Centro estetico" && (!rooms.length || !operators.length)) {
      return fail("Per un centro estetico indica almeno una cabina e un’operatrice.");
    }
    const nextWorkLocation = businessMode === "Centro estetico" ? "studio" : workLocation;
    setState((current) => ({
      ...current,
      onboardingCompleted: true,
      business: {
        name: businessName.trim(),
        mode: businessMode,
        workLocation: nextWorkLocation,
        openingTime,
        closingTime,
        defaultTravelBufferMinutes: Math.round(parsedTravel),
        rooms,
        operators
      }
    }));
    setAppointmentLocation(businessMode === "Centro estetico" ? "centro" : nextWorkLocation === "domicilio" ? "domicilio" : "studio");
    setAppointmentRoom(rooms[0] ?? "");
    setAppointmentOperator(operators[0] ?? "");
    setAppointmentTravel(String(Math.round(parsedTravel)));
    announce("Setup estetico completato. Puoi modificarlo in qualsiasi momento dalla Dashboard.");
  }

  function businessSetupFields() {
    return (
      <>
        <Field label={businessMode === "Centro estetico" ? "Nome centro estetico" : "Nome professionale"}>
          <input className={inputClass} value={businessName} onChange={(event) => setBusinessName(event.target.value)} required />
        </Field>
        <Field label="Modalità">
          <select className={inputClass} value={businessMode} onChange={(event) => setBusinessMode(event.target.value as DemoBusiness["mode"])}>
            <option>Centro estetico</option>
            <option>Estetista indipendente</option>
          </select>
        </Field>
        {businessMode === "Estetista indipendente" ? (
          <Field label="Dove lavori">
            <select className={inputClass} value={workLocation} onChange={(event) => setWorkLocation(event.target.value as DemoWorkLocation)}>
              <option value="studio">Ricevo a casa / nel mio studio</option>
              <option value="domicilio">Vado a domicilio dalle clienti</option>
              <option value="entrambi">Entrambe le modalità</option>
            </select>
          </Field>
        ) : (
          <>
            <Field label="Cabine (separate da virgola)">
              <input className={inputClass} value={roomsText} onChange={(event) => setRoomsText(event.target.value)} placeholder="Cabina 1, Cabina 2" required />
            </Field>
            <Field label="Operatrici (separate da virgola)">
              <input className={inputClass} value={operatorsText} onChange={(event) => setOperatorsText(event.target.value)} placeholder="Giulia, Martina" required />
            </Field>
          </>
        )}
        <Field label="Inizio giornata">
          <input className={inputClass} type="time" value={openingTime} onChange={(event) => setOpeningTime(event.target.value)} required />
        </Field>
        <Field label="Fine giornata">
          <input className={inputClass} type="time" value={closingTime} onChange={(event) => setClosingTime(event.target.value)} required />
        </Field>
        {businessMode === "Estetista indipendente" && workLocation !== "studio" ? (
          <Field label="Tempo spostamento predefinito (minuti)">
            <input className={inputClass} type="number" min="0" max="180" step="5" value={travelBuffer} onChange={(event) => setTravelBuffer(event.target.value)} required />
          </Field>
        ) : null}
      </>
    );
  }

  function resetClientForm() {
    setEditingClientId(null);
    setClientName("");
    setClientPhone("");
    setClientNotes("");
    setClientAllergies("");
    setClientContraindications("");
    setClientHealthNotes("");
    setClientPreferences("");
    setClientNextRecall("");
  }

  function saveClient(event: FormEvent) {
    event.preventDefault();
    const name = clientName.trim();
    if (name.length < 2) return fail("Inserisci nome e cognome della cliente.");
    const duplicate = state.clients.some(
      (client) =>
        client.id !== editingClientId &&
        client.name.toLocaleLowerCase("it-IT") === name.toLocaleLowerCase("it-IT") &&
        clientPhone.trim() &&
        client.phone.replace(/\D/g, "") === clientPhone.replace(/\D/g, "")
    );
    if (duplicate) return fail("Questa cliente sembra già presente con lo stesso telefono.");
    const payload = {
      name,
      phone: clientPhone.trim(),
      notes: clientNotes.trim(),
      allergies: clientAllergies.trim(),
      contraindications: clientContraindications.trim(),
      healthNotes: clientHealthNotes.trim(),
      preferences: clientPreferences.trim(),
      nextRecallDate: clientNextRecall || null
    };
    if (editingClientId) {
      setState((current) => ({
        ...current,
        clients: current.clients.map((client) => client.id === editingClientId ? { ...client, ...payload } : client)
      }));
      announce("Scheda cliente aggiornata su questo dispositivo.");
    } else {
      const id = `client-${Date.now()}`;
      setState((current) => ({ ...current, clients: [...current.clients, { id, ...payload }] }));
      setAppointmentClient(id);
      setPackageClient(id);
      announce("Cliente aggiunta e salvata su questo dispositivo.");
    }
    resetClientForm();
  }

  function editClient(clientId: string) {
    const client = clientById.get(clientId);
    if (!client) return;
    setEditingClientId(client.id);
    setClientName(client.name);
    setClientPhone(client.phone);
    setClientNotes(client.notes);
    setClientAllergies(client.allergies);
    setClientContraindications(client.contraindications);
    setClientHealthNotes(client.healthNotes);
    setClientPreferences(client.preferences);
    setClientNextRecall(client.nextRecallDate ?? "");
    setTab("clienti");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function addPackage(event: FormEvent) {
    event.preventDefault();
    const sessions = Number(packageSessions);
    const price = Number(packagePrice.replace(",", "."));
    const service = serviceById.get(packageService);
    if (!packageClient || !service) return fail("Seleziona cliente e servizio del pacchetto.");
    if (!Number.isInteger(sessions) || sessions < 1 || sessions > 100) return fail("Le sedute devono essere tra 1 e 100.");
    if (!Number.isFinite(price) || price < 0) return fail("Inserisci un prezzo pacchetto valido.");
    if (packageExpiry && packageExpiry < todayIso()) return fail("La scadenza del pacchetto non può essere nel passato.");
    const id = `package-${Date.now()}`;
    setState((current) => ({
      ...current,
      packages: [
        {
          id,
          clientId: packageClient,
          serviceId: packageService,
          name: packageName.trim() || `${service.name} · ${sessions} sedute`,
          totalSessions: sessions,
          usedSessions: 0,
          price,
          purchasedAt: todayIso(),
          expiresAt: packageExpiry || null,
          notes: ""
        },
        ...current.packages
      ]
    }));
    setPackageName("");
    announce("Pacchetto creato: collegalo agli appuntamenti per scalare le sedute al completamento.");
  }

  function resetAppointmentForm() {
    setEditingAppointmentId(null);
    setAppointmentDate(todayIso());
    setAppointmentTime("12:00");
    setAppointmentNotes("");
    setAppointmentAddress("");
    setAppointmentPackage("");
    setAppointmentTravel(String(state.business.defaultTravelBufferMinutes));
  }

  function saveAppointment(event: FormEvent) {
    event.preventDefault();
    const service = serviceById.get(appointmentService);
    if (!appointmentClient || !service) return fail("Seleziona cliente e servizio.");
    const end = appointmentEndTime(appointmentTime, service.durationMinutes);
    if (!end) return fail("Controlla l’orario dell’appuntamento.");
    if (appointmentTime < state.business.openingTime || end > state.business.closingTime) {
      return fail(
        `L’appuntamento deve rientrare nell’orario ${state.business.openingTime}–${state.business.closingTime}.`
      );
    }
    const parsedTravel = Number(appointmentTravel);
    if (appointmentLocation === "domicilio" && (!Number.isFinite(parsedTravel) || parsedTravel < 0 || parsedTravel > 180)) {
      return fail("Il tempo di spostamento deve essere tra 0 e 180 minuti.");
    }
    if (state.business.mode === "Centro estetico" && (!appointmentRoom || !appointmentOperator)) {
      return fail("Seleziona cabina e operatrice.");
    }
    const conflict = findDemoAppointmentConflict(
      state,
      {
        date: appointmentDate,
        time: appointmentTime,
        serviceId: appointmentService,
        room: appointmentRoom,
        operatorName: appointmentOperator,
        locationType: appointmentLocation,
        travelBufferMinutes: appointmentLocation === "domicilio" ? Math.round(parsedTravel) : 0
      },
      editingAppointmentId ?? undefined
    );
    if (conflict) {
      const conflictClient = clientById.get(conflict.clientId)?.name ?? "un altro cliente";
      const conflictService = serviceById.get(conflict.serviceId);
      return fail(
        `Orario occupato: ${conflictClient}, ${conflictService?.name ?? "servizio"} alle ${conflict.time}${conflict.room ? ` in ${conflict.room}` : ""}${conflict.operatorName ? ` con ${conflict.operatorName}` : ""}. Considera anche lo spostamento e scegli un altro orario o una risorsa libera.`
      );
    }
    if (editingAppointmentId) {
      setState((current) => ({
        ...current,
        appointments: current.appointments.map((appointment) =>
          appointment.id === editingAppointmentId
            ? {
                ...appointment,
                clientId: appointmentClient,
                serviceId: appointmentService,
                date: appointmentDate,
                time: appointmentTime,
                notes: appointmentNotes.trim(),
                locationType: appointmentLocation,
                room: state.business.mode === "Centro estetico" ? appointmentRoom : "",
                operatorName: state.business.mode === "Centro estetico" ? appointmentOperator : "",
                address: appointmentLocation === "domicilio" ? appointmentAddress.trim() : "",
                travelBufferMinutes: appointmentLocation === "domicilio" ? Math.round(parsedTravel) : 0,
                packageId: appointmentPackage || null
              }
            : appointment
        )
      }));
      announce("Appuntamento spostato/aggiornato senza conflitti.");
    } else {
      setState((current) => ({
        ...current,
        appointments: [
          ...current.appointments,
          {
            id: `appointment-${Date.now()}`,
            clientId: appointmentClient,
            serviceId: appointmentService,
            date: appointmentDate,
            time: appointmentTime,
            status: "Prenotato",
            notes: appointmentNotes.trim(),
            locationType: appointmentLocation,
            room: state.business.mode === "Centro estetico" ? appointmentRoom : "",
            operatorName: state.business.mode === "Centro estetico" ? appointmentOperator : "",
            address: appointmentLocation === "domicilio" ? appointmentAddress.trim() : "",
            travelBufferMinutes: appointmentLocation === "domicilio" ? Math.round(parsedTravel) : 0,
            packageId: appointmentPackage || null,
            packageSessionDeductedAt: null,
            stockDeductedAt: null,
            productCostSnapshot: null,
            startedAt: null,
            issueReportedAt: null,
            issueNote: ""
          }
        ]
      }));
      announce("Appuntamento creato. Puoi confermarlo o preparare il promemoria WhatsApp.");
    }
    resetAppointmentForm();
  }

  function editAppointment(appointment: DemoAppointment) {
    setEditingAppointmentId(appointment.id);
    setAppointmentClient(appointment.clientId);
    setAppointmentService(appointment.serviceId);
    setAppointmentDate(appointment.date);
    setAppointmentTime(appointment.time);
    setAppointmentNotes(appointment.notes);
    setAppointmentLocation(appointment.locationType);
    setAppointmentRoom(appointment.room || state.business.rooms[0] || "");
    setAppointmentOperator(appointment.operatorName || state.business.operators[0] || "");
    setAppointmentAddress(appointment.address);
    setAppointmentTravel(String(appointment.travelBufferMinutes || state.business.defaultTravelBufferMinutes));
    setAppointmentPackage(appointment.packageId ?? "");
    setTab("agenda");
    announce("Modifica appuntamento: cambia data, ora, cliente o servizio e salva.");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function updateStatus(id: string, status: DemoAppointmentStatus) {
    if (status === "Completato") {
      setPendingCompletionId(id);
      announce("Controlla i prodotti da scaricare e conferma il completamento.");
      return;
    }
    setState((current) => ({
      ...current,
      appointments: current.appointments.map((appointment) =>
        appointment.id === id ? { ...appointment, status } : appointment
      )
    }));
    announce(`Stato aggiornato: ${status}.`);
  }

  function confirmCompletion() {
    if (!pendingCompletionId) return;
    try {
      setState(completeDemoAppointment(state, pendingCompletionId));
      setPendingCompletionId(null);
      announce("Appuntamento completato e prodotti scaricati una sola volta.");
    } catch (completionError) {
      fail(completionError instanceof Error ? completionError.message : "Completamento non riuscito.");
    }
  }

  function saveService(event: FormEvent) {
    event.preventDefault();
    const duration = Number(serviceDuration);
    const price = Number(servicePrice.replace(",", "."));
    if (serviceName.trim().length < 2) return fail("Inserisci il nome del servizio.");
    if (!Number.isFinite(duration) || duration < 5 || duration > 480) {
      return fail("La durata deve essere tra 5 e 480 minuti.");
    }
    if (!Number.isFinite(price) || price < 0 || price > 10000) return fail("Inserisci un prezzo valido.");
    const recallDays = serviceRecallDays ? Number(serviceRecallDays) : null;
    if (recallDays !== null && (!Number.isInteger(recallDays) || recallDays < 1 || recallDays > 365)) {
      return fail("Il richiamo deve essere tra 1 e 365 giorni, oppure vuoto.");
    }
    if (editingServiceId) {
      setState((current) => ({
        ...current,
        services: current.services.map((service) =>
          service.id === editingServiceId
            ? { ...service, name: serviceName.trim(), category: serviceCategory, durationMinutes: Math.round(duration), price, recallAfterDays: recallDays }
            : service
        )
      }));
      announce("Servizio aggiornato. Agenda e statistiche demo usano i nuovi valori.");
    } else {
      const id = `service-${Date.now()}`;
      setState((current) => ({
        ...current,
        services: [
          ...current.services,
          { id, name: serviceName.trim(), category: serviceCategory, durationMinutes: Math.round(duration), price, recallAfterDays: recallDays, consumptions: [] }
        ]
      }));
      setAppointmentService(id);
      announce("Servizio aggiunto al listino demo.");
    }
    setEditingServiceId(null);
    setServiceName("");
    setServiceDuration("60");
    setServicePrice("45");
    setServiceCategory("Viso");
    setServiceRecallDays("");
  }

  function resetDemo() {
    const fresh = createDemoState();
    fresh.onboardingCompleted = true;
    fresh.business = state.business;
    fresh.demoRole = state.demoRole;
    fresh.introSeen = state.introSeen;
    fresh.employeeName = state.employeeName;
    setState(fresh);
    setAppointmentClient(fresh.clients[0].id);
    setAppointmentService(fresh.services[0].id);
    resetAppointmentForm();
    announce("Dati demo estetici ripristinati, mantenendo il tuo setup.");
  }

  function completeDemoIntro() {
    setState((current) => markDemoIntroSeen(current));
    setIntroOpen(false);
    setWizardOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openDemoIntro() {
    setWizardOpen(false);
    setIntroOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function chooseDemoRole(role: DemoRole) {
    setIntroOpen(false);
    setWizardOpen(false);
    setPendingCompletionId(null);
    setState((current) => {
      const mode = role === "independent" ? "Estetista indipendente" : "Centro estetico";
      return {
        ...current,
        introSeen: true,
        demoRole: role,
        employeeName: "Francesca",
        onboardingCompleted: role === "employee" ? current.onboardingCompleted : true,
        business: {
          ...current.business,
          mode,
          workLocation: mode === "Centro estetico" ? "studio" : current.business.workLocation
        }
      };
    });
    setBusinessMode(role === "independent" ? "Estetista indipendente" : "Centro estetico");
    if (role === "independent") {
      setAppointmentLocation(workLocation === "domicilio" ? "domicilio" : "studio");
      announce("Modalità estetista indipendente attiva: PWA completa sul telefono.");
    } else if (role === "owner") {
      setAppointmentLocation("centro");
      announce("Modalità titolare centro attiva nella demo. Desktop, inviti e sync reali sono ancora da collegare.");
    } else {
      announce("Vista dipendente attiva: solo i suoi appuntamenti di oggi.");
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function appointmentCard(appointment: DemoAppointment, compact = false) {
    const client = clientById.get(appointment.clientId);
    const service = serviceById.get(appointment.serviceId);
    if (!client || !service) return null;
    const end = appointmentEndTime(appointment.time, service.durationMinutes);
    const whatsapp = whatsappReminderUrl(client, appointment, service, state.business.name);
    const open = appointment.status === "Prenotato" || appointment.status === "Confermato";
    return (
      <article key={appointment.id} className={cardClass}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold">{client.name}</h3>
            <p className="mt-1 text-sm text-beauty-muted">
              {service.name} · {formatDate(appointment.date)} · {appointment.time}
              {end ? `–${end}` : ""} · {money(service.price)}
            </p>
            <p className="mt-2 text-sm text-beauty-muted">
              {appointment.locationType === "domicilio"
                ? `A domicilio${appointment.address ? `: ${appointment.address}` : ""} · spostamento ${appointment.travelBufferMinutes} min`
                : appointment.locationType === "studio"
                  ? "Ricevi a casa / studio"
                  : `${appointment.room || "Cabina da assegnare"} · ${appointment.operatorName || "Operatrice da assegnare"}`}
              {appointment.packageId ? (() => {
                const treatmentPackage = state.packages.find((item) => item.id === appointment.packageId);
                return treatmentPackage ? ` · ${treatmentPackage.name}: ${packageRemainingSessions(treatmentPackage)} sedute residue` : "";
              })() : ""}
            </p>
            {client.allergies || client.contraindications ? (
              <p className="mt-2 rounded-beauty bg-beauty-danger/10 px-3 py-2 text-sm font-medium">
                Attenzione scheda cliente: {[client.allergies, client.contraindications].filter(Boolean).join(" · ")}
              </p>
            ) : null}
            {appointment.notes ? <p className="mt-2 text-sm">{appointment.notes}</p> : null}
            <p className="mt-2 text-sm text-beauty-muted">
              Costo prodotti {money(appointment.productCostSnapshot ?? serviceMargin(service.price, service.consumptions, state.products.map(demoProductToInventory)).productCost)}
              {appointment.stockDeductedAt ? " · scarico già registrato" : ""}
            </p>
          </div>
          <span className="rounded-full bg-beauty-secondary px-3 py-1 text-sm font-semibold">{appointment.status}</span>
        </div>
        {!compact ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {appointment.status === "Prenotato" ? (
              <button type="button" className={secondaryButton} onClick={() => updateStatus(appointment.id, "Confermato")}>
                Conferma
              </button>
            ) : null}
            {open ? (
              <>
                <button type="button" className={secondaryButton} onClick={() => editAppointment(appointment)}>
                  Sposta / modifica
                </button>
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center justify-center rounded-full bg-beauty-mint px-4 py-2 font-semibold text-white focus:outline-none focus:ring-2 focus:ring-beauty-ring"
                  onClick={() => updateStatus(appointment.id, "Completato")}
                >
                  Completa
                </button>
                <button type="button" className={secondaryButton} onClick={() => updateStatus(appointment.id, "Non presentato")}>
                  Non presentato
                </button>
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center justify-center rounded-full border border-beauty-danger px-4 py-2 font-semibold text-beauty-danger focus:outline-none focus:ring-2 focus:ring-beauty-danger/40"
                  onClick={() => updateStatus(appointment.id, "Annullato")}
                >
                  Annulla
                </button>
              </>
            ) : null}
            {whatsapp && open ? (
              <a className={secondaryButton} href={whatsapp} target="_blank" rel="noreferrer">
                Promemoria WhatsApp
              </a>
            ) : null}
          </div>
        ) : null}
      </article>
    );
  }

  const employeeAppointmentsInSavedData = getEmployeeAppointments(state, state.employeeName, todayIso());
  const useEmployeeFallback = employeeAppointmentsInSavedData.length === 0;
  const employeeState = useEmployeeFallback ? employeeFallbackState : state;

  return (
    <main className="mx-auto min-h-dvh w-full max-w-6xl px-4 pb-16 pt-6 sm:px-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-beauty-primary">Preview demo</p>
          <h1 className="mt-1 text-3xl font-bold sm:text-4xl">{state.business.name}</h1>
          <p className="mt-2 max-w-2xl text-beauty-muted">
            {state.business.mode}
            {state.business.mode === "Estetista indipendente"
              ? ` · ${state.business.workLocation === "studio" ? "ricevi a casa/studio" : state.business.workLocation === "domicilio" ? "lavori a domicilio" : "studio e domicilio"}`
              : ` · ${state.business.rooms.length} cabine · ${state.business.operators.length} operatrici`}
            {" "}· {state.business.openingTime}–{state.business.closingTime}. Demo per estetiste e centri estetici: dati di esempio salvati solo su questo dispositivo, nessun Firebase e nessun invio automatico.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={secondaryButton} onClick={openDemoIntro} aria-expanded={introOpen || wizardOpen}>
            Intro / cambia ruolo
          </button>
          <Link className={secondaryButton} href={routes.login}>
            Esci dalla demo
          </Link>
        </div>
      </header>

      {message ? (
        <p className="mt-5 rounded-beauty border border-beauty-mint/40 bg-beauty-mint/10 px-4 py-3 font-medium" role="status">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="mt-5 rounded-beauty border border-beauty-danger/40 bg-beauty-danger/10 px-4 py-3 font-medium" role="alert">
          {error}
        </p>
      ) : null}

      {introOpen ? <DemoIntro onComplete={completeDemoIntro} /> : null}

      {!introOpen && wizardOpen ? (
        <DemoRoleWizard
          currentRole={state.demoRole}
          onChoose={chooseDemoRole}
          onClose={() => setWizardOpen(false)}
        />
      ) : null}

      {!introOpen && !wizardOpen && state.demoRole === "employee" ? (
        <DemoEmployeeView
          state={employeeState}
          usingFallback={useEmployeeFallback}
          onChange={useEmployeeFallback ? setEmployeeFallbackState : setState}
          onOpenWizard={openDemoIntro}
          announce={announce}
          fail={fail}
        />
      ) : null}

      {!introOpen && !wizardOpen && state.demoRole !== "employee" ? (
        <>
      {!state.onboardingCompleted ? (
        <section className={`${cardClass} mt-6`} aria-labelledby="setup-title">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-beauty-primary">Setup guidato · 1 minuto</p>
          <h2 id="setup-title" className="mt-2 text-2xl font-bold">Configura la tua attività estetica demo</h2>
          <p className="mt-2 text-beauty-muted">
            Scegli centro estetico oppure estetista indipendente. Agenda, cabine/operatrici, domicilio e tempi di spostamento si adatteranno al tuo modo di lavorare.
          </p>
          <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={completeOnboarding}>
            {businessSetupFields()}
            <button className={`${primaryButton} sm:col-span-2`} type="submit">
              Inizia a usare Beauty&Souls demo
            </button>
          </form>
        </section>
      ) : null}

      {pendingCompletionId ? (() => {
        const appointment = state.appointments.find((item) => item.id === pendingCompletionId);
        const service = appointment ? serviceById.get(appointment.serviceId) : undefined;
        const plan = service ? planServiceConsumption(service.consumptions, state.products.map(demoProductToInventory)) : null;
        return (
          <section className={`${cardClass} mt-6 border-beauty-primary/50`} aria-labelledby="complete-title">
            <h2 id="complete-title" className="text-xl font-bold">Conferma completamento e scarico prodotti</h2>
            {service && plan ? (
              <>
                <p className="mt-2 text-beauty-muted">{service.name} · costo prodotti {money(plan.totalCost)} · margine indicativo {money(service.price - plan.totalCost)}</p>
                {appointment?.packageId ? (() => {
                  const treatmentPackage = state.packages.find((item) => item.id === appointment.packageId);
                  return treatmentPackage ? (
                    <p className="mt-3 rounded-beauty bg-beauty-card px-4 py-3 font-medium">
                      Pacchetto collegato: {treatmentPackage.name}. Al completamento verrà scalata 1 seduta
                      ({packageRemainingSessions(treatmentPackage)} residue ora, {Math.max(0, packageRemainingSessions(treatmentPackage) - 1)} dopo), senza doppio conteggio.
                    </p>
                  ) : <p className="mt-3 font-semibold text-beauty-danger">Pacchetto collegato non trovato.</p>;
                })() : null}
                {plan.lines.length ? (
                  <ul className="mt-3 space-y-2">
                    {plan.lines.map((line) => (
                      <li key={line.product.id} className="rounded-beauty bg-beauty-card px-4 py-3">
                        {line.product.name}: scarico {line.quantity} {line.unit} · disponibili {line.product.quantity} · costo {money(line.totalCost)}
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-3 text-beauty-muted">Nessun prodotto collegato a questo servizio.</p>}
                {!plan.ok ? <p className="mt-3 font-semibold text-beauty-danger" role="alert">Giacenza insufficiente: carica i prodotti o modifica la ricetta prima di completare.</p> : null}
              </>
            ) : <p className="mt-2 text-beauty-danger">Servizio non trovato.</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              <button className={primaryButton} type="button" disabled={!plan?.ok} onClick={confirmCompletion}>Completa, scarica prodotti e seduta</button>
              <button className={secondaryButton} type="button" onClick={() => setPendingCompletionId(null)}>Annulla</button>
              <button className={secondaryButton} type="button" onClick={() => setTab("magazzino")}>Vai al magazzino</button>
            </div>
          </section>
        );
      })() : null}

      <nav
        className="sticky top-3 z-10 mt-6 grid grid-cols-3 gap-1 rounded-beauty-lg border border-beauty-border bg-beauty-surface/95 p-1 shadow-beauty-soft backdrop-blur sm:grid-cols-6"
        aria-label="Sezioni demo"
      >
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`min-h-11 rounded-full px-2 py-2 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-beauty-ring ${
              tab === item.id ? "bg-beauty-primary text-white" : "text-beauty-muted"
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {tab === "dashboard" ? (
        <section className="mt-6 space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              ["Incasso previsto oggi", money(stats.expectedToday)],
              ["Già completato oggi", money(stats.completedTodayRevenue)],
              ["Trattamenti oggi", String(stats.todayAppointments)],
              ["Sedute pacchetto residue", String(stats.packageSessionsRemaining)]
            ].map(([label, value]) => (
              <article key={label} className={cardClass}>
                <p className="text-sm text-beauty-muted">{label}</p>
                <p className="mt-2 text-3xl font-bold">{value}</p>
              </article>
            ))}
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <article className={cardClass}>
              <h2 className="text-xl font-bold">Prossimo appuntamento</h2>
              <div className="mt-4">
                {nextAppointment ? appointmentCard(nextAppointment) : <EmptyState title="Agenda libera" text="Non ci sono appuntamenti futuri. Creane uno dalla sezione Agenda." />}
              </div>
            </article>
            <article className={cardClass}>
              <h2 className="text-xl font-bold">Da fare ora</h2>
              <div className="mt-4 space-y-4">
                <div>
                  <h3 className="font-semibold">Clienti da richiamare</h3>
                  {recalls.length ? (
                    <ul className="mt-2 space-y-2">
                      {recalls.slice(0, 4).map((recall) => {
                        const whatsapp = whatsappRecallUrl(recall, state.business.name);
                        return (
                          <li key={recall.client.id} className="rounded-beauty bg-beauty-card px-4 py-3">
                            <strong>{recall.client.name}</strong>
                            <span className="block text-sm text-beauty-muted">{recall.reason}</span>
                            {whatsapp ? <a className="mt-2 inline-flex min-h-11 items-center font-semibold text-beauty-primary" href={whatsapp} target="_blank" rel="noreferrer">Prepara richiamo WhatsApp</a> : null}
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="mt-2 text-sm text-beauty-muted">Nessun richiamo urgente.</p>
                  )}
                </div>
                <div>
                  <h3 className="font-semibold">Pacchetti da controllare</h3>
                  {packageAlerts.length ? (
                    <ul className="mt-2 space-y-2">
                      {packageAlerts.slice(0, 4).map((alert) => {
                        const client = clientById.get(alert.treatmentPackage.clientId);
                        return (
                          <li key={alert.treatmentPackage.id} className="rounded-beauty bg-beauty-danger/10 px-4 py-3 text-sm">
                            <strong>{client?.name ?? "Cliente"}</strong> · {alert.treatmentPackage.name}: {alert.remainingSessions} sedute residue
                            {alert.kind === "in_scadenza" ? `, scade tra ${alert.daysToExpiry} giorni` : alert.kind === "scaduto" ? ", scaduto" : ", esaurito"}
                          </li>
                        );
                      })}
                    </ul>
                  ) : <p className="mt-2 text-sm text-beauty-muted">Nessun pacchetto in scadenza o esaurito.</p>}
                </div>
                <div>
                  <h3 className="font-semibold">Magazzino</h3>
                  {lowStock.length ? (
                    <ul className="mt-2 space-y-2">
                      {lowStock.map((product) => (
                        <li key={product.id} className="rounded-beauty bg-beauty-danger/10 px-4 py-3 text-sm">
                          <strong>{product.name}</strong>: {product.quantity} {product.unit}, soglia {product.threshold}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-sm text-beauty-muted">Scorte sopra soglia.</p>
                  )}
                </div>
              </div>
            </article>
          </div>

          <details className={cardClass}>
            <summary className="min-h-11 cursor-pointer font-bold">Modifica setup attività estetica</summary>
            <form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={completeOnboarding}>
              {businessSetupFields()}
              <button className={`${primaryButton} sm:col-span-2`} type="submit">Salva setup</button>
            </form>
          </details>
        </section>
      ) : null}

      {tab === "agenda" ? (
        <section className="mt-6 space-y-5">
          <form className={`${cardClass} grid gap-4 sm:grid-cols-2`} onSubmit={saveAppointment}>
            <div className="sm:col-span-2">
              <h2 className="text-xl font-bold">{editingAppointmentId ? "Sposta / modifica appuntamento" : "Nuovo appuntamento"}</h2>
              <p className="mt-1 text-sm text-beauty-muted">
                {state.business.mode === "Centro estetico"
                  ? "Beauty&Souls controlla cabina, operatrice, durata e conflitti prima di salvare."
                  : "Beauty&Souls controlla durata, luogo e tempo di spostamento prima di salvare."}
              </p>
            </div>
            <Field label="Cliente">
              <select className={inputClass} value={appointmentClient} onChange={(event) => { setAppointmentClient(event.target.value); setAppointmentPackage(""); }} required>
                {state.clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
              </select>
            </Field>
            <Field label="Servizio">
              <select className={inputClass} value={appointmentService} onChange={(event) => { setAppointmentService(event.target.value); setAppointmentPackage(""); }} required>
                {state.services.map((service) => (
                  <option key={service.id} value={service.id}>{service.name} · {service.durationMinutes} min · {money(service.price)}</option>
                ))}
              </select>
            </Field>
            <Field label="Data"><input className={inputClass} type="date" value={appointmentDate} onChange={(event) => setAppointmentDate(event.target.value)} required /></Field>
            <Field label="Ora inizio"><input className={inputClass} type="time" value={appointmentTime} onChange={(event) => setAppointmentTime(event.target.value)} required /></Field>
            {state.business.mode === "Centro estetico" ? (
              <>
                <Field label="Cabina">
                  <select className={inputClass} value={appointmentRoom} onChange={(event) => setAppointmentRoom(event.target.value)} required>
                    {state.business.rooms.map((room) => <option key={room}>{room}</option>)}
                  </select>
                </Field>
                <Field label="Operatrice">
                  <select className={inputClass} value={appointmentOperator} onChange={(event) => setAppointmentOperator(event.target.value)} required>
                    {state.business.operators.map((operator) => <option key={operator}>{operator}</option>)}
                  </select>
                </Field>
              </>
            ) : (
              <Field label="Luogo trattamento">
                <select className={inputClass} value={appointmentLocation} onChange={(event) => setAppointmentLocation(event.target.value as DemoAppointmentLocation)}>
                  {state.business.workLocation !== "domicilio" ? <option value="studio">A casa mia / studio</option> : null}
                  {state.business.workLocation !== "studio" ? <option value="domicilio">A domicilio dalla cliente</option> : null}
                </select>
              </Field>
            )}
            {appointmentLocation === "domicilio" ? (
              <>
                <Field label="Indirizzo cliente">
                  <input className={inputClass} value={appointmentAddress} onChange={(event) => setAppointmentAddress(event.target.value)} placeholder="Via, civico, città" autoComplete="street-address" />
                </Field>
                <Field label="Tempo spostamento dopo (minuti)">
                  <input className={inputClass} type="number" min="0" max="180" step="5" value={appointmentTravel} onChange={(event) => setAppointmentTravel(event.target.value)} required />
                </Field>
              </>
            ) : null}
            <Field label="Pacchetto sedute (facoltativo)">
              <select className={inputClass} value={appointmentPackage} onChange={(event) => setAppointmentPackage(event.target.value)}>
                <option value="">Nessun pacchetto</option>
                {availablePackages.map((item) => (
                  <option key={item.id} value={item.id}>{item.name} · {packageRemainingSessions(item)} residue{item.expiresAt ? ` · scade ${formatDate(item.expiresAt)}` : ""}</option>
                ))}
              </select>
            </Field>
            <div className="sm:col-span-2">
              <Field label="Note interne">
                <input className={inputClass} value={appointmentNotes} onChange={(event) => setAppointmentNotes(event.target.value)} placeholder="Es. prodotto da usare, preferenze, indicazioni per la seduta" />
              </Field>
            </div>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <button className={primaryButton} type="submit">{editingAppointmentId ? "Salva spostamento" : "Crea appuntamento"}</button>
              {editingAppointmentId ? <button className={secondaryButton} type="button" onClick={resetAppointmentForm}>Annulla modifica</button> : null}
            </div>
          </form>

          <div className={`${cardClass} grid gap-4 sm:grid-cols-3`}>
            <Field label="Filtra per giorno">
              <input className={inputClass} type="date" value={agendaDateFilter} onChange={(event) => setAgendaDateFilter(event.target.value)} />
            </Field>
            <Field label="Filtra per stato">
              <select className={inputClass} value={agendaStatusFilter} onChange={(event) => setAgendaStatusFilter(event.target.value as "Tutti" | DemoAppointmentStatus)}>
                <option>Tutti</option>
                {demoAppointmentStatuses.map((status) => <option key={status}>{status}</option>)}
              </select>
            </Field>
            <div className="flex items-end gap-2">
              <button className={secondaryButton} type="button" onClick={() => setAgendaDateFilter(todayIso())}>Oggi</button>
              <button className={secondaryButton} type="button" onClick={() => { setAgendaDateFilter(""); setAgendaStatusFilter("Tutti"); }}>Mostra tutti</button>
            </div>
          </div>

          <div className="space-y-3">
            {filteredAppointments.length ? filteredAppointments.map((appointment) => appointmentCard(appointment)) : (
              <EmptyState title="Nessun appuntamento" text="Prova a cambiare giorno o stato, oppure crea un nuovo appuntamento." />
            )}
          </div>
        </section>
      ) : null}

      {tab === "clienti" ? (
        <section className="mt-6 space-y-5">
          <div className={cardClass}>
            <Field label="Cerca cliente per nome, telefono, allergia o preferenza">
              <input className={inputClass} type="search" value={clientSearch} onChange={(event) => setClientSearch(event.target.value)} placeholder="Es. Giulia, 333, pelle sensibile" />
            </Field>
          </div>
          <form className={`${cardClass} grid gap-4 sm:grid-cols-2`} onSubmit={saveClient}>
            <div className="sm:col-span-2">
              <h2 className="text-xl font-bold">{editingClientId ? "Modifica scheda cliente" : "Nuova cliente"}</h2>
              <p className="mt-1 text-sm text-beauty-muted">
                Registra solo informazioni utili al trattamento e fornite dalla cliente. Beauty&Souls non fornisce consigli medici: in caso di dubbi, sospendi e invita la cliente a rivolgersi a un professionista sanitario.
              </p>
            </div>
            <Field label="Nome e cognome"><input className={inputClass} value={clientName} onChange={(event) => setClientName(event.target.value)} autoComplete="name" required /></Field>
            <Field label="Telefono WhatsApp"><input className={inputClass} value={clientPhone} onChange={(event) => setClientPhone(event.target.value)} inputMode="tel" autoComplete="tel" placeholder="333 123 4567" /></Field>
            <Field label="Allergie / sensibilità dichiarate"><input className={inputClass} value={clientAllergies} onChange={(event) => setClientAllergies(event.target.value)} placeholder="Es. profumi, adesivi, lattice" /></Field>
            <Field label="Controindicazioni / attenzioni"><input className={inputClass} value={clientContraindications} onChange={(event) => setClientContraindications(event.target.value)} placeholder="Es. evitare zona irritata, verificare prima" /></Field>
            <Field label="Farmaci / condizioni rilevanti dichiarate"><input className={inputClass} value={clientHealthNotes} onChange={(event) => setClientHealthNotes(event.target.value)} placeholder="Solo se rilevante e dichiarato dalla cliente" /></Field>
            <Field label="Preferenze"><input className={inputClass} value={clientPreferences} onChange={(event) => setClientPreferences(event.target.value)} placeholder="Pressione, colori, profumi, orari" /></Field>
            <Field label="Prossimo richiamo"><input className={inputClass} type="date" value={clientNextRecall} onChange={(event) => setClientNextRecall(event.target.value)} /></Field>
            <Field label="Note generali"><input className={inputClass} value={clientNotes} onChange={(event) => setClientNotes(event.target.value)} placeholder="Altre informazioni utili" /></Field>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <button className={primaryButton} type="submit">{editingClientId ? "Salva scheda" : "Aggiungi cliente"}</button>
              {editingClientId ? <button className={secondaryButton} type="button" onClick={resetClientForm}>Annulla modifica</button> : null}
            </div>
          </form>

          <form className={`${cardClass} grid gap-4 sm:grid-cols-2`} onSubmit={addPackage}>
            <div className="sm:col-span-2">
              <h2 className="text-xl font-bold">Nuovo pacchetto trattamenti</h2>
              <p className="mt-1 text-sm text-beauty-muted">Collega il pacchetto agli appuntamenti: al completamento Beauty&Souls scala una seduta e i prodotti, senza doppio conteggio.</p>
            </div>
            <Field label="Cliente">
              <select className={inputClass} value={packageClient} onChange={(event) => setPackageClient(event.target.value)} required>
                {state.clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
              </select>
            </Field>
            <Field label="Servizio">
              <select className={inputClass} value={packageService} onChange={(event) => setPackageService(event.target.value)} required>
                {state.services.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}
              </select>
            </Field>
            <Field label="Nome pacchetto"><input className={inputClass} value={packageName} onChange={(event) => setPackageName(event.target.value)} placeholder="Es. Viso luminoso 5 sedute" /></Field>
            <Field label="Sedute totali"><input className={inputClass} type="number" min="1" max="100" value={packageSessions} onChange={(event) => setPackageSessions(event.target.value)} required /></Field>
            <Field label="Prezzo pacchetto (€)"><input className={inputClass} type="number" min="0" step="0.50" value={packagePrice} onChange={(event) => setPackagePrice(event.target.value)} required /></Field>
            <Field label="Scadenza"><input className={inputClass} type="date" value={packageExpiry} onChange={(event) => setPackageExpiry(event.target.value)} /></Field>
            <button className={`${primaryButton} sm:col-span-2`} type="submit">Crea pacchetto</button>
          </form>

          <div className="grid gap-3 sm:grid-cols-2">
            {visibleClients.length ? visibleClients.map((client) => {
              const clientAppointments = state.appointments.filter((appointment) => appointment.clientId === client.id);
              const completed = clientAppointments.filter((appointment) => appointment.status === "Completato").sort((a, b) => b.date.localeCompare(a.date));
              const noShows = clientAppointments.filter((appointment) => appointment.status === "Non presentato").length;
              const lastVisit = completed[0]?.date;
              const clientPackages = state.packages.filter((item) => item.clientId === client.id);
              return (
                <article key={client.id} className={cardClass}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-bold">{client.name}</h3>
                      <p className="mt-1 text-sm text-beauty-muted">{client.phone || "Telefono non inserito"}</p>
                    </div>
                    <button className={secondaryButton} type="button" onClick={() => editClient(client.id)}>Modifica scheda</button>
                  </div>
                  <dl className="mt-4 space-y-2 text-sm">
                    {client.allergies ? <div><dt className="font-semibold">Allergie / sensibilità</dt><dd>{client.allergies}</dd></div> : null}
                    {client.contraindications ? <div><dt className="font-semibold">Controindicazioni / attenzioni</dt><dd>{client.contraindications}</dd></div> : null}
                    {client.healthNotes ? <div><dt className="font-semibold">Farmaci / condizioni dichiarate</dt><dd>{client.healthNotes}</dd></div> : null}
                    {client.preferences ? <div><dt className="font-semibold">Preferenze</dt><dd>{client.preferences}</dd></div> : null}
                    {client.notes ? <div><dt className="font-semibold">Note</dt><dd>{client.notes}</dd></div> : null}
                  </dl>
                  <div className="mt-4 flex flex-wrap gap-2 text-sm">
                    <span className="rounded-full bg-beauty-card px-3 py-1">{completed.length} trattamenti completati</span>
                    <span className="rounded-full bg-beauty-card px-3 py-1">{lastVisit ? `Ultimo: ${formatDate(lastVisit)}` : "Nessun trattamento"}</span>
                    {client.nextRecallDate ? <span className="rounded-full bg-beauty-secondary px-3 py-1">Richiamo {formatDate(client.nextRecallDate)}</span> : null}
                    {noShows ? <span className="rounded-full bg-beauty-danger/10 px-3 py-1 font-semibold text-beauty-danger">{noShows} no-show</span> : null}
                  </div>
                  {completed.length ? (
                    <div className="mt-4">
                      <h4 className="font-semibold">Storico recente</h4>
                      <ul className="mt-2 space-y-1 text-sm text-beauty-muted">
                        {completed.slice(0, 3).map((appointment) => (
                          <li key={appointment.id}>{formatDate(appointment.date)} · {serviceById.get(appointment.serviceId)?.name ?? "Trattamento"}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {clientPackages.length ? (
                    <div className="mt-4 space-y-2">
                      <h4 className="font-semibold">Pacchetti</h4>
                      {clientPackages.map((item) => (
                        <p key={item.id} className="rounded-beauty bg-beauty-card px-3 py-2 text-sm">
                          <strong>{item.name}</strong> · {packageRemainingSessions(item)}/{item.totalSessions} sedute residue · {money(item.price)}
                          {item.expiresAt ? ` · scade ${formatDate(item.expiresAt)}` : ""}
                        </p>
                      ))}
                    </div>
                  ) : null}
                </article>
              );
            }) : <EmptyState title="Nessuna cliente trovata" text="Controlla la ricerca oppure aggiungi una nuova cliente." />}
          </div>
        </section>
      ) : null}

      {tab === "servizi" ? (
        <section className="mt-6 space-y-5">
          <form className={`${cardClass} grid gap-4 sm:grid-cols-3`} onSubmit={saveService}>
            <h2 className="text-xl font-bold sm:col-span-3">{editingServiceId ? "Modifica trattamento" : "Nuovo trattamento"}</h2>
            <Field label="Nome"><input className={inputClass} value={serviceName} onChange={(event) => setServiceName(event.target.value)} placeholder="Es. Trattamento viso lenitivo" required /></Field>
            <Field label="Categoria">
              <select className={inputClass} value={serviceCategory} onChange={(event) => setServiceCategory(event.target.value)}>
                {["Viso", "Corpo", "Ceretta", "Unghie", "Ciglia e sopracciglia", "Massaggi", "Altro"].map((category) => <option key={category}>{category}</option>)}
              </select>
            </Field>
            <Field label="Durata (minuti)"><input className={inputClass} type="number" min="5" max="480" step="5" value={serviceDuration} onChange={(event) => setServiceDuration(event.target.value)} required /></Field>
            <Field label="Prezzo (€)"><input className={inputClass} type="number" min="0" step="0.50" value={servicePrice} onChange={(event) => setServicePrice(event.target.value)} required /></Field>
            <Field label="Richiamo dopo (giorni, facoltativo)"><input className={inputClass} type="number" min="1" max="365" value={serviceRecallDays} onChange={(event) => setServiceRecallDays(event.target.value)} placeholder="Es. 21 semipermanente, 28 ceretta" /></Field>
            <div className="flex flex-wrap gap-2 sm:col-span-3">
              <button className={primaryButton} type="submit">{editingServiceId ? "Salva servizio" : "Aggiungi servizio"}</button>
              {editingServiceId ? (
                <button className={secondaryButton} type="button" onClick={() => { setEditingServiceId(null); setServiceName(""); setServiceCategory("Viso"); setServiceRecallDays(""); }}>Annulla modifica</button>
              ) : null}
            </div>
          </form>
          <div className="grid gap-3 sm:grid-cols-2">
            {state.services.map((service) => (
              <article key={service.id} className={cardClass}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold">{service.name}</h3>
                    <p className="mt-1 text-sm text-beauty-muted">{service.category} · {service.durationMinutes} minuti{service.recallAfterDays ? ` · richiamo dopo ${service.recallAfterDays} giorni` : ""}</p>
                  </div>
                  <strong className="text-xl">{money(service.price)}</strong>
                </div>
                <button
                  className={`${secondaryButton} mt-4`}
                  type="button"
                  onClick={() => {
                    setEditingServiceId(service.id);
                    setServiceName(service.name);
                    setServiceDuration(String(service.durationMinutes));
                    setServicePrice(String(service.price));
                    setServiceCategory(service.category);
                    setServiceRecallDays(service.recallAfterDays ? String(service.recallAfterDays) : "");
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                >
                  Modifica prezzo / durata
                </button>
                <DemoServiceRecipeEditor state={state} setState={setState} serviceId={service.id} announce={announce} fail={fail} />
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {tab === "magazzino" ? <DemoInventory state={state} setState={setState} announce={announce} fail={fail} /> : null}
      {tab === "statistiche" ? (
        <section className="mt-6 space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <article className={cardClass}><p className="text-beauty-muted">Incasso completato</p><p className="mt-2 text-3xl font-bold">{money(stats.revenue)}</p></article>
            <article className={cardClass}><p className="text-beauty-muted">Previsto totale</p><p className="mt-2 text-3xl font-bold">{money(stats.expectedRevenue)}</p><p className="mt-1 text-sm text-beauty-muted">Completato + prenotato/confermato</p></article>
            <article className={cardClass}><p className="text-beauty-muted">Scontrino medio</p><p className="mt-2 text-3xl font-bold">{money(stats.averageTicket)}</p></article>
            <article className={cardClass}><p className="text-beauty-muted">Costo prodotti completati</p><p className="mt-2 text-3xl font-bold">{money(stats.productCostCompleted)}</p><p className="mt-1 text-sm text-beauty-muted">Margine lordo indicativo {money(stats.revenue - stats.productCostCompleted)}</p></article>
            <article className={cardClass}><p className="text-beauty-muted">Valore magazzino</p><p className="mt-2 text-3xl font-bold">{money(stats.inventoryValue)}</p><p className="mt-1 text-sm text-beauty-muted">{stats.inventoryAlertCount} alert scorte/scadenze</p></article>
            <article className={cardClass}><p className="text-beauty-muted">Pacchetti attivi</p><p className="mt-2 text-3xl font-bold">{stats.activePackages}</p><p className="mt-1 text-sm text-beauty-muted">{stats.packageSessionsRemaining} sedute residue · venduti {money(stats.packageValueSold)}</p></article>
            <article className={cardClass}><p className="text-beauty-muted">Pacchetti in scadenza</p><p className="mt-2 text-3xl font-bold">{stats.packagesExpiringSoon}</p><p className="mt-1 text-sm text-beauty-muted">{stats.packageAlerts} alert pacchetti totali</p></article>
            <article className={cardClass}><p className="text-beauty-muted">No-show</p><p className="mt-2 text-3xl font-bold">{stats.noShowCount}</p><p className="mt-1 text-sm text-beauty-muted">{Math.round(stats.noShowRate * 100)}% degli appuntamenti conclusi</p></article>
          </div>
          <article className={cardClass}>
            <h2 className="text-xl font-bold">Servizio più richiesto</h2>
            {stats.topService?.service ? (
              <p className="mt-3 text-lg">
                <strong>{stats.topService.service.name}</strong> · {stats.topService.count} completat{stats.topService.count === 1 ? "o" : "i"} · {money(stats.topService.revenue)}
              </p>
            ) : (
              <p className="mt-3 text-beauty-muted">Completa un appuntamento per vedere il servizio top.</p>
            )}
          </article>
          <article className={cardClass}>
            <h2 className="text-xl font-bold">Lettura rapida</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-beauty-muted">
              <li>Oggi hai previsto {money(stats.expectedToday)} e completato {money(stats.completedTodayRevenue)}.</li>
              <li>Hai {recalls.length} clienti da richiamare, {stats.packageSessionsRemaining} sedute pacchetto residue, {lowStock.length} prodotti sotto soglia e {stats.inventoryAlertCount} alert magazzino totali.</li>
              <li>I no-show non vengono conteggiati come incasso previsto.</li>
            </ul>
          </article>
        </section>
      ) : null}

      <div className="mt-10 flex flex-wrap gap-2">
        <button type="button" onClick={resetDemo} className={secondaryButton}>Ripristina dati demo</button>
        <button type="button" onClick={() => setTab("agenda")} className={primaryButton}>Vai all’agenda</button>
      </div>
        </>
      ) : null}
    </main>
  );
}
