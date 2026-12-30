import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const rootDir = path.resolve(__dirname, "../..");
const migrationsDir = path.join(rootDir, "supabase/migrations");

function readMigrations(): string {
  return fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => fs.readFileSync(path.join(migrationsDir, f), "utf8"))
    .join("\n");
}

function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe("static security & RLS verification", () => {
  const sql = readMigrations();

  it("enables and forces Row Level Security on every public table created in migrations", () => {
    const tableMatches = Array.from(sql.matchAll(/CREATE TABLE public\.([a-z_]+)/g)).map(
      (m) => m[1],
    );
    expect(tableMatches.length).toBeGreaterThanOrEqual(10);

    for (const table of tableMatches) {
      expect(sql).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`);
      expect(sql).toContain(`ALTER TABLE public.${table} FORCE ROW LEVEL SECURITY;`);
    }
  });

  it("locks search_path on every SECURITY DEFINER function", () => {
    const blocks = sql.split(/CREATE OR REPLACE FUNCTION /).slice(1);
    const definerBlocks = blocks.filter((b) => b.includes("SECURITY DEFINER"));
    expect(definerBlocks.length).toBeGreaterThanOrEqual(6);
    for (const block of definerBlocks) {
      expect(block).toContain("SET search_path = ''");
    }
  });

  it("has balanced dollar-quoting and no shell # comments across all SQL files", () => {
    for (const file of fs.readdirSync(migrationsDir).filter((f) => f.endsWith(".sql"))) {
      const content = fs.readFileSync(path.join(migrationsDir, file), "utf8");
      const dollarTags = content.match(/\$\$/g) ?? [];
      expect(dollarTags.length % 2, `Unbalanced $$ in ${file}`).toBe(0);
      const hashLines = content
        .split(/\r?\n/)
        .filter((line) => line.trimStart().startsWith("#"));
      expect(hashLines, `Invalid # comment in ${file}`).toEqual([]);
    }
  });

  it("never exposes service role key or admin client inside Client Components", () => {
    const files = collectSourceFiles(path.join(rootDir, "src"));
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      if (content.startsWith('"use client"') || content.startsWith("'use client'")) {
        expect(content, `Client component leaked service role: ${file}`).not.toContain(
          "SUPABASE_SERVICE_ROLE_KEY",
        );
        expect(content, `Client component imported admin client: ${file}`).not.toContain(
          "supabase/admin",
        );
        expect(content, `Client component used NEXT_PUBLIC secret: ${file}`).not.toMatch(
          /NEXT_PUBLIC_[A-Z_]*SECRET/,
        );
      }
      expect(content, `Forbidden raw HTML injection sink in ${file}`).not.toContain(
        "dangerouslySetInnerHTML",
      );
    }
  });

  it("forbids floating-point currency columns and keeps audit_logs immutable", () => {
    expect(sql).not.toMatch(/_price\s+(REAL|DOUBLE|FLOAT)/i);
    expect(sql).toContain("REVOKE UPDATE, DELETE, TRUNCATE ON public.audit_logs");
    expect(sql).toContain("trg_audit_logs_immutable");
  });
});
