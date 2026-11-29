#!/usr/bin/env node
/** Βγάζει ΜΟΝΟ τις γραμμές που μετάνε από ένα τεράστιο Gradle log.
 *
 * Το `./gradlew assembleDebug` μπορεί να τυπώσει 9000+ γραμμές (downloads,
 * tasks, warnings). Το πραγματικό σφάλμα είναι συνήθως 20 γραμμές. Αυτό το
 * script τις ξεχωρίζει ώστε το CI να δείχνει κατευθείαν τη αιτία.
 *
 *   node scripts/gradle-error-summary.mjs <logfile>
 */
import { readFile } from 'node:fs/promises';

const file = process.argv[2];
if (!file) { console.error('Χρήση: node scripts/gradle-error-summary.mjs <gradle.log>'); process.exit(2); }

let text;
try { text = await readFile(file, 'utf8'); }
catch { console.error(`Δεν διαβάστηκε το log: ${file}`); process.exit(2); }

const lines = text.split('\n');
const out = [];
const seen = new Set();
const push = s => { const k = s.trim(); if (k && !seen.has(k)) { seen.add(k); out.push(s); } };

// 1. Το μπλοκ "FAILURE: ... * What went wrong:" — η πιο αξιόπιστη πηγή.
const failAt = lines.findIndex(l => /^FAILURE:/.test(l));
if (failAt >= 0) {
  push('── FAILURE ──');
  for (let i = failAt; i < Math.min(lines.length, failAt + 60); i++) {
    if (/^\* Get more help|^\* Try:/.test(lines[i])) break;
    push(lines[i]);
  }
}

// 2. Java/Kotlin compile errors: "path/File.java:123: error: ..."
const compileErrors = [];
for (let i = 0; i < lines.length; i++) {
  if (/\.(java|kt):\d+: (error|warning: \[removal\])/.test(lines[i]) && /: error:/.test(lines[i])) {
    compileErrors.push(lines[i]);
    // οι επόμενες γραμμές: ο κώδικας, το βελάκι, και τα symbol:/location:
    for (let j = i + 1; j <= i + 5 && j < lines.length; j++) {
      if (/\.(java|kt):\d+: error:/.test(lines[j])) break;
      if (/^\s*(symbol:|location:|\^)/.test(lines[j]) || /^\s{2,}\S/.test(lines[j])) compileErrors.push(lines[j]);
      else break;
    }
  }
}
if (compileErrors.length) {
  push('\n── Compile errors ──');
  compileErrors.slice(0, 60).forEach(l => push(l));
}

// 3. Λοιπά χαρακτηριστικά σφάλματα (SDK, dependency, signing, manifest).
const patterns = [
  /Could not (resolve|find|download|determine)/i,
  /Received status code 429|Too Many Requests/i,
  /Failed to (install|find|apply|read|transform)/i,
  /SDK location not found/i,
  /Failed to find target with hash string/i,
  /Failed to install the following SDK components/i,
  /licen[cs]e/i,
  /Keystore was tampered with, or password was incorrect/i,
  /Failed to read key .* from store/i,
  /Alias .* does not exist/i,
  /Cannot find a Java installation|Unsupported class file major version/i,
  /Minimum supported Gradle version|requires Gradle/i,
  /compileSdkVersion|compileSdk .* is not/i,
  /uses-sdk:minSdkVersion|Manifest merger failed/i,
  /Duplicate class|Program type already present/i,
  /Execution failed for task/i,
  /error: resource|AAPT: error/i,
  /No such file or directory/i,
  /Permission denied/i,
  /OutOfMemoryError|GC overhead limit/i,
];
const other = lines.filter(l => patterns.some(p => p.test(l)));
if (other.length) {
  push('\n── Άλλες σχετικές γραμμές ──');
  other.slice(0, 60).forEach(l => push(l));
}

const found = out.length > 0;
// 4. Πάντα οι τελευταίες γραμμές, για context.
push('\n── Τελευταίες 30 γραμμές ──');
lines.slice(-30).forEach(l => push(l));

// Ειδική, ξεκάθαρη διάγνωση για το 429 του Maven Central.
if (/Received status code 429|Too Many Requests/i.test(text)) {
  console.log('\n⚠️  Το Maven Central μπλόκαρε τις IP του GitHub runner (429).');
  console.log('   Δεν φταίει ο κώδικας. Το build πρέπει να τρέχει με:');
  console.log('     --init-script ../ci-mirror.init.gradle   (mirror της Google)');
  console.log('   και με το Gradle cache ενεργό. Δες το TROUBLESHOOTING.md.');
}
if (!found) {
  console.log('Δεν βρέθηκε αναγνωρίσιμο σφάλμα. Κατέβασε το gradle-log artifact για ολόκληρο το log.');
}
console.log(out.join('\n'));
