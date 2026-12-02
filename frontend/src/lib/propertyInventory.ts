import type { PropertyInventoryDetails } from "./types";

type InventoryField = {
  key: keyof PropertyInventoryDetails;
  label: string;
  type?: "date" | "number";
};

export function isRentalCategory(category: string) {
  return category === "RENT" || category === "LEASE";
}

export function inventoryFields(type: string, category: string): InventoryField[] {
  const isPlot = type === "PLOT";
  const isCommercial = category === "COMMERCIAL" || ["OFFICE", "RETAIL", "WAREHOUSE"].includes(type);
  const isRental = isRentalCategory(category);
  const fields: InventoryField[] = [
    { key: "projectName", label: "Project" },
    { key: "projectPhase", label: "Phase" },
    { key: "unitNumber", label: isPlot ? "Plot number" : "Unit number" },
  ];
  if (!isPlot) {
    fields.push({ key: "buildingName", label: "Tower / block" }, { key: "floorLevel", label: "Floor" });
  }
  if (isPlot || !isCommercial) fields.push({ key: "facing", label: "Facing" });
  if (isCommercial) fields.push({ key: "permittedUse", label: "Permitted use" });
  fields.push({ key: "availableFrom", label: "Available from", type: "date" });
  if (isRental) {
    fields.push(
      { key: "securityDeposit", label: "Security deposit", type: "number" },
      { key: "leaseExpiresAt", label: "Lease expiry", type: "date" },
    );
  } else if (!isPlot) fields.push({ key: "handoverDate", label: "Handover date", type: "date" });
  return fields;
}
