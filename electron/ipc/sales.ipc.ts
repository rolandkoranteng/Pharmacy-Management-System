import { registerIpc } from "./helper";
import { SalesService } from "../services/sales.service";

export function registerSalesIpc(): void {
  registerIpc("sales:getPosCatalog", () => SalesService.getPosCatalog());
  registerIpc("sales:getHistory", (query?: unknown) => SalesService.getSalesHistory(query));
  registerIpc("sales:getAll", () => SalesService.getAll());
  registerIpc("sales:getById", (id: string) => SalesService.getById(id));
  registerIpc("sales:create", (input: unknown) => SalesService.createSale(input));
  registerIpc("sales:processReturn", (input: unknown) => SalesService.processReturn(input));
  registerIpc("sales:getReturns", () => SalesService.getReturns());
  registerIpc("sales:getReturnsData", (query?: unknown) => SalesService.getReturnsData(query));
}
