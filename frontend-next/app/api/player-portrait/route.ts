import type { NextRequest } from "next/server";

interface SportsDbPlayer {
  strPlayer?: string;
  strPlayerAlternate?: string;
  strTeam?: string;
  strSport?: string;
  strCutout?: string;
  strThumb?: string;
  strRender?: string;
}

function normalize(text = "") {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

const clubAliases: Record<string, string> = {
  parissaintgermain: "psg",
  parissg: "psg",
  fcbarcelona: "barcelona",
  barcelona: "barcelona",
  realmadrid: "realmadrid",
  realmadridcf: "realmadrid",
  atleticomadrid: "atleticomadrid",
  atleticodemadrid: "atleticomadrid",
  bayernmunich: "bayernmunchen",
  fcbayernmunich: "bayernmunchen",
  fcbayernmunchen: "bayernmunchen",
  bayernmunchen: "bayernmunchen",
  bayer04leverkusen: "bayerleverkusen",
  bayerleverkusen: "bayerleverkusen",
  borussiadortmund: "dortmund",
  dortmund: "dortmund",
  inter: "intermilan",
  intermilan: "intermilan",
  internazionale: "intermilan",
  fcinternazionalemilano: "intermilan",
  acmilan: "milan",
  milan: "milan",
  manchestercity: "mancity",
  mancity: "mancity",
  manchesterunited: "manutd",
  manutd: "manutd",
  tottenhamhotspur: "tottenham",
  tottenham: "tottenham",
  spurs: "tottenham",
  newcastleunited: "newcastle",
  newcastle: "newcastle",
  sportingcp: "sporting",
  sportinglisbon: "sporting",
  slbenfica: "benfica",
  benfica: "benfica",
  fcporto: "porto",
  porto: "porto",
};

function normalizeClub(text = "") {
  const key = normalize(text);
  if (clubAliases[key]) return clubAliases[key];
  const stripped = text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\b(fc|cf|sc|ac|as|ss|afc|rcd|ud|sd|sl|sv|tsg|vfb|vfl|rb|ogc|rc)\b/g, "")
    .replace(/[^\p{L}\p{N}]/gu, "");
  return clubAliases[stripped] ?? stripped;
}

function playerNames(p: SportsDbPlayer) {
  return [p.strPlayer ?? "", ...(p.strPlayerAlternate ?? "").split(/[,;/]/)]
    .map(normalize)
    .filter(Boolean);
}

export async function GET(request: NextRequest) {
  const name = request.nextUrl.searchParams.get("name")?.trim();
  const team = request.nextUrl.searchParams.get("team")?.trim();
  const historical = request.nextUrl.searchParams.get("historical") === "1";
  if (!name || !team || name.length > 150 || team.length > 150) {
    return Response.json({ image: null }, { status: 400 });
  }

  const url = new URL("https://www.thesportsdb.com/api/v1/json/123/searchplayers.php");
  url.searchParams.set("p", name);
  try {
    const response = await fetch(url, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(6000) });
    if (!response.ok) return Response.json({ image: null }, { status: 503 });
    const { player } = await response.json() as { player: SportsDbPlayer[] | null };
    const targetName = normalize(name);
    const targetClub = normalizeClub(team);
    const nameMatches = (player ?? []).filter(p =>
      p.strSport === "Soccer" && playerNames(p).includes(targetName),
    );
    const clubMatches = nameMatches.filter(p => normalizeClub(p.strTeam) === targetClub);
    const matches = clubMatches.length > 0 ? clubMatches : historical ? nameMatches : [];
    const match = matches.length === 1 ? matches[0] : null;
    const image = [match?.strCutout, match?.strThumb, match?.strRender].find(src =>
      src && /^https:\/\/(?:[a-z0-9-]+\.)?thesportsdb\.com\/images\/media\/player\//i.test(src),
    );
    return Response.json({ image: image || null }, { headers: { "Cache-Control": "public, max-age=3600" } });
  } catch {
    return Response.json({ image: null }, { status: 503 });
  }
}
