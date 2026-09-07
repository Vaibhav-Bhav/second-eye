import 'dotenv/config';
import postgres from 'postgres';

const SUPABASE_URL = process.env.SUPABASE_URL!.trim();
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!.trim();
const projectRef = new URL(SUPABASE_URL).hostname.split('.')[0];

const connectionStrings = [
  `postgresql://postgres.${projectRef}:${SERVICE_ROLE_KEY}@aws-0-ap-south-1.pooler.supabase.com:6543/postgres`,
  `postgresql://postgres:${SERVICE_ROLE_KEY}@db.${projectRef}.supabase.co:5432/postgres`,
  `postgresql://postgres.${projectRef}:${SERVICE_ROLE_KEY}@aws-0-ap-south-1.pooler.supabase.com:5432/postgres`,
];

async function tryConnect(connStr: string, label: string): Promise<ReturnType<typeof postgres> | null> {
  console.log(`Trying ${label}...`);
  try {
    const sql = postgres(connStr, { connect_timeout: 10, idle_timeout: 5, max: 1 });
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
  let sql: ReturnType<typeof postgres> | null = null;
  const labels = ['Supavisor pooler (6543)', 'Direct connection (5432)', 'Session pooler (5432)'];
  
  for (let i = 0; i < connectionStrings.length; i++) {
    sql = await tryConnect(connectionStrings[i], labels[i]);
    if (sql) break;
  }

  if (!sql) {
    console.log('❌ Could not connect');
    return;
  }

  console.log('Adding fit_size column...');
  try {
    await sql.unsafe('ALTER TABLE product_variants ADD COLUMN IF NOT EXISTS fit_size varchar(50);');
    console.log('✅ Column added successfully');
  } catch (err) {
    console.error('❌ Failed:', err);
  } finally {
    await sql.end();
  }
}

main().catch(console.error);
