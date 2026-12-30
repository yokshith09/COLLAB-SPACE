"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-[#ffffff] px-5 text-[#111113] antialiased">
        <div className="w-full max-w-md space-y-5 rounded-2xl border border-[#e5e5e0] bg-[#fafaf8] p-8 text-center">
          <h1 className="text-xl font-semibold tracking-tight">
            CollabSpace hit an error
          </h1>
          <p className="text-sm text-[#56565c]">
            Please reload the page to continue. If the issue persists, try again shortly.
          </p>
          <div className="flex justify-center gap-2.5">
            <button
              type="button"
              onClick={reset}
              className="rounded-full bg-[#111113] px-5 py-2 text-sm font-medium text-white hover:bg-[#1d4ed8]"
            >
              Reload
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.href = "/";
              }}
              className="rounded-full border border-[#e5e5e0] bg-white px-5 py-2 text-sm font-medium text-[#111113] hover:bg-[#f4f4f0]"
            >
              Go home
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
