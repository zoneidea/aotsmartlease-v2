"use client";

import { useEffect, useState } from "react";
import { commercialDemo, seedAdmin } from "@/lib/commercialDemo";
import { storedFloorPlans } from "@/repositories/editorRepository";
import type { PlanLocation } from "@/lib/floorPlanApi";

export function useAdminMaster() {
  const [admin, setAdmin] = useState(seedAdmin);
  const [savedLocations, setSavedLocations] = useState<PlanLocation[]>([]);
  useEffect(() => {
    const load = () => {
      setAdmin(commercialDemo.loadAdmin());
      setSavedLocations(storedFloorPlans().map(({ meta: { building, floor } }) => ({ building, floor })));
    };
    load();
    window.addEventListener("storage", load);
    window.addEventListener("focus", load);
    return () => {
      window.removeEventListener("storage", load);
      window.removeEventListener("focus", load);
    };
  }, []);
  return { admin, savedLocations };
}
