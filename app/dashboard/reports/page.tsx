import { redirect } from "next/navigation";
export default function ReportsIndexRedirect() {
  redirect("/dashboard/reports/sales");
}
