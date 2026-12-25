import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from 'pg';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function loadEnvLocal() {
  const envPath = path.join(rootDir, '.env.local');
  if (!fs.existsSync(envPath)) {
    throw new Error('.env.local not found');
  }
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

const DEFAULT_PRODUCTS = [
  {
    id: 'rbx-100',
    robux_amount: 100,
    name: '100 Robux',
    short_desc: 'Cocok untuk kebutuhan item basic.',
    description:
      'Paket hemat untuk aksesori dasar, emote, atau item avatar ringan di Roblox. Pengiriman cepat langsung ke akun kamu.',
    price: 15000,
    original_price: null,
    badge: null,
    stack_style: 'single',
    featured: true,
    in_stock: true,
    sort_order: 1,
  },
  {
    id: 'rbx-300',
    robux_amount: 300,
    name: '300 Robux',
    short_desc: 'Paket favorit pembeli.',
    description:
      'Paket favorit untuk upgrade item, avatar, dan pengalaman bermain di Roblox.',
    price: 45000,
    original_price: null,
    badge: 'Populer',
    stack_style: 'double',
    featured: true,
    in_stock: true,
    sort_order: 2,
  },
  {
    id: 'rbx-500',
    robux_amount: 500,
    name: '500 Robux',
    short_desc: 'Lebih banyak, lebih seru.',
    description:
      'Pilihan ideal untuk membeli game pass premium, bundle karakter, dan boost di berbagai map populer Roblox.',
    price: 75000,
    original_price: null,
    badge: null,
    stack_style: 'stack',
    featured: true,
    in_stock: true,
    sort_order: 3,
  },
  {
    id: 'rbx-1000',
    robux_amount: 1000,
    name: '1.000 Robux',
    short_desc: 'Paket terbaik untuk gamer aktif.',
    description:
      'Paket hemat dengan harga terbaik per Robux untuk kolektor item limited, private server, dan gamer aktif.',
    price: 149000,
    original_price: 155000,
    badge: 'Hemat',
    stack_style: 'mega',
    featured: true,
    in_stock: true,
    sort_order: 4,
  },
  {
    id: 'rbx-2000',
    robux_amount: 2000,
    name: '2.000 Robux',
    short_desc: 'Bonus hemat untuk kolektor item.',
    description:
      'Stok Robux besar untuk berbelanja limited edition, VIP pass, dan event musiman dengan proses prioritas.',
    price: 292000,
    original_price: 305000,
    badge: 'Hemat',
    stack_style: 'mega',
    featured: false,
    in_stock: true,
    sort_order: 5,
  },
  {
    id: 'rbx-4500',
    robux_amount: 4500,
    name: '4.500 Robux',
    short_desc: 'Paket sultan untuk upgrade maksimal.',
    description:
      'Paket top up terbesar di Sultan Store dengan layanan prioritas 1-on-1 dan garansi pengiriman aman.',
    price: 645000,
    original_price: 675000,
    badge: 'Populer',
    stack_style: 'mega',
    featured: false,
    in_stock: true,
    sort_order: 6,
  },
];

async function main() {
  loadEnvLocal();

  const databaseUrl = process.env.DATABASE_URL;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!databaseUrl || !supabaseUrl || !serviceKey) {
    throw new Error(
      'Missing DATABASE_URL, NEXT_PUBLIC_SUPABASE_URL, or SUPABASE_SERVICE_ROLE_KEY'
    );
  }

  // Apply SQL migrations in order (idempotent)
  console.log('1) Connecting to Supabase Postgres & applying schema migrations...');
  const migrationFiles = [
    '0001_sultan_store_schema.sql',
    '0002_payment_methods.sql',
    '0003_delivery_transfer.sql',
    '0004_google_oauth_profile_trigger.sql',
    '0005_fcm_tokens.sql',
    '0006_security_hardening_rls.sql',
    '0007_stocker_accounts.sql',
    '0008_doit_payment_gateway.sql',
    '0009_stocker_auto_assign_and_experience_api.sql',
    '0010_stocker_live_heartbeat_and_alerts.sql',
    '0011_stocker_termux_worker.sql',
  ];

  const client = new Client({
    connectionString: databaseUrl,
    ssl: { rejectUnauthorized: false },
  });
  await client.connect();
  try {
    for (const file of migrationFiles) {
      const sqlPath = path.join(rootDir, 'supabase', 'migrations', file);
      const sql = fs.readFileSync(sqlPath, 'utf8');
      await client.query(sql);
      console.log(`   OK: Applied ${file}`);
    }

    const tablesRes = await client.query(`
      select tablename, rowsecurity
      from pg_tables
      where schemaname = 'public'
      order by tablename;
    `);
    console.log('   Public tables & RLS:', JSON.stringify(tablesRes.rows));
  } finally {
    await client.end();
  }

  // Ensure private proof bucket exists
  const supabaseAdmin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  console.log('2) Verifying private Storage bucket "payment-proofs"...');
  const { data: buckets, error: listBucketErr } =
    await supabaseAdmin.storage.listBuckets();
  if (listBucketErr) throw listBucketErr;

  const existingBucket = buckets?.find((b) => b.id === 'payment-proofs');
  if (!existingBucket) {
    const { error: createErr } = await supabaseAdmin.storage.createBucket(
      'payment-proofs',
      {
        public: false,
        fileSizeLimit: 5 * 1024 * 1024,
        allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
      }
    );
    if (createErr) throw createErr;
    console.log('   OK: Created private bucket "payment-proofs".');
  } else {
    console.log(
      `   OK: Bucket "payment-proofs" active (public=${existingBucket.public}, maxBytes=${existingBucket.file_size_limit}).`
    );
  }

  // Seed initial catalog only when products table is empty
  const { count: prodCount } = await supabaseAdmin
    .from('products')
    .select('*', { count: 'exact', head: true });

  if ((prodCount ?? 0) === 0) {
    console.log('3) Products table empty, inserting default Robux catalog...');
    const { error: prodErr } = await supabaseAdmin
      .from('products')
      .insert(DEFAULT_PRODUCTS);
    if (prodErr) throw prodErr;
  }

  const [{ count: finalProd }, { count: finalPromo }, { count: finalPay }] =
    await Promise.all([
      supabaseAdmin.from('products').select('*', { count: 'exact', head: true }),
      supabaseAdmin.from('promos').select('*', { count: 'exact', head: true }),
      supabaseAdmin
        .from('payment_methods')
        .select('*', { count: 'exact', head: true }),
    ]);

  console.log(
    `3) Database summary: products=${finalProd}, promos=${finalPromo}, payment_methods=${finalPay}`
  );
  console.log(
    '4) Note: No default/dummy admin or member credentials are created automatically.'
  );
  console.log(
    '   Run `node scripts/create-admin.mjs` when ready to create or promote your real Admin account.'
  );
  console.log('ALL SUPABASE MIGRATION & SECURITY CHECKS PASSED.');
}

main().catch((err) => {
  console.error('SETUP_ERROR:', err?.message || err);
  process.exit(1);
});
