import { Guard } from "@/components/app/guard";
import { LogsPage } from "@/components/app/logs/logs-page";

export const metadata = { title: "Logs" };

export default function Page() {
  return (
    <Guard perm="audit.view">
      <LogsPage />
    </Guard>
  );
}
