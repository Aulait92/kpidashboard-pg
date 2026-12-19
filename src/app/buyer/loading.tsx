import { PageSkeleton, Skeleton } from "@/components/ui";

// Ladeanzeige beim Seitenwechsel im Vermittlerbereich (UX-Paket 1, 19.12.2026): sofort ein Platzhalter statt der
// alten Seite, damit niemand doppelt tippt.
export default function BuyerLoading() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8" aria-busy="true" aria-label="Seite lädt">
      <Skeleton className="mb-6 h-8 w-48" />
      <PageSkeleton />
    </main>
  );
}
