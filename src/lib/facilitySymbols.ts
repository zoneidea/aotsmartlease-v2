export const facilityTypes = {
  lift: { label: "Lift", symbols: ["lift"] },
  restroom: { label: "Restroom", symbols: ["restroom-unisex", "restroom-men", "restroom-women", "restroom-accessible"] },
  escalator: { label: "Escalator", symbols: ["escalator-up", "escalator-down"] },
  atm: { label: "ATM", symbols: ["atm"] },
  stairs: { label: "Stairs", symbols: ["stairs"] },
  exit: { label: "Exit", symbols: ["exit", "exit-emergency"] },
  information: { label: "Information", symbols: ["information"] },
  firstAid: { label: "First Aid", symbols: ["firstAid"] },
  security: { label: "Security", symbols: ["security"] },
  customerService: { label: "Customer Service", symbols: ["customerService"] },
  drinkingWater: { label: "Drinking Water", symbols: ["drinkingWater"] },
  luggageStorage: { label: "Luggage Storage", symbols: ["luggageStorage"] },
  charging: { label: "Charging", symbols: ["charging"] },
} as const;

export type FacilityType = keyof typeof facilityTypes;
export type FacilitySymbol = (typeof facilityTypes)[FacilityType]["symbols"][number];

// The toolbar SVG and Konva paths share a 24×24 view box.
export const facilitySymbols: Record<FacilitySymbol, { label: string; path: string; color?: string }> = {
  lift: { label: "Lift", path: "M4 9H20V21H4ZM12 9V21 M6 6V2 M4 4L6 2L8 4 M18 2V6 M16 4L18 6L20 4" },
  "restroom-unisex": { label: "Unisex", path: "M3 7L5 17L7 11L9 17L11 7 M21 8Q14 4 14 12Q14 20 21 16" },
  "restroom-men": { label: "Men", path: "M12 3a2 2 0 1 0 0 4a2 2 0 1 0 0-4 M6 14L8 10H16L18 14 M9 10V21 M15 10V21 M9 15H15" },
  "restroom-women": { label: "Women", path: "M12 3a2 2 0 1 0 0 4a2 2 0 1 0 0-4 M12 9L6 17H18Z M10 17V21 M14 17V21" },
  "restroom-accessible": { label: "Wheelchair accessible", path: "M10 3a1.5 1.5 0 1 0 0 3a1.5 1.5 0 1 0 0-3 M10 8L11 14H17L20 19L22 18 M11 10H16 M7 11A5.5 5.5 0 1 0 16 18" },
  "escalator-up": { label: "Up", path: "M2 17H7L16 8H22V12H18L9 21H2Z M5 10L10 5 M6 5H10V9" },
  "escalator-down": { label: "Down", path: "M2 8H8L17 17H22V21H15L6 12H2Z M14 4L19 9 M15 9H19V5" },
  atm: { label: "ATM", path: "M3 5H21V19H3Z M3 10H21 M7 15H11 M15 15H17" },
  stairs: { label: "Stairs", path: "M3 20H8V15H13V10H18V5H22 M3 11L10 4 M6 4H10V8" },
  exit: { label: "Entrance / Exit", path: "M10 4H4V20H10 M8 12H21 M17 8L21 12L17 16" },
  "exit-emergency": { label: "Emergency Exit", color: "#107044", path: "M9 3H3V21H9 M14 4a1 1 0 1 0 0 2a1 1 0 1 0 0-2 M10 12L13 8L16 11H20 M13 9L12 14L16 18V21 M12 14L9 18H6" },
  information: { label: "Information", path: "M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20 M12 11V17 M12 7V7.2" },
  firstAid: { label: "First Aid", color: "#aa334a", path: "M9 3H15V9H21V15H15V21H9V15H3V9H9Z" },
  security: { label: "Security", path: "M12 3L21 7V12Q21 18 12 22Q3 18 3 12V7Z M8 12L11 15L16 10" },
  customerService: { label: "Customer Service", path: "M4 13V10A8 8 0 0 1 20 10V17Q20 21 14 21 M3 12H7V18H3Z M17 12H21V18H17Z" },
  drinkingWater: { label: "Drinking Water", path: "M12 2C10 6 5 10 5 15a7 7 0 0 0 14 0C19 10 14 6 12 2Z M9 16Q9 18 12 18" },
  luggageStorage: { label: "Luggage Storage", path: "M4 7H20V19H4Z M9 7V3H15V7 M8 8V18 M16 8V18 M7 19V21 M17 19V21" },
  charging: { label: "Charging", path: "M13 2L4 14H11L10 22L20 10H13Z" },
};
