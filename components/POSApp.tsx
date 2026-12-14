"use client";
import { AppProvider, useApp } from "@/lib/store";
import Login from "./Login";
import Shell from "./Shell";

function Inner() {
  const { U } = useApp();
  return U ? <Shell /> : <Login />;
}
export default function POSApp() {
  return <AppProvider><Inner /></AppProvider>;
}
