#!/usr/bin/env node
/** Βρες (και προαιρετικά αφαίρεσε) κλειδιά υπογραφής που είναι μέσα στο git repo.
 *
 * Το unzip/cp μόνο προσθέτει αρχεία — δεν σβήνει. Έτσι ένα παλιό keystore μπορεί
 * να μείνει στο repo και να αποτυγχάνει το test/audit, χωρίς να είναι σαφές ποιο
 * αρχείο φταίει. Αυτό το script το δείχνει και το καθαρίζει.
 *
 *   node scripts/find-keystores.mjs          → δείχνει τι υπάρχει
 *   node scripts/find-keystores.mjs --fix    → τα αφαιρεί από git ΚΑΙ από τον δίσκο
 *
 * Δεν αγγίζει το git history: το παλιό κλειδί ούτως ή άλλως αντικαθίσταται.
 */
import { execFileSync } from 'node:child_process';
import { unlink } from 'node:fs/promises';

const fix = process.argv.includes('--fix');
const isKey = f => /\.(p12|pfx|jks|keystore)$/i.test(f) || /\.b64$/i.test(f);

const tracked = execFileSync('git', ['ls-files'], { encoding: 'utf8' })
  .split('\n').filter(Boolean).filter(isKey);

if (!tracked.length) {
  console.log('✔ Κανένα κλειδί υπογραφής δεν είναι στο git repo.');
  process.exit(0);
}

console.log(`Βρέθηκαν ${tracked.length} κλειδί/ά στο git repo:\n`);
for (const f of tracked) console.log('  ⚠️  ' + f);

if (!fix) {
  console.log('\nΓια να τα αφαιρέσεις (git + δίσκος):\n  node scripts/find-keystores.mjs --fix\n');
  console.log('Ή χειροκίνητα, για κάθε ένα:\n  git rm --cached <αρχείο>\n  rm -f <αρχείο>\n');
  process.exit(1);
}

console.log('\nΑφαίρεση…');
for (const f of tracked) {
  // --cached: βγαίνει από το index. Τοπικές αλλαγές σε άλλα αρχεία δεν πειράζονται.
  execFileSync('git', ['rm', '--cached', '-q', '--', f], { stdio: 'inherit' });
  try { await unlink(f); } catch { /* μπορεί να έχει ήδη σβηστεί */ }
  console.log('  ✔ αφαιρέθηκε: ' + f);
}
console.log('\nΈτοιμο. Τρέξε ξανά: npm test && npm run audit');
console.log('Μετά: git add -A && git commit -m "remove committed signing keys"');
console.log('\nΣημείωση: το .gitignore μπλοκάρει πλέον *.p12/*.jks/*.keystore παντού,');
console.log('οπότε δεν μπορούν να ξαναμπούν κατά λάθος.');
