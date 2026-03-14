import * as fs from "fs";
import * as path from "path";
import * as os from "os";

export interface NordstromCredentials {
  email: string;
  password: string;
}

const CREDS_FILE = path.join(os.homedir(), ".nordstrom-mcp", "credentials.json");

export function loadCredentials(): NordstromCredentials | null {
  // 1. Environment variables take priority
  if (process.env.NORDSTROM_EMAIL && process.env.NORDSTROM_PASSWORD) {
    return {
      email: process.env.NORDSTROM_EMAIL,
      password: process.env.NORDSTROM_PASSWORD,
    };
  }

  // 2. Fall back to credentials file
  if (fs.existsSync(CREDS_FILE)) {
    try {
      const raw = fs.readFileSync(CREDS_FILE, "utf-8");
      const parsed = JSON.parse(raw) as NordstromCredentials;
      if (parsed.email && parsed.password) {
        return parsed;
      }
    } catch {
      // ignore malformed file
    }
  }

  return null;
}

export function saveCredentials(creds: NordstromCredentials): void {
  const dir = path.dirname(CREDS_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(CREDS_FILE, JSON.stringify(creds, null, 2), { mode: 0o600 });
}
