// Deletes database rows left behind by an interrupted test run (or a manual check) and nothing else.
//   pnpm test:clean                  rows tagged by the tests (names containing "ztest" plus 8 hex digits)
//   pnpm test:clean --dry-run        only count
//   pnpm test:clean T17                 also rows of a manual check: names starting with T17, emails t17-...
import "dotenv/config";
import { prisma } from "@/lib/db";
import { cleanupTestRows, matchAnyTestTag, matchScratchPrefix } from "@/lib/test-helpers";

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const prefixes = args.filter((a) => !a.startsWith("--"));
  for (const prefix of prefixes) {
    if (!/^[A-Za-z][A-Za-z0-9]{2,}$/.test(prefix)) throw new Error(`Refusing the prefix "${prefix}": use letters and digits, at least 3.`);
  }
  const matches = [["test tags", matchAnyTestTag] as const, ...prefixes.map((p) => [`prefix ${p}`, matchScratchPrefix(p)] as const)];
  for (const [label, match] of matches) {
    const c = await cleanupTestRows(match, { dryRun });
    console.log(`${dryRun ? "would delete" : "deleted"} (${label}):`, JSON.stringify(c));
  }
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
