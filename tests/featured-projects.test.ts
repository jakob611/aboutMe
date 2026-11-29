import assert from "node:assert/strict";
import { test } from "node:test";
import { neonConfig } from "@neondatabase/serverless";
import { loadFeaturedProjects } from "../src/lib/featured-projects";
import { redirectToProjects } from "../src/lib/retired-project-routes";

test("homepage displays published project records with localized copy and existing artwork", async t => {
  const oldUrl = process.env.DATABASE_URL;
  const oldFetch = neonConfig.fetchFunction;
  t.after(() => {
    if (oldUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = oldUrl;
    neonConfig.fetchFunction = oldFetch;
  });
  process.env.DATABASE_URL = "postgresql://fixture:fixture@example.neon.tech/neondb?sslmode=require";
  let query = "";
  neonConfig.fetchFunction = async (_url: string, options: RequestInit) => {
    query = JSON.parse(String(options.body)).query;
    const names = ["id", "slug", "category", "title_en", "title_sl", "summary_en", "summary_sl", "cover_image", "gallery"];
    return Response.json({
      fields: names.map(name => ({ name, dataTypeID: name === "id" ? 23 : name === "gallery" ? 3802 : 25 })),
      rows: [
        [3, "test-project", "other", "Title", "Naslov", "Summary", "Opis", "", JSON.stringify(["/sample.webp"])],
        [2, "second", "android", "Second", "Drugi", "Summary", "Opis", "/cover.webp", JSON.stringify(["/other.webp"])],
      ],
      rowCount: 2,
    });
  };
  const projects = await loadFeaturedProjects("sl");
  assert.match(query, /coalesce\("projects"\."featured", false\) desc/);
  assert.match(query, /"projects"\."created_at" desc/);
  assert.equal(projects[0].href, "/projects/test-project");
  assert.equal(projects[0].title, "Naslov");
  assert.equal(projects[0].summary, "Opis");
  assert.equal(projects[0].image, "/sample.webp");
  assert.equal(projects[1].image, "/cover.webp");
});

test("legacy simulation links point to Projects with only a supported language parameter", () => {
  const oldPlay = redirectToProjects(new Request("https://jakobtominc.com/play?scene=paper&lang=sl"));
  assert.equal(oldPlay.status, 307);
  assert.equal(oldPlay.headers.get("location"), "/projects?lang=sl");
  const oldStudio = redirectToProjects(new Request("https://jakobtominc.com/workbench?lang=unknown"));
  assert.equal(oldStudio.headers.get("location"), "/projects");
});
