import { PublicBookingForm } from "@/components/booking/PublicBookingForm";

export default async function PublicBookingPage({
  params
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  return (
    <main className="mx-auto min-h-dvh w-full max-w-2xl px-4 py-8 sm:px-6">
      <PublicBookingForm slug={slug} />
    </main>
  );
}
