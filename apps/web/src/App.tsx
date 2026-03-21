import { useMutation } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { api } from "@convex/_generated/api";
import { Card, FlashBanner, MascotMark } from "@/components/ui";
import { syncRouteManifest } from "@/lib/pwa";
import { AdminPage } from "@/routes/AdminPage";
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
  const location = useLocation();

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

  useEffect(() => {
    syncRouteManifest(location.pathname);
  }, [location.pathname]);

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
        <Route element={<ParentPage view="home" />} path="/parent" />
        <Route element={<Navigate replace to="/parent/quests" />} path="/parent/settings" />
        <Route element={<ParentPage view="pointTypes" />} path="/parent/points" />
        <Route element={<ParentPage view="quests" />} path="/parent/quests" />
        <Route element={<ParentPage view="tickets" />} path="/parent/tickets" />
        <Route element={<ParentPage view="screen" />} path="/parent/screen" />
        <Route element={<AdminPage />} path="/admin" />
      </Routes>
    </>
  );
}

function SetupScreen() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl items-center justify-center px-4 py-12">
      <Card className="w-full max-w-2xl" padding="lg" tone="paper">
        <div className="mb-6 flex items-center gap-5">
          <MascotMark />
          <div>
            <h1 className="font-display text-5xl text-[var(--ink)]">
              Convex URL Needed
            </h1>
          </div>
        </div>

        <p className="text-base text-[var(--muted)]">
          The PWA shell is in place, but the live board needs a Convex deployment URL.
          Add <code className="code-chip">CONVEX_URL</code> to the root{" "}
          <code className="code-chip">.env.local</code> or your production environment,
          then restart or redeploy.
        </p>

        <pre className="mt-6 rounded-[2rem] bg-[var(--ink)]/95 p-5 text-sm text-white">
          <code>CONVEX_URL=https://your-project.convex.cloud</code>
        </pre>
      </Card>
    </main>
  );
}
