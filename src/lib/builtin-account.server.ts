import { createHash, timingSafeEqual } from "crypto";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";

// Встроенный администратор (Адилет 10.12): входит всегда, даже на пустой или пересозданной базе.
// Почта и пароль задаются только в .env сервера: репозиторий публичный, и пароль в коде
// открыл бы вход в любую установку. Нет переменных — аккаунта нет.
const same = (a: string, b: string) =>
  timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

export async function ensureBuiltinAccount(email: string, password: string) {
  const login = process.env.BUILTIN_ADMIN_EMAIL;
  const secret = process.env.BUILTIN_ADMIN_PASSWORD;
  // короткий пароль не принимаем: это вход администратора
  if (!login || !secret || secret.length < 12) return;
  if (email !== login || !same(password, secret)) return;

  const hash = await bcrypt.hash(secret, 10);
  await prisma.user.upsert({
    where: { email: login },
    update: { password: hash, role: "ADMIN" },
    create: { email: login, password: hash, role: "ADMIN", name: "Администратор" },
  });
}
