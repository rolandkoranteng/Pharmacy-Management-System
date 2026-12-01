import { registerIpc } from "./helper";
import { InventoryService } from "../services/inventory.service";

export function registerInventoryIpc(): void {
  registerIpc("inventory:getStockOverview", (query?: unknown) => InventoryService.getStockOverview(query));
  registerIpc("inventory:getBatchesCatalog", (query?: unknown) => InventoryService.getBatchesCatalog(query));
  registerIpc("inventory:getBatches", () => InventoryService.getBatches());
  registerIpc("inventory:getLowStock", () => InventoryService.getLowStock());
  registerIpc("inventory:getLowStockOverview", (query?: unknown) => InventoryService.getLowStockOverview(query));
  registerIpc("inventory:getExpiringOrExpired", (days?: number) => InventoryService.getExpiringOrExpired(days));
  registerIpc("inventory:getExpiringOverview", (query?: unknown) => InventoryService.getExpiringOverview(query));
  registerIpc("inventory:getAdjustmentsData", (query?: unknown) => InventoryService.getAdjustmentsData(query));
  registerIpc("inventory:adjustStock", (input: unknown) => InventoryService.adjustStock(input));
  registerIpc("inventory:getMovements", () => InventoryService.getMovements());
  registerIpc("inventory:getMovementsCatalog", (query?: unknown) => InventoryService.getMovementsCatalog(query));
}
