import { Suspense } from "react";
import DashboardSkeleton from "@/components/dashboard-skeleton";
import { Dashboard } from "@/components/dashboard";
import { getDashboard } from "@/lib/provider";

export const metadata = { title: "Matches" };

type Props = { searchParams: Promise<{ date?: string | string[] }> };

export default function Page({ searchParams }: Props) {
  return <Suspense fallback={<DashboardSkeleton />}><FixtureScreen searchParams={searchParams} /></Suspense>;
}

async function FixtureScreen({ searchParams }: Props) {
  const { date } = await searchParams;
  return <Dashboard {...await getDashboard(date)} view="matches" />;
}
