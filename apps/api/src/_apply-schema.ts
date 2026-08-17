/**
 * Apply schema + seed to the remote Supabase database.
 * 
 * Uses the `postgres` driver to connect directly and run DDL.
 * The connection URL uses the Supabase pooler endpoint with the service role.
 *
 * Run: npx tsx src/_apply-schema.ts
 */
import 'dotenv/config';
import postgres from 'postgres';
import { readFileSync } from 'fs';
import { resolve } from 'path';

// Build the connection URL from SUPABASE_URL
// Supabase exposes the DB at: postgresql://postgres.[ref]:[password]@db.[ref].supabase.co:5432/postgres
// But we need the DB password, which is NOT the service role key.
// 
// Alternative: Supabase also allows connecting via the pooler with the service role key
// as the password: postgresql://postgres.[ref]:[service_role_key]@[pooler-host]:6543/postgres

const SUPABASE_URL = process.env.SUPABASE_URL!.trim();
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!.trim();

// Extract project ref from URL  
const projectRef = new URL(SUPABASE_URL).hostname.split('.')[0];

// Try different connection approaches
const connectionStrings = [
  // Supavisor transaction mode (port 6543)
  `postgresql://postgres.${projectRef}:${SERVICE_ROLE_KEY}@aws-0-ap-south-1.pooler.supabase.com:6543/postgres`,
  // Direct connection (port 5432)  
  `postgresql://postgres:${SERVICE_ROLE_KEY}@db.${projectRef}.supabase.co:5432/postgres`,
  // Session mode (port 5432 via pooler)
  `postgresql://postgres.${projectRef}:${SERVICE_ROLE_KEY}@aws-0-ap-south-1.pooler.supabase.com:5432/postgres`,
];

async function tryConnect(connStr: string, label: string): Promise<ReturnType<typeof postgres> | null> {
  console.log(`Trying ${label}...`);
  try {
    const sql = postgres(connStr, { 
      connect_timeout: 10,
      idle_timeout: 5,
      max: 1,
    });
    // Test the connection
    const result = await sql`SELECT 1 as test`;
    if (result[0]?.test === 1) {
      console.log(`  ✅ Connected via ${label}`);
      return sql;
    }
    await sql.end();
    return null;
  } catch (err) {
    console.log(`  ❌ ${label}: ${err instanceof Error ? err.message.slice(0, 100) : String(err)}`);
    return null;
  }
}

async function main() {
  console.log('═══════════════════════════════════════════════════');
  console.log('  Applying Schema to Supabase');
  console.log(`  Project: ${projectRef}`);
  console.log('═══════════════════════════════════════════════════\n');

  // Try each connection string
  let sql: ReturnType<typeof postgres> | null = null;
  const labels = ['Supavisor pooler (6543)', 'Direct connection (5432)', 'Session pooler (5432)'];
  
  for (let i = 0; i < connectionStrings.length; i++) {
    sql = await tryConnect(connectionStrings[i], labels[i]);
    if (sql) break;
  }

  if (!sql) {
    console.log('\n❌ Could not connect to the database with any method.');
    console.log('The service role key may not work as a DB password.');
    console.log('');
    console.log('Please apply the schema manually:');
    console.log(`  1. Go to: https://supabase.com/dashboard/project/${projectRef}/sql/new`);
    console.log('  2. Paste contents of: supabase/migrations/0001_init_schema.sql');
    console.log('  3. Click "Run"');
    console.log('  4. Paste contents of: supabase/seed/0001_seed.sql');  
    console.log('  5. Click "Run"');
    console.log('  6. Then run: cmd /c "npx tsx src/test-db.ts"');
    return;
  }

  // Check if schema already applied
  try {
    const tables = await sql`
      SELECT table_name FROM information_schema.tables 
      WHERE table_schema = 'public' AND table_name = 'roles'
    `;
    if (tables.length > 0) {
      console.log('\n⚠️  "roles" table already exists. Checking for seed data...');
      const roles = await sql`SELECT role_name FROM roles`;
      if (roles.length > 0) {
        console.log(`  Seed data present: ${roles.map(r => r.role_name).join(', ')}`);
        console.log('  Schema + seed already applied. Run the tests directly.');
        await sql.end();
        return;
      }
      console.log('  Table exists but no seed data. Applying seed...');
      const seedPath = resolve(__dirname, '../../supabase/seed/0001_seed.sql');
      const seedSQL = readFileSync(seedPath, 'utf-8');
      await sql.unsafe(seedSQL);
      console.log('  ✅ Seed applied');
      await sql.end();
      return;
    }
  } catch {
    // Table doesn't exist, proceed with full migration
  }

  console.log('\nApplying migration...');
  const migrationPath = resolve(__dirname, '../../supabase/migrations/0001_init_schema.sql');
  const migrationSQL = readFileSync(migrationPath, 'utf-8');
  
  try {
    await sql.unsafe(migrationSQL);
    console.log('✅ Migration applied successfully');
  } catch (err) {
    console.error('❌ Migration failed:', err instanceof Error ? err.message : String(err));
    await sql.end();
    return;
  }

  console.log('\nApplying seed...');
  const seedPath = resolve(__dirname, '../../supabase/seed/0001_seed.sql');
  const seedSQL = readFileSync(seedPath, 'utf-8');
  
  try {
    await sql.unsafe(seedSQL);
    console.log('✅ Seed applied successfully');
  } catch (err) {
    console.error('❌ Seed failed:', err instanceof Error ? err.message : String(err));
  }

  // Verify
  const roles = await sql`SELECT role_name FROM roles`;
  console.log(`\nVerification — roles: ${roles.map(r => r.role_name).join(', ')}`);
  
  const branches = await sql`SELECT branch_name FROM branches`;
  console.log(`Verification — branches: ${branches.map(b => b.branch_name).join(', ')}`);

  await sql.end();
  console.log('\n✅ Done. Now run: cmd /c "npx tsx src/test-db.ts"');
}

main().catch(err => {
  console.error('Fatal:', err);
  process.exit(1);
});
