"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/clientErrors";

export default function RegisterSW() {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    // erreurs JavaScript non rattrapées : enregistrées pour diagnostic
    const onError = (e) => reportClientError(e.error || e.message, { where: "window" });
    const onRejection = (e) => reportClientError(e.reason, { where: "promesse" });
    const onClick = (e) => {
      const a = e.target?.closest?.("a[href]");
      if (!a || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === "/api/files/view") {
        e.preventDefault();
        const id = (url.searchParams.get("id") || "").split("#")[0];
        window.open(`https://drive.google.com/file/d/${encodeURIComponent(id)}/view`, "_blank", "noopener");
        return;
      }
      if (a.target === "_blank" && !url.pathname.startsWith("/api/")) {
        e.preventDefault();
        location.assign(url.href);
      }
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
