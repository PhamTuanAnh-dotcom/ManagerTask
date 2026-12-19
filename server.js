import "dotenv/config";
import express from "express";
import session from "express-session";
import path from "path";
import { fileURLToPath } from "url";
import authRoutes from "./routes/authRoutes.js";
import taskRoutes from "./routes/taskRoutes.js";
import { migrateTeams } from "./utils/migrateTeams.js";
import { migrateWork } from "./utils/migrateWork.js";

const app = express();
const PORT = process.env.PORT || 5000;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.use(
  express.urlencoded({ extended: true, limit: "3mb", parameterLimit: 10000 }),
);
app.use(express.json());
app.use("/reports", (req, res) => res.sendStatus(404));
app.use("/css", express.static(path.join(__dirname, "public", "css")));
app.use(
  session({
    secret: process.env.SESSION_SECRET || "managertask_secret_key",
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 24 * 60 * 60 * 1000, httpOnly: true, sameSite: "lax" },
  }),
);
app.use("/auth", authRoutes);
app.use("/", taskRoutes);
try {
  await migrateTeams();
  await migrateWork();
  app.listen(PORT, () =>
    console.log("Hệ thống đang chạy tại http://localhost:" + PORT),
  );
} catch (error) {
  console.error(
    "Không thể khởi tạo cơ sở dữ liệu:",
    error.message || error.code || error.name,
  );
  process.exitCode = 1;
}
