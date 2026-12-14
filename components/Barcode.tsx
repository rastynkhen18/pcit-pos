"use client";
import { useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";

export default function Barcode({ code, height = 50 }: { code: string; height?: number }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!ref.current || !code) return;
    const o = { height, fontSize: 13, margin: 4 };
    try { JsBarcode(ref.current, code, { format: /^\d{13}$/.test(code) ? "EAN13" : "CODE128", ...o }); }
    catch { try { JsBarcode(ref.current, code, { format: "CODE128", ...o }); } catch { /* ignore */ } }
  }, [code, height]);
  return <svg ref={ref} className="bc" />;
}
