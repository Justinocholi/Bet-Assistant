import { notFound } from "next/navigation";
import { MatchDetails } from "@/components/match-details";
import { getMatch } from "@/lib/provider";

export const dynamic = "force-dynamic";
export const metadata = { title: "Match details" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const match = await getMatch(id);
  if (!match) notFound();
  return <MatchDetails match={match} />;
}
