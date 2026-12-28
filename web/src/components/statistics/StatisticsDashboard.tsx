"use client";

import { Timestamp, collection, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { CalendarCheck2, ChevronLeft, ChevronRight, CircleX, Euro, ReceiptText } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorMessage } from "@/components/ui/ErrorMessage";
import { MetricCard } from "@/components/ui/MetricCard";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { db } from "@/lib/firebase/client";
import { appointmentsPath } from "@/lib/firebase/paths";
import {
  aggregateMonthlyStatistics,
  getMonthRange,
  type StatisticsAppointment
} from "@/lib/statistics/appointment-statistics";
import { formatEuroAmount } from "@/lib/utils/currency";
import type { AppointmentDocument } from "@/types/firestore";

type AppointmentItem = AppointmentDocument & { id: string };

function toMonthValue(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function parseMonthValue(value: string): { year: number; monthIndex: number } {
  const [year, month] = value.split("-").map(Number);
  return { year, monthIndex: month - 1 };
}

function shiftMonth(value: string, offset: number): string {
  const { year, monthIndex } = parseMonthValue(value);
  return toMonthValue(new Date(year, monthIndex + offset, 1));
}

function formatPercent(value: number): string {
  return new Intl.NumberFormat("it-IT", {
    style: "percent",
    maximumFractionDigits: 0
  }).format(value);
}

export function StatisticsDashboard() {
  const { user } = useAuth();
  const [monthValue, setMonthValue] = useState(() => toMonthValue(new Date()));
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const { year, monthIndex } = parseMonthValue(monthValue);
  const monthLabel = useMemo(
    () =>
      new Intl.DateTimeFormat("it-IT", { month: "long", year: "numeric" }).format(
        new Date(year, monthIndex, 1)
      ),
    [monthIndex, year]
  );

  useEffect(() => {
    if (!user) {
      setAppointments([]);
      setIsLoading(false);
      return;
    }

    const { start, end } = getMonthRange(year, monthIndex);
    setIsLoading(true);
    setError("");

    const appointmentsQuery = query(
      collection(db, appointmentsPath(user.uid)),
      where("date", ">=", Timestamp.fromDate(start)),
      where("date", "<", Timestamp.fromDate(end)),
      orderBy("date", "asc")
    );

    const unsubscribe = onSnapshot(
      appointmentsQuery,
      (snapshot) => {
        setAppointments(
          snapshot.docs.map((appointmentDoc) => ({
            id: appointmentDoc.id,
            ...(appointmentDoc.data() as AppointmentDocument)
          }))
        );
        setIsLoading(false);
      },
      (snapshotError) => {
        console.error("Statistics appointments subscription failed", snapshotError);
        setError("Non siamo riusciti a caricare le statistiche del mese.");
        setIsLoading(false);
      }
    );

    return unsubscribe;
  }, [monthIndex, user, year]);

  const statistics = useMemo(() => {
    const statisticsAppointments: StatisticsAppointment[] = appointments.map((appointment) => ({
      date: appointment.date,
      price: appointment.price,
      status: appointment.status,
      serviceName: appointment.serviceName,
      clientId: appointment.clientId,
      clientNameSnapshot: appointment.clientNameSnapshot
    }));

    return aggregateMonthlyStatistics(statisticsAppointments, year, monthIndex);
  }, [appointments, monthIndex, year]);

  const maxDailyRevenue = Math.max(...statistics.dailyRevenue.map((day) => day.revenue), 0);

  return (
    <div className="space-y-5">
      <Card className="flex items-center justify-between gap-3">
        <button
          type="button"
          aria-label="Mese precedente"
          className="grid size-10 shrink-0 place-items-center rounded-full border border-beauty-border text-beauty-text"
          onClick={() => setMonthValue((current) => shiftMonth(current, -1))}
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </button>
        <label className="min-w-0 flex-1 text-center">
          <span className="block text-[12px] font-medium uppercase tracking-wide text-beauty-muted">Mese</span>
          <span className="block truncate text-[17px] font-bold capitalize text-beauty-text">{monthLabel}</span>
          <input
            type="month"
            value={monthValue}
            onChange={(event) => setMonthValue(event.target.value)}
            className="mt-1 w-full max-w-44 rounded-beauty border border-beauty-border bg-beauty-card px-2 py-1 text-center text-[13px] text-beauty-text"
            aria-label="Seleziona mese statistiche"
          />
        </label>
        <button
          type="button"
          aria-label="Mese successivo"
          className="grid size-10 shrink-0 place-items-center rounded-full border border-beauty-border text-beauty-text"
          onClick={() => setMonthValue((current) => shiftMonth(current, 1))}
        >
          <ChevronRight className="size-5" aria-hidden="true" />
        </button>
      </Card>

      {error ? <ErrorMessage message={error} /> : null}

      {isLoading ? (
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
        </div>
      ) : statistics.totalAppointments === 0 ? (
        <EmptyState
          title="Nessun appuntamento in questo mese"
          description="Quando registrerai appuntamenti, qui vedrai incassi, ticket medio, servizi e clienti principali."
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <MetricCard
              label="Incasso completato"
              value={formatEuroAmount(statistics.revenue)}
              helper={`${statistics.completedAppointments} appuntamenti completati`}
              icon={Euro}
              tone="mint"
            />
            <MetricCard
              label="Ticket medio"
              value={formatEuroAmount(statistics.averageTicket)}
              helper="Media sugli appuntamenti completati"
              icon={ReceiptText}
              tone="gold"
            />
            <MetricCard
              label="Appuntamenti"
              value={String(statistics.totalAppointments)}
              helper={`${statistics.scheduledAppointments} prenotati o confermati`}
              icon={CalendarCheck2}
              tone="primary"
              trend={formatPercent(statistics.completionRate)}
            />
            <MetricCard
              label="Annullati"
              value={String(statistics.cancelledAppointments)}
              helper={`${formatPercent(statistics.cancellationRate)} del totale mensile`}
              icon={CircleX}
              tone="lavender"
            />
          </div>

          <Card>
            <h2 className="text-[17px] font-bold text-beauty-text">Incassi per giorno</h2>
            <p className="mt-1 text-[13px] text-beauty-muted">Solo appuntamenti completati.</p>
            <div className="mt-5 flex h-32 items-end gap-1" aria-label="Grafico incassi giornalieri">
              {statistics.dailyRevenue.map((day) => (
                <div key={day.day} className="flex min-w-0 flex-1 flex-col items-center gap-2">
                  <div
                    className="w-full rounded-t bg-beauty-primary/80"
                    style={{
                      height: `${maxDailyRevenue > 0 ? Math.max((day.revenue / maxDailyRevenue) * 96, day.revenue > 0 ? 6 : 2) : 2}px`
                    }}
                    title={`${day.day}: ${formatEuroAmount(day.revenue)}`}
                  />
                  <span className="text-[9px] text-beauty-subtle">{day.day}</span>
                </div>
              ))}
            </div>
          </Card>

          <div className="grid gap-3 md:grid-cols-2">
            <Card>
              <h2 className="text-[17px] font-bold text-beauty-text">Servizi principali</h2>
              <div className="mt-4 space-y-3">
                {statistics.topServices.map((service) => (
                  <div key={service.serviceName} className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-semibold text-beauty-text">{service.serviceName}</p>
                      <p className="text-[12px] text-beauty-muted">
                        {service.completedAppointments} completati su {service.appointments}
                      </p>
                    </div>
                    <p className="shrink-0 text-[14px] font-bold text-beauty-text">{formatEuroAmount(service.revenue)}</p>
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <h2 className="text-[17px] font-bold text-beauty-text">Clienti principali</h2>
              {statistics.topClients.length > 0 ? (
                <div className="mt-4 space-y-3">
                  {statistics.topClients.map((client) => (
                    <div key={client.clientId} className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-semibold text-beauty-text">{client.clientName}</p>
                        <p className="text-[12px] text-beauty-muted">{client.completedAppointments} visite completate</p>
                      </div>
                      <p className="shrink-0 text-[14px] font-bold text-beauty-text">{formatEuroAmount(client.revenue)}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-[13px] text-beauty-muted">Nessun appuntamento completato in questo mese.</p>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
