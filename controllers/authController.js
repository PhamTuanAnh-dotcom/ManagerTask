import db from "../config/db.js";
import bcrypt from "bcryptjs";
import { action, fail, flash } from "../utils/access.js";

export const getLoginPage = (req, res) => req.session.user
  ? res.redirect("/projects") : res.render("index", { error: null, tab: "login" });
export const register = async (req, res) => {
  const render = error => res.render("index", { error, tab: "register" });
  try {
    const username = String(req.body.username || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase() || null;
    const password = String(req.body.password || "");
    if (!username || username.length > 50 || username.includes("@") || !password) return render("Tên đăng nhập hoặc mật khẩu không hợp lệ.");
    if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return render("Email không hợp lệ.");
    const [existing] = await db.query("SELECT id FROM users WHERE username = ? OR email = ?", [username, email]);
    if (existing.length) return render("Tên đăng nhập hoặc email đã tồn tại.");
    const hash = await bcrypt.hash(password, 10);
    await db.query("INSERT INTO users (username, email, password) VALUES (?, ?, ?)", [username, email, hash]);
    return res.render("index", { error: "Đăng ký thành công. Hãy đăng nhập.", tab: "login" });
  } catch (error) {
    console.error("Lỗi đăng ký:", error.message);
    return render("Không thể đăng ký tài khoản.");
  }
};
export const login = async (req, res) => {
  const render = error => res.render("index", { error, tab: "login" });
  try {
    const identifier = String(req.body.username || "").trim();
    const [users] = await db.query("SELECT * FROM users WHERE username = ? OR email = ? ORDER BY username = ? DESC LIMIT 1", [identifier, identifier.toLowerCase(), identifier]);
    if (!users.length || !await bcrypt.compare(String(req.body.password || ""), users[0].password)) return render("Tài khoản hoặc mật khẩu không chính xác.");
    const user = users[0];
    req.session.user = { id: user.id, username: user.username };
    res.redirect("/projects");
  } catch (error) {
    console.error("Lỗi đăng nhập:", error.message);
    return render("Không thể đăng nhập.");
  }
};
export const logout = (req, res) => req.session.destroy(() => res.redirect("/auth/login"));

export const setEmail = action(async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("Email không hợp lệ.");
  const [rows] = await db.query("SELECT id FROM users WHERE email = ? AND id <> ?", [email, req.session.user.id]);
  if (rows.length) fail("Email đã được sử dụng.");
  await db.query("UPDATE users SET email = ? WHERE id = ?", [email, req.session.user.id]);
  flash(req, "Đã cập nhật email tài khoản.");
  res.redirect("/projects");
});
