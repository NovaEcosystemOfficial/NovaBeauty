import type { ReactNode } from "react";

type TopHeaderProps = {
  title: string;
  subtitle?: string;
  action?: ReactNode;
};

export function TopHeader({ title, subtitle, action }: TopHeaderProps) {
  return (
    <header className="flex items-start justify-between gap-4">
      <div className="min-w-0 space-y-1">
        <h1 className="break-words text-[34px] font-black leading-[1.05]">{title}</h1>
        {subtitle ? <p className="text-[16px] leading-6 text-beauty-muted">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}
