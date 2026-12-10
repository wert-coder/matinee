import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { Recommender } from "../worker/src/recommender.ts";

const catalogue = JSON.parse(
  await readFile(new URL("../web/public/data/catalogue.json", import.meta.url), "utf8"),
);
const recommender = new Recommender(catalogue);
const byTitle = new Map(catalogue.films.map((film) => [film.title.toLowerCase(), film]));

function film(title) {
  const found = byTitle.get(title.toLowerCase());
  assert.ok(found, `catalogue is missing "${title}"`);
  return found;
}

const scenarios = [
  { name: "one", likes: ["Parasite"] },
  { name: "one-eeaao", likes: ["Everything Everywhere All at Once"] },
  { name: "one-scream", likes: ["Scream VI"] },
  { name: "two", likes: ["Parasite", "Everything Everywhere All at Once"] },
  {
    name: "three",
    likes: ["Parasite", "Everything Everywhere All at Once", "Mad Max: Fury Road"],
  },
  {
    name: "eight",
    likes: [
      "Parasite",
      "Everything Everywhere All at Once",
      "Mad Max: Fury Road",
      "Arrival",
      "The Grand Budapest Hotel",
      "Dune: Part Two",
      "Knives Out",
      "Oppenheimer",
    ],
  },
  {
    name: "blockbuster",
    likes: ["The Avengers", "F1", "Dune: Part Two", "Mad Max: Fury Road"],
  },
  {
    name: "arthouse",
    likes: ["Perfect Days", "Anatomy of a Fall", "Godzilla Minus One"],
  },
  {
    name: "pass",
    likes: ["Parasite"],
    passes: ["Memories of Murder"],
  },
  {
    name: "watchlist",
    likes: ["Parasite"],
    watchlist: ["Memories of Murder", "Snowpiercer"],
  },
];

const isEditorial = (row) => row.picks.every((pick) => pick.match === 0);
const hasPeopleReason = (reason) => / again,|Another .+ film, after/.test(reason);
const hasThemeReason = (reason) => / like |thread|lane/.test(reason);

for (const scenario of scenarios) {
  test(`recommendation invariants: ${scenario.name}`, () => {
    const likes = scenario.likes.map(film);
    const passes = (scenario.passes ?? []).map(film);
    const watchlist = (scenario.watchlist ?? []).map((title) => film(title).id);
    const excluded = new Set(
      [...likes, ...passes].map((entry) => entry.id).concat(watchlist),
    );

    const out = recommender.recommend(likes, passes, watchlist, "US");
    const editorialRows = out.rows.filter(isEditorial);
    const personalRows = out.rows.filter((row) => row.picks.some((pick) => pick.match > 0));

    assert.ok(out.rows.length > 0, `${scenario.name}: a taste profile produces rows`);
    assert.ok(editorialRows.length <= 2, `${scenario.name}: editorial fallback is capped at 2 rows`);
    assert.equal(
      editorialRows.length + personalRows.length,
      out.rows.length,
      `${scenario.name}: every row is either personalized or editorial`,
    );

    if (out.hero) {
      assert.ok(out.hero.match > 0, `${scenario.name}: hero has positive match`);
      assert.ok(!excluded.has(out.hero.id), `${scenario.name}: hero is not an excluded film`);
    }

    const rowIds = out.rows.flatMap((row) => row.picks.map((pick) => pick.id));
    assert.equal(new Set(rowIds).size, rowIds.length, `${scenario.name}: picks are unique across rows`);
    if (out.hero) {
      assert.ok(!rowIds.includes(out.hero.id), `${scenario.name}: hero is not repeated in a row`);
    }
    assert.ok(!out.starters.some((id) => excluded.has(id)), `${scenario.name}: starters exclude rated and saved films`);

    for (const row of out.rows) {
      assert.ok(row.picks.length >= 2, `${scenario.name}: ${row.key} has at least 2 picks`);
      for (const pick of row.picks) {
        assert.ok(!excluded.has(pick.id), `${scenario.name}: ${pick.id} is excluded from ${row.key}`);
        if (pick.match > 0) {
          assert.ok(pick.because, `${scenario.name}: personal pick ${pick.id} has an evidence anchor`);
          assert.ok(pick.signals.length > 0, `${scenario.name}: personal pick ${pick.id} names its signals`);
          assert.ok(pick.because.reason.length > 0, `${scenario.name}: personal pick ${pick.id} has a reason`);
          assert.doesNotMatch(
            pick.because.reason,
            /close neighbour/i,
            `${scenario.name}: personal pick ${pick.id} is not a generic match`,
          );
        } else {
          assert.equal(pick.because, null, `${scenario.name}: editorial pick ${pick.id} has no fabricated reason`);
          assert.deepEqual(pick.signals, [], `${scenario.name}: editorial pick ${pick.id} claims no signals`);
        }
      }

      if (!isEditorial(row)) {
        if (row.key.startsWith("because-")) {
          if (likes.length > 2) {
            assert.ok(
              row.picks.length >= 3,
              `${scenario.name}: ${row.key} needs 3 picks when several seeds are available`,
            );
          }
          if (row.picks.length === 2) {
            const reasons = row.picks.map((pick) => pick.because?.reason ?? "");
            assert.ok(
              reasons.some(hasPeopleReason) && reasons.some(hasThemeReason),
              `${scenario.name}: ${row.key} uses mixed people and theme evidence for 2 picks`,
            );
          }
        } else {
          assert.ok(
            row.picks.length >= 3,
            `${scenario.name}: ${row.key} needs at least 3 picks`,
          );
        }
      }
    }

    // Supporting-cast-only and genre-only matching never survives the anchor gate.
    for (const row of personalRows) {
      for (const pick of row.picks) {
        const target = catalogue.films.find((entry) => entry.id === pick.id);
        const seed = catalogue.films.find((entry) => entry.id === pick.because?.id);
        assert.ok(target && seed, `${scenario.name}: pick ${pick.id} resolves to catalogue films`);
        assert.ok(
          pick.signals.some(
            (signal) =>
              signal === seed.director ||
              seed.cast.slice(0, 2).includes(signal) ||
              seed.keywords.some((keyword) => keyword.toLowerCase() === signal.toLowerCase()) ||
              pick.because?.reason.startsWith(`Another ${signal} `),
          ),
          `${scenario.name}: pick ${pick.id} names a director, lead actor, language, or keyword shared with ${seed.title}`,
        );
      }
    }

    // Editorial shelves must not lean on a single director or lead actor.
    const directors = new Map();
    const leads = new Map();
    for (const row of editorialRows) {
      const rowDirectors = new Set();
      const rowLeads = new Set();
      for (const pick of row.picks) {
        const entry = catalogue.films.find((item) => item.id === pick.id);
        const director = entry?.director;
        const lead = entry?.cast?.[0];
        if (director) {
          assert.ok(!rowDirectors.has(director), `${scenario.name}: ${row.key} repeats director ${director}`);
          rowDirectors.add(director);
          directors.set(director, (directors.get(director) ?? 0) + 1);
        }
        if (lead) {
          assert.ok(!rowLeads.has(lead), `${scenario.name}: ${row.key} repeats lead ${lead}`);
          rowLeads.add(lead);
          leads.set(lead, (leads.get(lead) ?? 0) + 1);
        }
      }
    }
    for (const [director, count] of directors) {
      assert.equal(count, 1, `${scenario.name}: editorial rows repeat director ${director}`);
    }
    for (const [lead, count] of leads) {
      assert.equal(count, 1, `${scenario.name}: editorial rows repeat lead ${lead}`);
    }
  });
}

test("cast reasons name the actor who actually anchors the match", () => {
  for (const title of ["Avengers: Age of Ultron", "The Godfather Part II"]) {
    const seed = film(title);
    const out = recommender.recommend([seed], [], [], "US");
    let checked = 0;

    for (const row of out.rows) {
      for (const pick of row.picks) {
        if (pick.match <= 0 || !pick.because) continue;
        const credited = /^(.+) again,/.exec(pick.because.reason);
        if (!credited) continue;

        const target = catalogue.films.find((entry) => entry.id === pick.id);
        assert.ok(target, `${title}: pick ${pick.id} resolves to a catalogue film`);
        const names = credited[1].split(" and ");
        for (const name of names) {
          assert.ok(
            seed.cast.slice(0, 3).includes(name),
            `${title}: ${target.title} credits ${name}, who is outside the seed's top billing`,
          );
          assert.ok(
            target.cast.slice(0, 3).includes(name),
            `${title}: ${target.title} credits ${name}, who is outside its own top billing`,
          );
        }
        assert.ok(
          pick.signals.some((signal) => names.includes(signal)),
          `${title}: ${target.title} names one of its credited actors in signals`,
        );
        checked += 1;
      }
    }

    assert.ok(checked > 0, `${title}: at least one cast-anchored pick was checked`);
  }
});

test("similar picks are anchored and never generic", () => {
  const seed = film("Parasite");
  const out = recommender.similar(seed, 12);
  assert.ok(out.picks.length >= 2, "similar returns a shelf");
  for (const pick of out.picks) {
    assert.notEqual(pick.id, seed.id, "similar never returns the seed film");
    assert.ok(pick.match > 0, `similar pick ${pick.id} has evidence`);
    assert.ok(pick.because, `similar pick ${pick.id} has a reason anchor`);
    assert.ok(pick.signals.length > 0, `similar pick ${pick.id} names its signals`);
    assert.doesNotMatch(pick.because.reason, /close neighbour/i);
  }
});

test("explain is anchored or honest about having no match", () => {
  const target = film("Parasite");
  const empty = recommender.explain(target, [], []);
  assert.deepEqual(empty, { match: 0, reasons: [], because: null });

  const explained = recommender.explain(target, [film("Memories of Murder")], []);
  assert.ok(explained.match > 0, "a shared director produces a real match");
  assert.ok(explained.reasons.length > 0, "a real match explains itself");
  assert.match(explained.reasons.join(" "), /Bong Joon[- ]Ho/i);
  assert.ok(explained.because, "the explanation names the seed film");
});
