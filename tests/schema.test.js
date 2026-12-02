// Guards the upgrade path in supabase/schema.sql: every column that has a default in a "create table"
// must also get "alter column ... set default" in the upgrade block, so a v2 database ends up identical to a fresh one.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const sql = readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8')

function columnsWithDefaults() {
  const found = []
  for (const m of sql.matchAll(/create table if not exists (\w+) \(([\s\S]*?)\n\);/g)) {
    for (const raw of m[2].split('\n')) {
      const line = raw.trim().replace(/,$/, '')
      if (/^(primary|unique|check|constraint)/i.test(line)) continue
      const col = line.match(/^(\w+)\s+\w+/)
      if (col && /\bdefault\b/i.test(line)) found.push([m[1], col[1]])
    }
  }
  return found
}

test('every column default is re-applied by an idempotent alter for upgrades', () => {
  const cols = columnsWithDefaults()
  assert.ok(cols.length >= 25, `expected many defaults, found ${cols.length}`)
  for (const [table, col] of cols) {
    assert.match(sql, new RegExp(`alter table ${table} alter column ${col} set default`), `${table}.${col} has no upgrade default`)
  }
})

test('the old pool column can no longer block an insert', () => {
  assert.match(sql, /alter table shopping_items alter column paid_from_pool drop not null/)
  assert.match(sql, /alter table shopping_items add column if not exists expense_id/)
  assert.match(sql, /alter table households add column if not exists unit/)
})
