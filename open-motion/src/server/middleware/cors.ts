import cors from "cors";
import { HttpError } from "./error.js";
import { config } from "../../config.js";

/** Origin allowlist driven by CORS_ORIGIN env (comma-separated). Defaults to localhost + 127.0.0.1 on the web port. */
export const corsMiddleware = cors({
  origin: (origin, cb) => {
    const raw =
      config.CORS_ORIGIN ??
      `http://localhost:6000,http://127.0.0.1:6000,http://localhost:6001,http://127.0.0.1:6001,http://localhost:${config.PORT},http://127.0.0.1:${config.PORT}`;
    if (raw === "*" && config.OPENMOTION_API_KEY) return cb(null, true);
    const allowlist = raw.split(",").map((s) => s.trim());
    if (!origin || allowlist.includes(origin)) return cb(null, true);
    cb(new HttpError(403, "Origin not allowed"));
  },
  credentials: true,
});
