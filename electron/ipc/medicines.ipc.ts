import { registerIpc } from "./helper";
import { MedicineService } from "../services/medicines.service";

export function registerMedicinesIpc(): void {
  registerIpc("medicines:getAll", () => MedicineService.getAll());
  registerIpc("medicines:getCatalog", (query?: unknown) => MedicineService.getCatalog(query));
  registerIpc("medicines:getById", (id: string) => MedicineService.getById(id));
  registerIpc("medicines:create", (input: unknown) => MedicineService.create(input));
  registerIpc("medicines:update", (id: string, input: unknown) => MedicineService.update(id, input));
  registerIpc("medicines:changeBaseUnit", (id: string, input: unknown) => MedicineService.changeBaseUnit(id, input));
  registerIpc("medicines:archive", (id: string) => MedicineService.archive(id));
  registerIpc("medicines:restore", (id: string) => MedicineService.restore(id));
  registerIpc("medicines:deletePermanent", (id: string) => MedicineService.deletePermanent(id));
  registerIpc("medicines:getCategories", () => MedicineService.getCategories());
  registerIpc("medicines:getCategoriesOverview", (query?: unknown) => MedicineService.getCategoriesOverview(query));
  registerIpc("medicines:createCategory", (input: unknown) => MedicineService.createCategory(input));
  registerIpc("medicines:updateCategory", (id: string, input: unknown) => MedicineService.updateCategory(id, input));
  registerIpc("medicines:toggleCategory", (id: string) => MedicineService.toggleCategory(id));
  registerIpc("medicines:deleteCategory", (id: string) => MedicineService.deleteCategory(id));
  registerIpc("medicines:getMasterOptions", (kind?: string) => MedicineService.getMasterOptions(kind));
  registerIpc("medicines:getMasterOptionsOverview", (query?: unknown) =>
    MedicineService.getMasterOptionsOverview(query)
  );
  registerIpc("medicines:createMasterOption", (input: unknown) => MedicineService.createMasterOption(input));
  registerIpc("medicines:updateMasterOption", (id: string, input: unknown) =>
    MedicineService.updateMasterOption(id, input)
  );
  registerIpc("medicines:toggleMasterOption", (id: string) => MedicineService.toggleMasterOption(id));
  registerIpc("medicines:deleteMasterOption", (id: string) => MedicineService.deleteMasterOption(id));
}
