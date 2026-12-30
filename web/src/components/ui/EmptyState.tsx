type EmptyStateProps = {
  title: string;
  description?: string;
};

export function EmptyState({ title, description }: EmptyStateProps) {
  return (
    <div className="rounded-[28px] border border-dashed border-beauty-border bg-beauty-card/70 p-6 text-center shadow-beauty-soft">
      <p className="text-[19px] font-black text-beauty-text">{title}</p>
      {description ? <p className="mt-2 text-[15px] leading-6 text-beauty-muted">{description}</p> : null}
    </div>
  );
}
