#!/usr/bin/env node
/** Αφαιρεί από το artifacts/ οτιδήποτε ΔΕΝ είναι installer ή συνοδευτικό αρχείο.
 *
 * Γιατί: το `download-artifact` χωρίς `pattern` κατεβάζει όλα τα artifacts του run.
 * Έτσι το `gradle.log` (9000 γραμμές build log) ανέβηκε κατά λάθος σε ένα δημόσιο
 * Release. Το `pattern` στο workflow το λύνει, αλλά αυτό εδώ είναι η δεύτερη
 * δικλείδα: ό,τι κι αν κατέβει, μόνο τα σωστά αρχεία δημοσιεύονται.
 *
 * Επιτρεπτά: .apk .deb .exe .AppImage, SHA256SUMS.txt, versions-dev.json
 *
 *   node scripts/prune-artifacts.mjs artifacts
 */
import { readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';

const dir = process.argv[2] || 'artifacts';
const ALLOWED = /(\.(apk|deb|exe|AppImage)|^SHA256SUMS\.txt|^versions-dev\.json)$/i;
// Αρχεία που δεν πρέπει ΠΟΤΕ να δημοσιευτούν, ακόμα κι αν κάποιος τα επιτρέψει.
const NEVER = /\.(p12|pfx|jks|keystore|pem|key|log|b64)$/i;

const removed = [];
const kept = [];

async function* walk(d) {
  for (const e of await readdir(d, { withFileTypes: true })) {
    const p = join(d, e.name);
    if (e.isDirectory()) yield* walk(p); else yield p;
  }
}

let entries;
try { entries = await readdir(dir); }
catch { console.error(`✖ Δεν υπάρχει ο φάκελος ${dir}`); process.exit(1); }

for await (const p of walk(dir)) {
  const name = p.split(/[\\/]/).pop();
  if (NEVER.test(name) || !ALLOWED.test(name)) {
    await rm(p, { force: true });
    removed.push(name);
  } else {
    kept.push(name);
  }
}

if (!kept.some(n => /\.(apk|deb|exe|AppImage)$/i.test(n))) {
  console.error(`✖ Δεν έμεινε κανένα installer στο ${dir}. Κάτι πήγε στραβά στο build.`);
  process.exit(1);
}

console.log(`✔ Δημοσιεύονται ${kept.length} αρχεία: ${kept.sort().join(', ')}`);
if (removed.length) console.log(`🗑  Αφαιρέθηκαν (δεν δημοσιεύονται): ${removed.sort().join(', ')}`);
