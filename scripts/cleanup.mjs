#!/usr/bin/env node
/** Καθαρίζει ΜΟΝΟ αποδεδειγμένα άχρηστα αρχεία. Δεν αγγίζει τίποτα σημαντικό.
 *
 *   node scripts/cleanup.mjs           → δείχνει τι θα σβήσει (δεν σβήνει)
 *   node scripts/cleanup.mjs --delete  → σβήνει
 *
 * Ασφάλεια:
 *   - Σβήνει ΜΟΝΟ όσα ΔΕΝ είναι tracked στο git (άρα ό,τι ανήκει στο project μένει).
 *   - Δεν αγγίζει το .git, το releases/, τα keys, ή οτιδήποτε εκτός του repo.
 *   - Δεν σβήνει ποτέ .p12/.b64/keystore — αυτά ανήκουν στο ~/orbit-keys.
 */
import { readdir, rm, stat } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const doDelete = process.argv.includes('--delete');
const tracked = new Set(execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n').filter(Boolean));

// Ποτέ μη σβήσεις αυτά, ακόμα κι αν είναι untracked.
const PROTECTED = /\.(p12|pfx|jks|keystore|pem|key|b64)$/i;
const PROTECTED_DIRS = new Set(['.git', 'releases', 'signing', 'icons', 'native', 'scripts', 'tests', '.github']);

// Τι θεωρείται σκουπίδι: παλιά zip/patches και κατεβασμένα installers.
const JUNK = /(\.zip|\.patch|\.deb|\.AppImage|\.apk|\.exe|\.part|\.tar\.xz)$/i;

const candidates = [];
for (const e of await readdir('.', { withFileTypes: true })) {
  if (e.isDirectory()) {
    if (PROTECTED_DIRS.has(e.name)) continue;
    continue; // δεν μπαίνουμε σε φακέλους — μόνο αρχεία στο root
  }
  if (tracked.has(e.name)) continue;      // ανήκει στο project → μένει
  if (PROTECTED.test(e.name)) continue;   // κλειδί → μένει
  if (!JUNK.test(e.name)) continue;       // άγνωστο → μένει, δεν το ρισκάρουμε
  candidates.push(e.name);
}

// Δείξε και τυχόν άγνωστα untracked, ώστε να αποφασίσεις μόνος σου.
const unknown = [];
for (const e of await readdir('.', { withFileTypes: true })) {
  if (e.isDirectory() || tracked.has(e.name) || candidates.includes(e.name)) continue;
  if (/^(node_modules|\.git)$/.test(e.name)) continue;
  unknown.push(e.name);
}

if (!candidates.length) console.log('✔ Δεν βρέθηκαν σκουπίδια στο root του repo.');
else {
  let total = 0;
  for (const n of candidates) { const s = await stat(n); total += s.size; console.log(`${doDelete ? '🗑  Σβήνεται' : '• Θα σβηστεί'}: ${n} (${(s.size / 1048576).toFixed(1)} MB)`); }
  console.log(`\nΣύνολο: ${candidates.length} αρχεία, ${(total / 1048576).toFixed(1)} MB`);
  if (doDelete) { for (const n of candidates) await rm(n, { force: true }); console.log('✔ Σβήστηκαν.'); }
  else console.log('\nΔεν έσβησα τίποτα. Τρέξε με --delete για να σβηστούν.');
}

if (unknown.length) {
  console.log('\n⚠️  Untracked αρχεία που ΔΕΝ άγγιξα (δεν ξέρω αν τα θέλεις):');
  unknown.forEach(n => console.log('   ' + n));
}

console.log('\nΘυμήσου: τα κλειδιά μένουν στο ~/orbit-keys, ΕΚΤΟΣ του repo.');
console.log('Το git history κρατά τα πάντα — τίποτα σημαντικό δεν χάνεται από αυτό το script.');
