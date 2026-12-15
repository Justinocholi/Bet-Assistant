import { Suspense } from "react";
import DashboardSkeleton from "@/components/dashboard-skeleton";
import { Dashboard } from "@/components/dashboard";
import { getDashboard } from "@/lib/provider";

export const dynamic = "force-dynamic";

export default function Page() {
  return <Suspense fallback={<DashboardSkeleton />}><FixtureScreen /></Suspense>;
}

async function FixtureScreen() {
  return <Dashboard {...await getDashboard()} view="home" />;
}
