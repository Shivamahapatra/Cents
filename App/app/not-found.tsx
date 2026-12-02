import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-surface-container-lowest px-4 py-12 text-center text-on-surface">
      <div className="w-full max-w-md rounded-2xl border border-surface-container-highest/70 bg-surface-container-low p-8 shadow-2xl space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-surface-container-highest bg-surface-container">
          <span className="text-xl font-bold text-primary-soft select-none" aria-hidden="true">
            ¢
          </span>
        </div>

        <h1 className="text-xl font-bold tracking-tight text-on-surface">Page not found</h1>

        <p className="text-sm text-on-surface-variant leading-relaxed">
          That page does not exist or may have moved.
        </p>

        <div className="pt-2">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary-container px-5 text-sm font-semibold text-on-primary-container shadow-md hover:brightness-110 transition-all"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
