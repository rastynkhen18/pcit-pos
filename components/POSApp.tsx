"use client";
import { AppProvider, useApp } from "@/lib/store";
import Login, { LoginLoading } from "./Login";
import DashboardLoading from "./DashboardLoading";
import Shell from "./Shell";

function Inner() {
  const { U, loading, hasSession, sessionKnown } = useApp();
  if (loading && !sessionKnown) {
    return <main className="min-h-dvh bg-background" role="status" aria-label="Preparing app" aria-busy="true"><span className="sr-only">Preparing app...</span></main>;
  }
  if (loading) return hasSession ? <DashboardLoading /> : <LoginLoading />;
  return U ? <Shell /> : <Login />;
}
export default function POSApp() {
  return <AppProvider><Inner /></AppProvider>;
}
