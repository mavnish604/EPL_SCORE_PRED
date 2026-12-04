import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { createRequire } from "node:module";
import ts from "typescript";

async function compile(relativePath) {
  const source = await readFile(new URL(relativePath, import.meta.url), "utf8");
  return ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
  } }).outputText;
}

const rankingsCode = await compile("../lib/api/rankings.ts");
const portraitCode = await compile("../app/api/player-portrait/route.ts");

function rankingsClient(session, fetch) {
  const exports = {};
  vm.runInNewContext(rankingsCode, { exports, URLSearchParams, fetch,
    require: id => id === "@/lib/auth" ? { readAuthSession: session } : { API_ORIGIN: "https://backend.example" },
  });
  return exports;
}

test("all protected reads use the current account's fresh bearer and the backend origin", async () => {
  let sessions = 0;
  const requests = [];
  const api = rankingsClient(async () => ({ data: { user: { id: "user" }, session: { token: String(++sessions) } } }),
    async (url, init) => { requests.push({ url, init }); return Response.json({}); });
  const paths = [api.leaderboardPath("Winger", "2026-2027", true, 20), api.searchPath(" Di María "), api.playerPath(19, "2025-2026")];
  for (const path of paths) await api.requestRankings(path, "user", new AbortController().signal);
  assert.deepEqual(requests.map(r => r.url), [
    "https://backend.example/rankings/Winger?season=2026-2027&include_outside_top_5=false&limit=21&offset=20",
    "https://backend.example/rankings/search?q=Di+Mar%C3%ADa&limit=20",
    "https://backend.example/rankings/player/19?season=2025-2026",
  ]);
  assert.deepEqual(requests.map(r => r.init.headers.Authorization), ["Bearer 1", "Bearer 2", "Bearer 3"]);
  assert.ok(requests.every(r => r.init.cache === "no-store"));
});

test("missing or switched accounts cannot fetch rankings, and backend errors retain status and detail", async () => {
  for (const data of [null, { user: { id: "other" }, session: { token: "other-session" } }]) {
    const api = rankingsClient(async () => ({ data }), () => assert.fail("unexpected rankings request"));
    await assert.rejects(api.requestRankings("/rankings/ST", "user", new AbortController().signal), { status: 401 });
  }
  for (const status of [401, 404, 503]) {
    const api = rankingsClient(async () => ({ data: { user: { id: "user" }, session: { token: "jwt" } } }),
      () => Response.json({ detail: "Backend detail" }, { status }));
    await assert.rejects(api.requestRankings("/rankings/ST", "user", new AbortController().signal), { status, message: "Backend detail" });
  }
});

test("portraits require an unambiguous football player and club match and a provider image URL", async () => {
  const image = "https://r2.thesportsdb.com/images/media/player/thumb/one.jpg";
  const player = { strPlayer: "Di María", strSport: "Soccer", strTeam: "Benfica", strThumb: image };
  for (const [rows, expected] of [
    [[player], image], [null, null], [[player, player], null],
    [[{ ...player, strSport: "Basketball" }], null], [[{ ...player, strTeam: "Another club" }], null],
    [[{ ...player, strThumb: "https://other.example/test.jpg" }], null],
  ]) {
    const exports = {};
    vm.runInNewContext(portraitCode, { exports, URL, Response, AbortSignal,
      fetch: async url => {
        assert.equal(url.searchParams.get("p"), "Di Maria");
        return Response.json({ player: rows });
      },
    });
    const res = await exports.GET({ nextUrl: new URL("https://local.example/api/player-portrait?name=Di+Maria&team=Benfica") });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).image, expected);
  }

  const aliasExports = {};
  vm.runInNewContext(portraitCode, { exports: aliasExports, URL, Response, AbortSignal,
    fetch: async () => Response.json({
      player: [{
        strPlayer: "Rodrigo Hernandez",
        strPlayerAlternate: "Rodri",
        strSport: "Soccer",
        strTeam: "Man City",
        strRender: image,
      }],
    }),
  });
  const aliasRes = await aliasExports.GET({ nextUrl: new URL("https://local.example/api/player-portrait?name=Rodri&team=Manchester+City") });
  assert.equal(aliasRes.status, 200);
  assert.equal((await aliasRes.json()).image, image);
});

test("position PCA retains one point per player and excludes identifiers, constant metrics and missing records", async () => {
  const exports = {};
  const require = createRequire(import.meta.url);
  vm.runInNewContext(await compile("../lib/positionAnalysis.ts"), {
    exports, require: id => id === "./playerMetrics" ? { metricLabel: key => key } : require(id),
  });
  const row = (id, minutes, value) => ({
    player_id: id, ranking_id: id + 10, minutes_played: minutes, calculated_score: 900-id,
    sot_p90: value, npxg_p90: value === null ? null : value * 2, other_p90: 4,
  });
  const rows = [row(1, 500, 0), row(1, 20, 10), row(2, 900, 1), row(3, 400, 2), row(4, 900, null)];
  const model = exports.projectPosition(rows);
  assert.deepEqual(Array.from(model.metrics), ["npxg_p90", "sot_p90"]);
  assert.equal(model.points.length, 3);
  assert.equal(model.excluded, 1);
  assert.equal(model.variance.length, 1);
  assert.ok(Math.abs(model.variance[0] - 1) < 1e-9);
  assert.ok(Math.abs(model.points[1].coords[0]) < 1e-9);
  assert.equal(model.points[0].player.minutes_played, 500);
  assert.equal(exports.projectPosition([rows[0]]), null);
  assert.equal(exports.percentile(2, [1, 2, 2, 3]), 50);
  assert.equal(exports.measure({ minutes_played: 180, blocks: 6 }, "blocks"), 3);
});

test("OAuth callback is consumed once and a spent callback restores the session via cookie", async () => {
  const code = await compile("../lib/auth.ts");
  for (const behavior of ["success", "returned-400", "thrown-400", "network-error"]) {
    const link = "https://front.example/rankings?neon_auth_session_verifier=single-use&view=xi#team";
    const clean = "https://front.example/rankings?view=xi#team";
    const location = { href: link };
    const history = { replaceState(state, _, href) { assert.equal(state, null); location.href = href; } };
    let reads = 0;
    const session = { data: { user: { id: "user" } }, error: null };
    const client = { getSession: async options => {
      reads++;
      if (reads === 1) {
        assert.equal(location.href, link);
        if (behavior === "returned-400") return { data: null, error: { status: 400 } };
        if (behavior === "thrown-400") throw Object.assign(new Error("HTTP 400"), { status: 400 });
        if (behavior === "network-error") throw new Error("offline");
        location.href = clean; // SDK cleaned location without notifying Next.
      } else {
        assert.equal(location.href, clean);
        assert.equal(options.fetchOptions.headers["X-Force-Fetch"], "true");
      }
      return session;
    } };
    const api = {};
    vm.runInNewContext(code, {
      exports: api, window: { location, history }, URL, process: { env: { NEXT_PUBLIC_NEON_AUTH_URL: "https://auth.example" } },
      require: () => ({ createAuthClient: () => client, BetterAuthReactAdapter: () => ({}) }),
    });
    if (behavior === "network-error") {
      await assert.rejects(api.readAuthSession(), /offline/);
      assert.equal(location.href, link);
    } else {
      const results = await Promise.all([api.readAuthSession(), ...(behavior === "success" ? [] : [api.readAuthSession()])]);
      assert.ok(results.every(result => result === session));
      assert.equal(location.href, clean);
      assert.equal(reads, behavior === "success" ? 1 : 2);
    }
  }
});

test("European XI renews a rejected bearer once using the same account's session", async () => {
  const reads = [];
  const api = rankingsClient(async force => {
    reads.push(force);
    return { data: { user: { id: "user" }, session: { token: force ? "new" : "old" } } };
  }, async (_, init) => init.headers.Authorization === "Bearer new"
    ? Response.json({ players: [] }) : Response.json({}, { status: 401 }));
  const result = await api.requestEuropeanXI("2026-2027", false, "user", new AbortController().signal);
  assert.equal(Object.keys(result).length, 9);
  assert.deepEqual(reads, [false, true]);
});
