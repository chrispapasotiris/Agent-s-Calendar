#!/usr/bin/env node
/** Το GitHub ΔΕΝ επιτρέπει release σε repo χωρίς commits ("Repository is empty").
 *
 * Το ιδιωτικό dev repo το φτιάξαμε άδειο επίτηδες (κρατά μόνο releases, όχι κώδικα).
 * Αλλά για να υπάρξει release χρειάζεται τουλάχιστον ένα commit. Αυτό το script
 * δημιουργεί ένα αρχικό README μέσω του API, ΜΟΝΟ αν το repo είναι άδειο.
 *
 *   node scripts/ensure-dev-repo.mjs owner/repo
 *
 * Δεν σβήνει και δεν αγγίζει τίποτα άλλο. Αν υπάρχει ήδη έστω ένα commit, δεν κάνει τίποτα.
 */
const full = (process.argv[2] || process.env.DEV_REPO || '').trim();
const token = process.env.GH_TOKEN || process.env.ORBIT_DEV_REPO_TOKEN || '';

if (!full || !full.includes('/')) { console.error('✖ Χρειάζεται owner/repo.'); process.exit(1); }
if (!token) { console.error('✖ Λείπει το GH_TOKEN.'); process.exit(1); }

const headers = {
  Authorization: `Bearer ${token}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'orbit-dev-ci',
  'Content-Type': 'application/json',
};

async function api(path, opts = {}) {
  const res = await fetch(`https://api.github.com${path}`, { ...opts, headers });
  let body = null;
  try { body = await res.json(); } catch { /* ignore */ }
  return { status: res.status, ok: res.ok, body };
}

// Υπάρχει ήδη κάποιο commit;
const commits = await api(`/repos/${full}/commits?per_page=1`);
if (commits.status === 200 && Array.isArray(commits.body) && commits.body.length) {
  console.log(`✔ Το ${full} έχει ήδη commits — δεν χρειάζεται αρχικοποίηση.`);
  process.exit(0);
}
// 409 = "Git Repository is empty" — αυτό ακριβώς θέλουμε να φτιάξουμε.
if (commits.status !== 409 && commits.status !== 404 && commits.status !== 200) {
  console.error(`✖ Απάντηση ${commits.status} στον έλεγχο commits: ${commits.body?.message || ''}`);
  process.exit(1);
}

console.log(`ℹ Το ${full} είναι άδειο. Φτιάχνω ένα αρχικό README ώστε να επιτρέπονται releases.`);

const readme = [
  '# Orbit Dev (private)',
  '',
  'Ιδιωτικό κανάλι διανομής για το Orbit Calendar.',
  '',
  'Αυτό το repo **δεν κρατά τον κώδικα** — ο κώδικας μένει στο δημόσιο repo.',
  'Εδώ ανεβαίνουν μόνο τα χτισμένα αρχεία (APK / exe / deb / AppImage) ως',
  '**prereleases**, μαζί με το `versions-dev.json` που διαβάζει η εφαρμογή Orbit Dev.',
  '',
  'Το περιεχόμενο δημιουργείται αυτόματα από το CI.',
  '',
].join('\n');

const put = await api(`/repos/${full}/contents/README.md`, {
  method: 'PUT',
  body: JSON.stringify({
    message: 'Initialize dev distribution repo (required for releases)',
    content: Buffer.from(readme, 'utf8').toString('base64'),
  }),
});

if (!put.ok) {
  console.error(`✖ Δεν κατάφερα να αρχικοποιήσω το repo (${put.status}).`);
  console.error(`  Μήνυμα API: ${put.body?.message || '(κανένα)'}`);
  console.error('  Το token χρειάζεται Contents: Read and write σε αυτό το repo.');
  process.exit(1);
}

// Επιβεβαίωσε ότι όντως υπάρχει commit τώρα — όχι απλώς ότι το PUT επέστρεψε 200.
const after = await api(`/repos/${full}/commits?per_page=1`);
if (!(after.status === 200 && Array.isArray(after.body) && after.body.length)) {
  console.error(`✖ Το README ανέβηκε αλλά το repo δεν δείχνει commit (${after.status}).`);
  process.exit(1);
}
console.log(`✔ Το ${full} αρχικοποιήθηκε — τα releases επιτρέπονται πλέον.`);
