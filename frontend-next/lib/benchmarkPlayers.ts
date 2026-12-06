import type { Position, StatRecord } from "@/lib/api/rankings";

export interface BenchmarkPlayer {
  player_id: number;
  name: string;
  team: string;
  season: string;
  league: string;
  summary: string;
  stats: { label: string; value: string }[];
  record: StatRecord & { position: Position };
}

function rec(
  id: number,
  position: Position,
  team: string,
  league: string,
  extra: Record<string, number>,
): StatRecord & { position: Position } {
  return {
    ranking_id: id,
    team,
    competitions: league,
    position,
    calculated_score: null,
    minutes_played: extra.minutes_played ?? null,
    ...extra,
  };
}

export const benchmarkPlayers: Record<Position, BenchmarkPlayer[]> = {
  ST: [
    {
      player_id: -1,
      name: "Ronaldo Nazario",
      team: "Barcelona",
      season: "1996-97",
      league: "La Liga",
      summary:
        "At just 20 years old, Ronaldo scored 34 goals in 37 La Liga appearances for Barcelona, blending explosive acceleration, close-control dribbling at full speed, and clinical finishing inside the penalty area.",
      stats: [
        { label: "npxG/90", value: "0.92" },
        { label: "Goals/90", value: "1.05" },
        { label: "Conv%", value: "27.5%" },
      ],
      record: rec(-1, "ST", "Barcelona", "La Liga", {
        npxg_p90: 0.92,
        sot_p90: 2.6,
        goal_conversion_rate: 27.5,
        touches_in_opp_box_p90: 8.6,
        aerial_duels_won_pct: 44.0,
        goals_p90: 1.05,
        position_score: 22.0,
      }),
    },
    {
      player_id: -2,
      name: "Robert Lewandowski",
      team: "Bayern Munich",
      season: "2020-21",
      league: "Bundesliga",
      summary:
        "Lewandowski scored 41 goals in just 29 Bundesliga appearances, breaking Gerd Muller's 49-year single-season scoring record with relentless box presence and elite shot quality.",
      stats: [
        { label: "npxG/90", value: "0.92" },
        { label: "Goals/90", value: "1.25" },
        { label: "Conv%", value: "26.5%" },
      ],
      record: rec(-2, "ST", "Bayern Munich", "Bundesliga", {
        npxg_p90: 0.92,
        sot_p90: 2.55,
        goal_conversion_rate: 26.5,
        touches_in_opp_box_p90: 8.2,
        aerial_duels_won_pct: 48.0,
        goals_p90: 1.25,
        position_score: 21.8,
      }),
    },
    {
      player_id: -3,
      name: "Luis Suarez",
      team: "Barcelona",
      season: "2015-16",
      league: "La Liga",
      summary:
        "Suarez won both the Pichichi and the European Golden Shoe with 40 goals and 17 assists in 35 La Liga matches, combining ferocious pressing with razor-sharp movement between center-backs.",
      stats: [
        { label: "npxG/90", value: "0.78" },
        { label: "Goals/90", value: "1.05" },
        { label: "Conv%", value: "24.5%" },
      ],
      record: rec(-3, "ST", "Barcelona", "La Liga", {
        npxg_p90: 0.78,
        sot_p90: 2.25,
        goal_conversion_rate: 24.5,
        touches_in_opp_box_p90: 8.1,
        aerial_duels_won_pct: 39.5,
        goals_p90: 1.05,
        position_score: 20.4,
      }),
    },
  ],
  Winger: [
    {
      player_id: -4,
      name: "Lionel Messi",
      team: "Barcelona",
      season: "2011-12",
      league: "La Liga",
      summary:
        "In his historic 50-goal La Liga campaign, Messi simultaneously functioned as Barcelona's primary ball carrier, playmaker, and finisher, posting unmatched dribbling and expected goal output.",
      stats: [
        { label: "xA/90", value: "0.55" },
        { label: "Drib/90", value: "4.8" },
        { label: "npxG/90", value: "0.88" },
      ],
      record: rec(-4, "Winger", "Barcelona", "La Liga", {
        xa_p90: 0.55,
        succ_dribbles_p90: 4.8,
        key_passes_p90: 3.3,
        npxg_p90: 0.88,
        crosses_completed_p90: 1.0,
      }),
    },
    {
      player_id: -5,
      name: "Cristiano Ronaldo",
      team: "Real Madrid",
      season: "2011-12",
      league: "La Liga",
      summary:
        "Ronaldo fired Real Madrid to the 100-point La Liga title with 46 league goals and 12 assists, blending explosive wing transitions with relentless box arrivals.",
      stats: [
        { label: "xA/90", value: "0.36" },
        { label: "Drib/90", value: "2.6" },
        { label: "npxG/90", value: "0.76" },
      ],
      record: rec(-5, "Winger", "Real Madrid", "La Liga", {
        xa_p90: 0.36,
        succ_dribbles_p90: 2.6,
        key_passes_p90: 2.2,
        npxg_p90: 0.76,
        crosses_completed_p90: 1.1,
      }),
    },
    {
      player_id: -6,
      name: "Mohamed Salah",
      team: "Liverpool",
      season: "2024-25",
      league: "Premier League",
      summary:
        "Salah drove Liverpool's Premier League title charge with elite chance creation and goal threat from the right flank, pairing high-volume key passes with clinical inside-forward finishing.",
      stats: [
        { label: "xA/90", value: "0.42" },
        { label: "KP/90", value: "2.5" },
        { label: "npxG/90", value: "0.65" },
      ],
      record: rec(-6, "Winger", "Liverpool", "Premier League", {
        xa_p90: 0.42,
        succ_dribbles_p90: 2.3,
        key_passes_p90: 2.5,
        npxg_p90: 0.65,
        crosses_completed_p90: 1.1,
      }),
    },
  ],
  CAM: [
    {
      player_id: -7,
      name: "Zinedine Zidane",
      team: "Juventus",
      season: "1997-98",
      league: "Serie A",
      summary:
        "Zidane orchestrated Juventus's Scudetto and France's World Cup triumph with effortless press resistance, high-volume key passing, and unmatched control in tight central pockets.",
      stats: [
        { label: "xA/90", value: "0.42" },
        { label: "xGC/90", value: "1.15" },
        { label: "KP/90", value: "3.4" },
      ],
      record: rec(-7, "CAM", "Juventus", "Serie A", {
        xa_p90: 0.42,
        xg_chain_p90: 1.15,
        key_passes_p90: 3.4,
        fouls_won_p90: 2.3,
      }),
    },
    {
      player_id: -8,
      name: "Kaka",
      team: "AC Milan",
      season: "2006-07",
      league: "Serie A",
      summary:
        "In his Ballon d'Or-winning season, Kaka powered AC Milan's Champions League triumph with devastating vertical ball-carrying through midfield and incisive final-third passing.",
      stats: [
        { label: "xA/90", value: "0.40" },
        { label: "xGC/90", value: "1.18" },
        { label: "KP/90", value: "3.1" },
      ],
      record: rec(-8, "CAM", "AC Milan", "Serie A", {
        xa_p90: 0.4,
        xg_chain_p90: 1.18,
        key_passes_p90: 3.1,
        fouls_won_p90: 2.1,
      }),
    },
    {
      player_id: -9,
      name: "Kevin De Bruyne",
      team: "Manchester City",
      season: "2019-20",
      league: "Premier League",
      summary:
        "De Bruyne equaled the Premier League single-season assist record with 20 assists while scoring 13 goals, setting the modern standard for half-space crossing and chance creation.",
      stats: [
        { label: "xA/90", value: "0.54" },
        { label: "xGC/90", value: "1.22" },
        { label: "KP/90", value: "3.9" },
      ],
      record: rec(-9, "CAM", "Manchester City", "Premier League", {
        xa_p90: 0.54,
        xg_chain_p90: 1.22,
        key_passes_p90: 3.9,
        fouls_won_p90: 1.5,
      }),
    },
  ],
  CM: [
    {
      player_id: -10,
      name: "Xavi Hernandez",
      team: "Barcelona",
      season: "2010-11",
      league: "La Liga",
      summary:
        "Xavi dictated Barcelona's La Liga and Champions League double with 93.4% pass accuracy and 11.2 progressive passes per 90, controlling match tempo from every central zone.",
      stats: [
        { label: "Pass%", value: "93.4%" },
        { label: "Prog/90", value: "11.2" },
        { label: "xGB/90", value: "1.12" },
      ],
      record: rec(-10, "CM", "Barcelona", "La Liga", {
        xg_buildup_p90: 1.12,
        pass_accuracy_pct: 93.4,
        progressive_passes_p90: 11.2,
        interceptions_p90: 1.2,
        possession_won_midfield_p90: 5.8,
      }),
    },
    {
      player_id: -11,
      name: "Andres Iniesta",
      team: "Barcelona",
      season: "2011-12",
      league: "La Liga",
      summary:
        "Iniesta combined press-proof ball retention above 90% with line-breaking carries and subtle progression, linking Barcelona's midfield and attack in the tightest spaces.",
      stats: [
        { label: "Pass%", value: "90.2%" },
        { label: "Prog/90", value: "7.6" },
        { label: "xGB/90", value: "0.95" },
      ],
      record: rec(-11, "CM", "Barcelona", "La Liga", {
        xg_buildup_p90: 0.95,
        pass_accuracy_pct: 90.2,
        progressive_passes_p90: 7.6,
        interceptions_p90: 1.1,
        possession_won_midfield_p90: 4.9,
      }),
    },
    {
      player_id: -12,
      name: "Luka Modric",
      team: "Real Madrid",
      season: "2017-18",
      league: "La Liga",
      summary:
        "In his Ballon d'Or-winning year, Modric paired relentless midfield ball recoveries and interceptions with effortless press resistance as the connective tissue of Real Madrid.",
      stats: [
        { label: "Pass%", value: "89.8%" },
        { label: "Prog/90", value: "7.0" },
        { label: "Int/90", value: "1.6" },
      ],
      record: rec(-12, "CM", "Real Madrid", "La Liga", {
        xg_buildup_p90: 0.86,
        pass_accuracy_pct: 89.8,
        progressive_passes_p90: 7.0,
        interceptions_p90: 1.6,
        possession_won_midfield_p90: 6.1,
      }),
    },
  ],
  DM: [
    {
      player_id: -13,
      name: "Rodri",
      team: "Manchester City",
      season: "2023-24",
      league: "Premier League",
      summary:
        "Ballon d'Or winner Rodri anchored City's buildup with 92.4% pass accuracy and 1.02 xGBuildup per 90 while dominating central duels and counter-pressing recoveries.",
      stats: [
        { label: "Pass%", value: "92.4%" },
        { label: "Rec/90", value: "8.6" },
        { label: "Duel%", value: "63.0%" },
      ],
      record: rec(-13, "DM", "Manchester City", "Premier League", {
        tackles_plus_interceptions_p90: 3.9,
        ground_duels_won_pct: 63.0,
        pass_accuracy_pct: 92.4,
        ball_recoveries_p90: 8.6,
        xg_buildup_p90: 1.02,
      }),
    },
    {
      player_id: -14,
      name: "Sergio Busquets",
      team: "Barcelona",
      season: "2010-11",
      league: "La Liga",
      summary:
        "Operating as Barcelona's single pivot, Busquets controlled central zones through anticipation, first-time distribution (92.8% accuracy), and sharp tactical fouls and interceptions.",
      stats: [
        { label: "Pass%", value: "92.8%" },
        { label: "T+I/90", value: "4.5" },
        { label: "xGB/90", value: "1.05" },
      ],
      record: rec(-14, "DM", "Barcelona", "La Liga", {
        tackles_plus_interceptions_p90: 4.5,
        ground_duels_won_pct: 62.5,
        pass_accuracy_pct: 92.8,
        ball_recoveries_p90: 7.9,
        xg_buildup_p90: 1.05,
      }),
    },
    {
      player_id: -15,
      name: "N'Golo Kante",
      team: "Chelsea",
      season: "2016-17",
      league: "Premier League",
      summary:
        "PFA Player of the Year Kante averaged 6.2 tackles plus interceptions and 9.2 ball recoveries per 90, powering Chelsea's title-winning midfield with unmatched ground coverage.",
      stats: [
        { label: "T+I/90", value: "6.2" },
        { label: "Rec/90", value: "9.2" },
        { label: "Pass%", value: "88.2%" },
      ],
      record: rec(-15, "DM", "Chelsea", "Premier League", {
        tackles_plus_interceptions_p90: 6.2,
        ground_duels_won_pct: 60.5,
        pass_accuracy_pct: 88.2,
        ball_recoveries_p90: 9.2,
        xg_buildup_p90: 0.66,
      }),
    },
  ],
  CB: [
    {
      player_id: -16,
      name: "John Terry",
      team: "Chelsea",
      season: "2004-05",
      league: "Premier League",
      summary:
        "Captain of Chelsea's historic 15-goals-conceded Premier League defense, Terry dominated aerial duels (73.0%) and led the box with 6.1 clearances and 1.4 blocks per 90.",
      stats: [
        { label: "Air%", value: "73.0%" },
        { label: "Clr/90", value: "6.1" },
        { label: "GA/90", value: "0.39" },
      ],
      record: rec(-16, "CB", "Chelsea", "Premier League", {
        aerial_duels_won_pct: 73.0,
        clearances_p90: 6.1,
        blocks_p90: 1.4,
        pass_accuracy_pct: 84.0,
        goals_conceded_p90: 0.39,
      }),
    },
    {
      player_id: -17,
      name: "Virgil van Dijk",
      team: "Liverpool",
      season: "2018-19",
      league: "Premier League",
      summary:
        "PFA Player of the Year Van Dijk won 74.5% of his aerial duels while maintaining 89.7% pass accuracy, anchoring Liverpool's Champions League triumph and 97-point league campaign.",
      stats: [
        { label: "Air%", value: "74.5%" },
        { label: "Pass%", value: "89.7%" },
        { label: "GA/90", value: "0.58" },
      ],
      record: rec(-17, "CB", "Liverpool", "Premier League", {
        aerial_duels_won_pct: 74.5,
        clearances_p90: 5.2,
        blocks_p90: 0.5,
        pass_accuracy_pct: 89.7,
        goals_conceded_p90: 0.58,
      }),
    },
    {
      player_id: -18,
      name: "Fabio Cannavaro",
      team: "Juventus",
      season: "2005-06",
      league: "Serie A",
      summary:
        "Cannavaro combined razor-sharp anticipation, 5.6 clearances per 90, and fearless aerial timing to anchor Juventus's backline before captaining Italy to the 2006 World Cup and winning the Ballon d'Or.",
      stats: [
        { label: "Air%", value: "68.5%" },
        { label: "Clr/90", value: "5.6" },
        { label: "GA/90", value: "0.53" },
      ],
      record: rec(-18, "CB", "Juventus", "Serie A", {
        aerial_duels_won_pct: 68.5,
        clearances_p90: 5.6,
        blocks_p90: 1.1,
        pass_accuracy_pct: 85.5,
        goals_conceded_p90: 0.53,
      }),
    },
  ],
  FB: [
    {
      player_id: -19,
      name: "Paolo Maldini",
      team: "AC Milan",
      season: "1993-94",
      league: "Serie A",
      summary:
        "Maldini anchored Milan's legendary defense to the Serie A and Champions League double, combining immaculate 1v1 tackling (2.4/90) and interceptions (2.2/90) with 66.5% ground duels won.",
      stats: [
        { label: "Tkl/90", value: "2.4" },
        { label: "Int/90", value: "2.2" },
        { label: "Duel%", value: "66.5%" },
      ],
      record: rec(-19, "FB", "AC Milan", "Serie A", {
        tackles_p90: 2.4,
        interceptions_p90: 2.2,
        ground_duels_won_pct: 66.5,
        pass_accuracy_pct: 85.0,
      }),
    },
    {
      player_id: -20,
      name: "Philipp Lahm",
      team: "Bayern Munich",
      season: "2012-13",
      league: "Bundesliga",
      summary:
        "Captaining Bayern Munich to the continental treble, Lahm paired clean defensive timing (2.3 tackles, 1.9 interceptions per 90) with elite 90.5% pass accuracy.",
      stats: [
        { label: "Tkl/90", value: "2.3" },
        { label: "Int/90", value: "1.9" },
        { label: "Pass%", value: "90.5%" },
      ],
      record: rec(-20, "FB", "Bayern Munich", "Bundesliga", {
        tackles_p90: 2.3,
        interceptions_p90: 1.9,
        ground_duels_won_pct: 63.0,
        pass_accuracy_pct: 90.5,
      }),
    },
    {
      player_id: -21,
      name: "Dani Alves",
      team: "Barcelona",
      season: "2010-11",
      league: "La Liga",
      summary:
        "Alves provided relentless right-flank width and high-pressing defensive recoveries during Barcelona's peak, posting 87.5% pass accuracy alongside 2.1 tackles and 1.7 interceptions per 90.",
      stats: [
        { label: "Tkl/90", value: "2.1" },
        { label: "Int/90", value: "1.7" },
        { label: "Pass%", value: "87.5%" },
      ],
      record: rec(-21, "FB", "Barcelona", "La Liga", {
        tackles_p90: 2.1,
        interceptions_p90: 1.7,
        ground_duels_won_pct: 58.5,
        pass_accuracy_pct: 87.5,
      }),
    },
  ],
  WB: [
    {
      player_id: -22,
      name: "Cafu",
      team: "AS Roma",
      season: "2000-01",
      league: "Serie A",
      summary:
        "Cafu powered Roma's Scudetto-winning right flank with tireless overlapping runs, 2.10 completed crosses, and 2.4 successful dribbles per 90 minutes.",
      stats: [
        { label: "Crs/90", value: "2.10" },
        { label: "xA/90", value: "0.28" },
        { label: "Drib/90", value: "2.4" },
      ],
      record: rec(-22, "WB", "AS Roma", "Serie A", {
        crosses_completed_p90: 2.1,
        xa_p90: 0.28,
        succ_dribbles_p90: 2.4,
        interceptions_p90: 1.4,
      }),
    },
    {
      player_id: -23,
      name: "Roberto Carlos",
      team: "Real Madrid",
      season: "2001-02",
      league: "La Liga",
      summary:
        "Roberto Carlos dominated the entire left touchline in Real Madrid's Champions League-winning campaign, averaging 2.25 completed crosses and 0.27 xA per 90.",
      stats: [
        { label: "Crs/90", value: "2.25" },
        { label: "xA/90", value: "0.27" },
        { label: "Drib/90", value: "2.2" },
      ],
      record: rec(-23, "WB", "Real Madrid", "La Liga", {
        crosses_completed_p90: 2.25,
        xa_p90: 0.27,
        succ_dribbles_p90: 2.2,
        interceptions_p90: 1.3,
      }),
    },
    {
      player_id: -24,
      name: "Achraf Hakimi",
      team: "Inter Milan",
      season: "2020-21",
      league: "Serie A",
      summary:
        "Hakimi powered Inter Milan's Serie A title charge from right wing-back, stretching back fives with vertical overlapping bursts, 2.3 dribbles, and 1.45 completed crosses per 90.",
      stats: [
        { label: "Crs/90", value: "1.45" },
        { label: "xA/90", value: "0.24" },
        { label: "Drib/90", value: "2.3" },
      ],
      record: rec(-24, "WB", "Inter Milan", "Serie A", {
        crosses_completed_p90: 1.45,
        xa_p90: 0.24,
        succ_dribbles_p90: 2.3,
        interceptions_p90: 1.3,
      }),
    },
  ],
  GK: [
    {
      player_id: -25,
      name: "Manuel Neuer",
      team: "Bayern Munich",
      season: "2013-14",
      league: "Bundesliga",
      summary:
        "Neuer set the modern template for the sweeper-keeper, combining 1.8 defensive actions outside the box per 90 and 88.0% pass accuracy with elite shot-stopping.",
      stats: [
        { label: "Save%", value: "75.0%" },
        { label: "Sweep/90", value: "1.8" },
        { label: "Pass%", value: "88.0%" },
      ],
      record: rec(-25, "GK", "Bayern Munich", "Bundesliga", {
        psxg_minus_ga_p90: 0.11,
        save_pct: 75.0,
        crosses_stopped_pct: 9.1,
        def_actions_outside_box_p90: 1.8,
        pass_accuracy_pct: 88.0,
      }),
    },
    {
      player_id: -26,
      name: "Gianluigi Buffon",
      team: "Juventus",
      season: "2005-06",
      league: "Serie A",
      summary:
        "Buffon posted an extraordinary +0.20 PSxG-GA per 90 and 79.5% save rate for Juventus before backstopping Italy to the 2006 World Cup title.",
      stats: [
        { label: "PSxG-GA", value: "+0.20" },
        { label: "Save%", value: "79.5%" },
        { label: "Cross%", value: "8.6%" },
      ],
      record: rec(-26, "GK", "Juventus", "Serie A", {
        psxg_minus_ga_p90: 0.2,
        save_pct: 79.5,
        crosses_stopped_pct: 8.6,
        def_actions_outside_box_p90: 1.0,
        pass_accuracy_pct: 78.5,
      }),
    },
    {
      player_id: -27,
      name: "Thibaut Courtois",
      team: "Real Madrid",
      season: "2021-22",
      league: "La Liga",
      summary:
        "Courtois anchored Real Madrid's La Liga and Champions League double with +0.18 PSxG-GA per 90, a 78.5% save percentage, and decisive high-xG stops.",
      stats: [
        { label: "PSxG-GA", value: "+0.18" },
        { label: "Save%", value: "78.5%" },
        { label: "Pass%", value: "81.0%" },
      ],
      record: rec(-27, "GK", "Real Madrid", "La Liga", {
        psxg_minus_ga_p90: 0.18,
        save_pct: 78.5,
        crosses_stopped_pct: 7.6,
        def_actions_outside_box_p90: 0.7,
        pass_accuracy_pct: 81.0,
      }),
    },
  ],
};
