#!/usr/bin/env node
/** Φτιάχνει το δικό σου Android signing key ΧΩΡΙΣ να χρειάζεται Java/keytool.
 *
 * Το `keytool` έρχεται με την Java και συχνά δεν είναι εγκατεστημένο. Το openssl
 * however υπάρχει σχεδόν παντού και παράγει έγκυρο PKCS12 που το Gradle διαβάζει
 * κανονικά (επαληθεύτηκε: alias, 4096-bit RSA, sha256).
 *
 *   node scripts/make-signing-key.mjs
 *
 * Διαβάζει τον κωδικό από το ORBIT_NEW_KEY_PASSWORD, ή φτιάχνει έναν δυνατό
 * τυχαίο και στον τυπώνει για να τον κρατήσεις. Παράγει:
 *   ~/orbit-keys/orbit-release.p12   (το κλειδί — κράτα το OFFLINE)
 *   ~/orbit-keys/orbit-release.b64   (για το GitHub Secret)
 *
 * Δεν γράφει τίποτα μέσα στο repo.
 */
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile, chmod, access } from 'node:fs/promises';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { randomBytes } from 'node:crypto';

const outDir = process.env.ORBIT_KEYS_DIR || join(homedir(), 'orbit-keys');
const p12 = join(outDir, 'orbit-release.p12');
const b64 = join(outDir, 'orbit-release.b64');

try { await access(p12); console.error(`✖ Υπάρχει ήδη κλειδί: ${p12}\n  Δεν το αντικαθιστώ — θα χάσεις τη δυνατότητα ενημέρωσης των εγκατεστημένων app.`); process.exit(1); } catch { /* good */ }

try { execFileSync('openssl', ['version'], { stdio: 'ignore' }); }
catch { console.error('✖ Δεν βρέθηκε openssl. Εγκατάστησέ το ή χρησιμοποίησε το keytool (NATIVE.md).'); process.exit(1); }

const password = process.env.ORBIT_NEW_KEY_PASSWORD || randomBytes(18).toString('base64url');
const generated = !process.env.ORBIT_NEW_KEY_PASSWORD;

await mkdir(outDir, { recursive: true });
const keyPem = join(outDir, '.tmp-key.pem');
const certPem = join(outDir, '.tmp-cert.pem');

try {
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:4096', '-sha256', '-days', '10000',
    '-nodes', '-keyout', keyPem, '-out', certPem,
    '-subj', '/CN=Orbit Calendar/O=Orbit/C=GR'], { stdio: 'ignore' });
  execFileSync('openssl', ['pkcs12', '-export', '-inkey', keyPem, '-in', certPem,
    '-name', 'orbit', '-out', p12, '-passout', 'stdin'], { input: password, stdio: ['pipe', 'ignore', 'inherit'] });

  // Επιβεβαίωσε ότι το αρχείο είναι πραγματικό PKCS12 πριν πεις «έτοιμο».
  execFileSync('openssl', ['pkcs12', '-info', '-in', p12, '-noout', '-passin', 'stdin'],
    { input: password, stdio: ['pipe', 'ignore', 'ignore'] });

  const { readFile } = await import('node:fs/promises');
  await writeFile(b64, (await readFile(p12)).toString('base64'));
  await chmod(p12, 0o600);
  await chmod(b64, 0o600);
} finally {
  const { rm } = await import('node:fs/promises');
  await rm(keyPem, { force: true });
  await rm(certPem, { force: true });
}

console.log('\n✔ Έτοιμο. Τα αρχεία είναι ΕΚΤΟΣ του repo:\n');
console.log('  ' + p12);
console.log('  ' + b64);
console.log('\n── Βάλε αυτά τα 4 Secrets στο GitHub ──');
console.log('Repo → Settings → Secrets and variables → Actions → tab *Secrets*\n');
console.log('  ORBIT_KEYSTORE_BASE64     = όλο το περιεχόμενο του orbit-release.b64');
console.log('  ORBIT_KEYSTORE_PASSWORD   = ' + (generated ? password : '(ο κωδικός που έβαλες)'));
console.log('  ORBIT_KEY_ALIAS           = orbit');
console.log('  ORBIT_KEY_PASSWORD        = ίδιος με το ORBIT_KEYSTORE_PASSWORD');
if (generated) console.log('\n⚠️  Ο κωδικός δημιουργήθηκε αυτόματα. Αποθήκευσέ τον ΤΩΡΑ σε password manager.');
console.log('\n⚠️  Κράτα το .p12 και τον κωδικό OFFLINE. Χωρίς αυτά δεν μπορείς να');
console.log('    ξαναβγάλεις ενημέρωση για την εγκατεστημένη εφαρμογή.');
console.log('\nΣημείωση: η πρώτη εγκατάσταση με νέο κλειδί θέλει στο Android');
console.log('Backup → απεγκατάσταση → εγκατάσταση → εισαγωγή backup (μία φορά).');
