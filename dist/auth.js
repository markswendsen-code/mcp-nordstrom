"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadCredentials = loadCredentials;
exports.saveCredentials = saveCredentials;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const os = __importStar(require("os"));
const CREDS_FILE = path.join(os.homedir(), ".nordstrom-mcp", "credentials.json");
function loadCredentials() {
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
            const parsed = JSON.parse(raw);
            if (parsed.email && parsed.password) {
                return parsed;
            }
        }
        catch {
            // ignore malformed file
        }
    }
    return null;
}
function saveCredentials(creds) {
    const dir = path.dirname(CREDS_FILE);
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(CREDS_FILE, JSON.stringify(creds, null, 2), { mode: 0o600 });
}
//# sourceMappingURL=auth.js.map