import { useMutation } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { api } from "@convex/_generated/api";
import { FlashBanner, MascotMark } from "@/components/ui";
import { ChildPage } from "@/routes/ChildPage";
import { ParentPage } from "@/routes/ParentPage";

export default function App({ convexEnabled }: { convexEnabled: boolean }) {
  if (!convexEnabled) {
    return <SetupScreen />;
  }

  return <BootstrappedRoutes />;
}

function BootstrappedRoutes() {
  const ensureSeedData = useMutation(api.bootstrap.ensureSeedData);
  const attempted = useRef(false);
  const [seedError, setSeedError] = useState<string | null>(null);

  useEffect(() => {
    if (attempted.current) {
      return;
    }

    attempted.current = true;
    void ensureSeedData({})
      .then(() => setSeedError(null))
      .catch((error) => {
        setSeedError(error instanceof Error ? error.message : "Seed failed");
      });
  }, [ensureSeedData]);

  return (
    <>
      {seedError ? (
        <div className="mx-auto max-w-7xl px-4 pt-4 sm:px-6 lg:px-8">
          <FlashBanner message={seedError} tone="error" />
        </div>
      ) : null}
      <Routes>
        <Route element={<Navigate replace to="/tutu" />} path="/" />
        <Route element={<ChildPage />} path="/tutu" />
        <Route element={<ParentPage />} path="/parent" />
      </Routes>
    </>
  );
}

function SetupScreen() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl items-center justify-center px-4 py-12">
      <div className="panel paper-panel w-full max-w-2xl p-8">
        <div className="mb-6 flex items-center gap-5">
          <MascotMark />
          <div>
            <p className="text-xs font-black uppercase tracking-[0.5em] text-[var(--muted)]">
              TuJo Point
            </p>
            <h1 className="font-display text-5xl text-[var(--ink)]">
              Convex URL Needed
            </h1>
          </div>
        </div>

        <p className="text-base text-[var(--muted)]">
          The PWA shell is in place, but the live board needs a Convex deployment URL.
          Add <code className="code-chip">VITE_CONVEX_URL</code> to{" "}
          <code className="code-chip">apps/web/.env.local</code>, then restart the dev
          server.
        </p>

        <pre className="mt-6 rounded-[2rem] bg-[var(--ink)]/95 p-5 text-sm text-white">
          <code>VITE_CONVEX_URL=https://your-project.convex.cloud</code>
        </pre>
      </div>
    </main>
  );
}
