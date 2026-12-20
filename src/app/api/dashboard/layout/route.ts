import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { requireAuth } from "@/lib/api";
import { prisma } from "@/lib/prisma";

const id = z.string().max(40);
const schema = z
  .object({
    items: z
      .array(z.object({ i: id, x: z.number().int(), y: z.number().int(), w: z.number().int(), h: z.number().int() }))
      .max(40),
    order: z.array(id).max(40),
    hidden: z.array(id).max(40),
  })
  .nullable();

// Раскладка главной у каждого сотрудника своя. null = вернуть стандартную.
export async function PUT(req: Request) {
  const session = await requireAuth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = schema.safeParse(await req.json().catch(() => undefined));
  if (!parsed.success) return NextResponse.json({ error: "Неверные данные" }, { status: 400 });

  await prisma.user.update({
    where: { id: session.user.id },
    data: { dashboardLayout: parsed.data ?? Prisma.DbNull },
  });
  return NextResponse.json({ ok: true });
}
