import { batmanDb, exportFullBackupJson } from "./batmanDb";
import { writeAutoBackupFile } from "@/lib/platform";
import { localIso } from "@/lib/date";

export async function runAutoBackup(): Promise<string | null> {
  try {
    const json = await exportFullBackupJson();
    const ok = await writeAutoBackupFile(json, localIso());
    if (!ok) return null;
    const now = new Date().toISOString();
    await batmanDb.settings.update("singleton", { lastBackupAt: now });
    return now;
  } catch {
    return null;
  }
}
