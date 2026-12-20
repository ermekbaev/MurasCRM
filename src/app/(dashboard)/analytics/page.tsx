import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import AnalyticsClient from "./AnalyticsClient";

export default async function AnalyticsPage() {
  const session = await auth();
  const me = session
    ? await prisma.user.findUnique({
        where: { id: session.user.id },
        select: { analyticsLayout: true },
      })
    : null;
  return (
    <AnalyticsClient
      savedLayout={me?.analyticsLayout ?? null}
      localOnly={session?.user.id === "u-demo"}
    />
  );
}
