import type { NextRequest } from "next/server";

interface SportsDbPlayer {
  strPlayer?: string;
  strTeam?: string;
  strSport?: string;
  strCutout?: string;
  strThumb?: string;
}

function normalize(text = "") {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

export async function GET(request: NextRequest) {
  const name = request.nextUrl.searchParams.get("name")?.trim();
  const team = request.nextUrl.searchParams.get("team")?.trim();
  if (!name || !team || name.length > 150 || team.length > 150) {
    return Response.json({ image: null }, { status: 400 });
  }

  const url = new URL("https://www.thesportsdb.com/api/v1/json/123/searchplayers.php");
  url.searchParams.set("p", name);
  try {
    const response = await fetch(url, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(6000) });
    if (!response.ok) return Response.json({ image: null }, { status: 503 });
    const { player } = await response.json() as { player: SportsDbPlayer[] | null };
    const matches = (player ?? []).filter(p =>
      p.strSport === "Soccer" && normalize(p.strPlayer) === normalize(name) && normalize(p.strTeam) === normalize(team),
    );
    const match = matches.length === 1 ? matches[0] : null;
    const image = [match?.strCutout, match?.strThumb].find(src =>
      src && /^https:\/\/(?:[a-z0-9-]+\.)?thesportsdb\.com\/images\/media\/player\//i.test(src),
    );
    return Response.json({ image: image || null }, { headers: { "Cache-Control": "public, max-age=3600" } });
  } catch {
    return Response.json({ image: null }, { status: 503 });
  }
}
