import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import ts from "typescript";

const source = await readFile(new URL("../lib/europeanXI.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;

const xi = {};
vm.runInNewContext(compiled, { exports: xi });

function player(id, name, score, minutes = 900) {
  return {
    player_id: id,
    player_name: name,
    ranking_id: id * 10,
    team: "Club " + id,
    competitions: "EPL,UCL",
    calculated_score: score,
    minutes_played: minutes,
  };
}

test("buildEuropeanXI selects 4-3-3 using higher-rated FB/WB and DM/CM without duplicating players", () => {
  const result = xi.buildEuropeanXI({
    GK: [player(1, "Keeper One", 820)],
    CB: [player(2, "Center Back A", 850), player(3, "Center Back B", 830)],
    FB: [player(4, "Fullback A", 860), player(5, "Fullback B", 790)],
    WB: [player(6, "Wingback A", 845), player(4, "Fullback A", 810)],
    DM: [player(7, "Deep Mid A", 880), player(8, "Deep Mid B", 805)],
    CM: [player(9, "Central Mid A", 870), player(10, "Central Mid B", 815)],
    CAM: [player(11, "Playmaker", 895), player(12, "Playmaker Backup", 840)],
    Winger: [player(13, "Winger Left", 910), player(11, "Playmaker", 890), player(14, "Winger Right", 875)],
    ST: [player(15, "Striker One", 940)],
  });

  assert.equal(result.goalkeeper.player.player_id, 1);
  assert.deepEqual(
    JSON.parse(JSON.stringify(result.defense.map(s => [s.position, s.player.player_id]))),
    [
      ["FB", 4],
      ["CB", 2],
      ["CB", 3],
      ["WB", 6],
    ],
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(result.midfield.map(s => [s.position, s.player.player_id]))),
    [
      ["DM", 7],
      ["CAM", 11],
      ["CM", 9],
    ],
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(result.attack.map(s => [s.position, s.player.player_id]))),
    [
      ["Winger", 13],
      ["ST", 15],
      ["Winger", 14],
    ],
  );

  // Ratings are normalized by dividing by 10
  assert.equal(xi.formatRating(result.goalkeeper.rating), "82.0");
  assert.equal(xi.formatRating(result.attack[1].rating), "94.0");
  assert.equal(xi.formatRating(result.averageRating), "87.0");
});

test("normalizeRating and formatRating handle null and non-finite scores", () => {
  assert.equal(xi.normalizeRating(867), 86.7);
  assert.equal(xi.normalizeRating(null), null);
  assert.equal(xi.normalizeRating(Number.NaN), null);
  assert.equal(xi.formatRating(null), "—");
  assert.equal(xi.formatRating(86.7), "86.7");
});
