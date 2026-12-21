"use client";
import { useState } from "react";
import { BarChart3, ReceiptText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import ClientsView from "./ClientsView";
import ReportsView from "./ReportsView";

type SalesPanel = "history" | "reports";

export default function SalesView() {
  const [panel, setPanel] = useState<SalesPanel>("history");
  const panels = [
    { id: "history" as const, label: "Sales history", icon: ReceiptText, description: "Transactions, client details, voids, and CSV exports" },
    { id: "reports" as const, label: "Reports", icon: BarChart3, description: "Sales summaries, print, and CSV reports" },
  ];

  return (
    <div className="space-y-4">
      <Card className="print:hidden">
        <CardHeader>
          <CardTitle>Sales workspace</CardTitle>
          <CardDescription>Sales history and reports are available in one place.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-2 sm:grid-cols-2">
            {panels.map(({ id, label, icon: Icon, description }) => (
              <Button
                key={id}
                variant={panel === id ? "default" : "outline"}
                className="h-auto min-h-16 justify-start whitespace-normal px-3 py-2 text-left"
                onClick={() => setPanel(id)}
              >
                <Icon aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block font-medium">{label}</span>
                  <span className={`block text-xs font-normal ${panel === id ? "text-primary-foreground/75" : "text-muted-foreground"}`}>{description}</span>
                </span>
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>
      {panel === "history" && <ClientsView />}
      {panel === "reports" && <ReportsView />}
    </div>
  );
}
