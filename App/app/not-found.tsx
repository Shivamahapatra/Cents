import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12 text-center text-foreground">
      <div className="bh-card w-full max-w-md p-8 space-y-4">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-md border border-hairline bg-surface-alt">
          <span className="font-display text-xl font-bold text-accent select-none" aria-hidden="true">
            ₹
          </span>
        </div>

        <h1 className="text-xl font-semibold tracking-tight text-foreground">Page not found</h1>

        <p className="text-sm text-muted leading-relaxed">
          That page does not exist or may have moved.
        </p>

        <div className="pt-2">
          <Link
            href="/"
            className="bh-btn-primary"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
