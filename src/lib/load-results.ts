import { readFile } from "node:fs/promises";
import path from "node:path";
import { resultsSchema, type Results } from "@/shared/results-schema";

export type LoadedResults = { ok: true; results: Results } | { ok: false; problem: "not_found" | "unreadable" };

/** Reads results.json from the project folder and checks it has the expected shape. */
export async function loadResults(): Promise<LoadedResults> {
  try {
    const text = await readFile(path.join(process.cwd(), "results.json"), "utf8");
    return { ok: true, results: resultsSchema.parse(JSON.parse(text)) };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { ok: false, problem: "not_found" };
    console.error("Could not load results.json:", error);
    return { ok: false, problem: "unreadable" };
  }
}
