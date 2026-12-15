import { getMatch } from "@/lib/provider";

export async function GET(request: Request) {
  const ids = [...new Set(new URL(request.url).searchParams.getAll("id"))];
  if (ids.length > 25 || ids.some(id => !/^[a-zA-Z0-9_.-]{1,100}$/.test(id))) {
    return Response.json({ error: "Invalid fixture IDs." }, { status: 400 });
  }
  const matches = await Promise.all(ids.map(getMatch));
  return Response.json(matches.filter(match => match !== undefined), {
    headers: { "Cache-Control": "no-store" },
  });
}
