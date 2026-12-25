/**
 * Create a new Admin account or promote an existing user (e.g. signed in via Google)
 * to `app_metadata.role = 'admin'` securely without storing credentials in source code.
 *
 * Usage:
 *   Interactive:
 *     node scripts/create-admin.mjs
 *
 *   Promote an existing Google/Email user by email:
 *     node scripts/create-admin.mjs --promote you@gmail.com
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function loadEnvLocal() {
  const envPath = path.join(rootDir, '.env.local');
  if (!fs.existsSync(envPath)) return;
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
    if (!process.env[key]) process.env[key] = val;
  }
}

async function main() {
  loadEnvLocal();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local');
  }

  const admin = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const promoteIdx = process.argv.indexOf('--promote');
  if (promoteIdx !== -1 && process.argv[promoteIdx + 1]) {
    const targetEmail = process.argv[promoteIdx + 1].trim().toLowerCase();
    const { data, error } = await admin.auth.admin.listUsers({ perPage: 200 });
    if (error) throw error;
    const found = (data?.users ?? []).find(
      (u) => u.email?.toLowerCase() === targetEmail
    );
    if (!found) {
      throw new Error(`User dengan email ${targetEmail} belum terdaftar. Login dulu (mis. via Google) lalu jalankan ulang perintah ini.`);
    }
    const { error: updErr } = await admin.auth.admin.updateUserById(found.id, {
      app_metadata: { ...(found.app_metadata ?? {}), role: 'admin' },
    });
    if (updErr) throw updErr;
    console.log(`OK: Akun ${targetEmail} sekarang memiliki role Admin Sultan Store.`);
    return;
  }

  const rl = readline.createInterface({ input, output });
  try {
    const email = (await rl.question('Email Admin baru: ')).trim().toLowerCase();
    const displayName = (await rl.question('Nama Tampilan Admin: ')).trim() || 'Admin Sultan';
    const password = (await rl.question('Password kuat (min. 10 karakter): ')).trim();

    if (!email || !email.includes('@')) {
      throw new Error('Email tidak valid.');
    }
    if (password.length < 10) {
      throw new Error('Gunakan password minimal 10 karakter demi keamanan production.');
    }

    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: displayName },
      app_metadata: { role: 'admin' },
    });
    if (error) throw error;
    console.log(`OK: Akun Admin ${data.user.email} berhasil dibuat (role=admin).`);
  } finally {
    rl.close();
  }
}

main().catch((err) => {
  console.error('ERROR:', err?.message || err);
  process.exit(1);
});
