import { TopHeader } from "@/components/layout/TopHeader";
import { StatisticsDashboard } from "@/components/statistics/StatisticsDashboard";

export default function StatisticsPage() {
  return (
    <div className="space-y-6">
      <TopHeader title="Statistiche" subtitle="Incasso e appuntamenti del mese" />
      <StatisticsDashboard />
    </div>
  );
}
