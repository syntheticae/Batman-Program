import { batmanDb, exportFullBackupJson } from "./batmanDb";
import { writeAutoBackupFile } from "@/lib/platform";

export async function runAutoBackup(): Promise<string | null> {
  try {
    const json = await exportFullBackupJson();
    const ok = await writeAutoBackupFile(json);
    if (!ok) return null;
    const now = new Date().toISOString();
    await batmanDb.settings.update("singleton", { lastBackupAt: now });
    return now;
  } catch {
    return null;
  }
}
