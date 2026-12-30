import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { routes } from "@/lib/constants/routes";

type ComingSoonPanelProps = {
  title: string;
  description: string;
};

export function ComingSoonPanel({ title, description }: ComingSoonPanelProps) {
  return (
    <div className="space-y-4">
      <Card className="space-y-2">
        <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-beauty-muted">
          In arrivo
        </p>
        <h1 className="text-[24px] font-bold text-beauty-text">{title}</h1>
        <p className="text-[14px] leading-6 text-beauty-muted">{description}</p>
      </Card>
      <Link className="text-[14px] font-semibold text-beauty-primary" href={routes.studio}>
        Torna allo Studio
      </Link>
    </div>
  );
}
