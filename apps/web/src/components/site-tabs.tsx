"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const KEY = "osaka.tab";

/**
 * All panels stay mounted (forceMount) so the surrounding GET form submits inputs of every site.
 * Active tab is kept in ?tab= (also submitted by Hitung through the hidden input) and sessionStorage (survives action redirects).
 */
export function SiteTabs({ initial, tabs }: { initial: string; tabs: { id: string; label: string; content: ReactNode }[] }) {
  const [active, setActive] = useState(initial);
  useEffect(() => {
    const url = new URL(location.href);
    const wanted = url.searchParams.get("tab") ?? sessionStorage.getItem(KEY);
    if (wanted && tabs.some((t) => t.id === wanted)) {
      if (wanted !== active) setActive(wanted);
      // actions redirect using the Referer's ?tab=, so the address bar must carry it
      if (url.searchParams.get("tab") !== wanted) {
        url.searchParams.set("tab", wanted);
        history.replaceState(null, "", url);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  function change(v: string) {
    setActive(v);
    sessionStorage.setItem(KEY, v);
    const url = new URL(location.href);
    url.searchParams.set("tab", v);
    history.replaceState(null, "", url);
  }
  return (
    <Tabs value={active} onValueChange={change}>
      <input type="hidden" name="tab" value={active} />
      <TabsList className="mb-3">
        {tabs.map((t) => <TabsTrigger key={t.id} value={t.id} className="capitalize">{t.label}</TabsTrigger>)}
      </TabsList>
      {tabs.map((t) => (
        <TabsContent key={t.id} value={t.id} forceMount className="data-[state=inactive]:hidden">{t.content}</TabsContent>
      ))}
    </Tabs>
  );
}
