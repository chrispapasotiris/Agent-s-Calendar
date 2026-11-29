#!/usr/bin/env node
/** Ελέγχει το dev token ΧΩΡΙΣ να το στείλεις πουθενά αλλού εκτός από το GitHub.
 *
 *   node scripts/check-dev-token.mjs
 *
 * Ζητάει το token με κρυφή εισαγωγή (δεν φαίνεται, δεν μπαίνει στο history)
 * και ρωτάει το GitHub API αν:
 *   1. το token είναι έγκυρο
 *   2. βλέπει το ιδιωτικό repo
 *   3. το repo είναι όντως private
 *   4. έχει δικαίωμα εγγραφής (Contents: Read and write)
 *
 * Το token ΔΕΝ γράφεται σε αρχείο και ΔΕΝ τυπώνεται.
 */
import { createInterface } from 'node:readline';

// Το repo το ορίζει ΜΟΝΟ ο χρήστης: όρισμα, env, ή ερώτηση. Καμία πρόβλεψη,
// κανένα προεπιλεγμένο όνομα — ένα λάθος guess μοιάζει με «λάθος δικαιώματα».
let repo = (process.argv[2] || process.env.ORBIT_DEV_REPO || '').trim();

function ask(prompt) {
  return new Promise(resolve => {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    rl.question(prompt, a => { rl.close(); resolve(a.trim()); });
  });
}

function askHidden(prompt) {
  return new Promise(resolve => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    // Σβήνει ό,τι πληκτρολογείται ώστε να μη φαίνεται το token.
    rl._writeToOutput = s => { if (s.includes(prompt)) rl.output.write(prompt); };
    rl.question(prompt, answer => { rl.close(); rl.output.write('\n'); resolve(answer.trim()); });
  });
}

if (repo && !/^[^/\s]+\/[^/\s]+$/.test(repo)) {
  console.error(`✖ Το "${repo}" δεν είναι της μορφής owner/repo.`);
  process.exit(1);
}

const token = process.env.ORBIT_DEV_TOKEN || await askHidden('Κόλλησε το dev CI token (δεν θα φανεί): ');
if (!token) { console.error('✖ Δεν δόθηκε token.'); process.exit(1); }

async function api(path) {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'orbit-dev-check',
    },
  });
  let body = null;
  try { body = await res.json(); } catch { /* ignore */ }
  return { status: res.status, body };
}

const me = await api('/user');
if (me.status === 401) {
  console.error('✖ Το token ΔΕΝ είναι έγκυρο (401). Αντιγράφηκε μισό, ή έληξε/ανακλήθηκε.');
  process.exit(1);
}
if (me.status !== 200) {
  console.error(`✖ Απάντηση ${me.status} από το /user. Έλεγξε τη σύνδεση.`);
  process.exit(1);
}
console.log(`✔ Το token είναι έγκυρο (λογαριασμός: ${me.body.login})`);

if (!repo) {
  repo = await ask('Ποιο ιδιωτικό repo να ελέγξω (owner/repo); ');
}
if (!repo) { console.error('✖ Δεν δόθηκε repo.'); process.exit(1); }
if (!/^[^/\s]+\/[^/\s]+$/.test(repo)) {
  console.error(`✖ Το "${repo}" δεν είναι της μορφής owner/repo.`);
  process.exit(1);
}
console.log(`\nΈλεγχος για: ${repo}\n`);

const r = await api(`/repos/${repo}`);
if (r.status === 404) {
  console.error(`✖ Το token ΔΕΝ βλέπει το ${repo} (404).`);
  console.error('');
  // Δείξε τι ΒΛΕΠΕΙ πραγματικά το token, ώστε να πάρεις το σωστό full_name.
  const list = await api('/user/repos?per_page=100&affiliation=owner');
  if (list.status === 200 && Array.isArray(list.body) && list.body.length) {
    console.error('  Το token μπορεί να δει αυτά τα repos:');
    for (const x of list.body) {
      console.error(`    ${x.private ? '🔒' : '🌐'} ${x.full_name}`);
    }
    console.error('');
    console.error('  ➜ Διάλεξε από τη λίστα και ξανατρέξε με το ακριβές όνομα:');
    console.error('      npm run check-dev-token -- owner/repo');
    console.error('  ➜ Αν το repo σου δεν είναι στη λίστα, τότε στο PAT:');
    console.error('     Repository access → Only select repositories → πρόσθεσέ το.');
  } else {
    console.error('  Το token δεν βλέπει κανένα repo. Στο PAT:');
    console.error('    Repository access → Only select repositories → διάλεξε το ιδιωτικό repo.');
    console.error('    (Το default "Public repositories only" ΔΕΝ βλέπει ιδιωτικά repos.)');
  }
  process.exit(1);
}
if (r.status === 403) {
  console.error(`✖ 403 — το token δεν επιτρέπεται. Έλεγξε τα permissions και τυχόν organization approval.`);
  process.exit(1);
}
if (r.status !== 200) {
  console.error(`✖ Απάντηση ${r.status} για το repo.`);
  process.exit(1);
}
console.log(`✔ Το token βλέπει το repo`);

if (!r.body.private) {
  console.error(`✖ Το ${repo} ΔΕΝ είναι private. Το CI θα σταματήσει επίτηδες.`);
  console.error('  Repo → Settings → General → Danger Zone → Change visibility → Private.');
  process.exit(1);
}
console.log('✔ Το repo είναι private');

const p = r.body.permissions || {};
if (p.push || p.admin || p.maintain) {
  console.log('✔ Το token έχει δικαίωμα εγγραφής (Contents: Read and write)');
} else {
  console.error('✖ Το token είναι READ-ONLY. Το CI χρειάζεται Contents: Read and write.');
  console.error('  Fine-grained tokens → το token → Permissions → Contents → Read and write.');
  process.exit(1);
}

console.log('\n✅ Όλα εντάξει. Βάλε αυτό το token στο ΔΗΜΟΣΙΟ repo ως Secret:');
console.log('   Settings → Secrets and variables → Actions → tab Secrets → ORBIT_DEV_REPO_TOKEN');
