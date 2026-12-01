import { registerIpc } from "./helper";
import { PurchaseService } from "../services/purchases.service";

export function registerPurchasesIpc(): void {
  registerIpc("purchases:getAll", () => PurchaseService.getAll());
  registerIpc("purchases:getCatalog", (query?: unknown) => PurchaseService.getCatalog(query));
  registerIpc("purchases:getFormData", () => PurchaseService.getFormData());
  registerIpc("purchases:getById", (id: string) => PurchaseService.getById(id));
  registerIpc("purchases:create", (input: unknown) => PurchaseService.create(input));
  registerIpc("purchases:receiveStock", (input: unknown) => PurchaseService.receiveStock(input));
}
