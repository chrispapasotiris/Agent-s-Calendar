#!/usr/bin/env node
/** Λύνει το ORBIT_DEV_REPO σε πλήρες owner/repo και ελέγχει την πρόσβαση.
 *
 * Δέχεται ΚΑΙ σκέτο όνομα repo:
 *   ORBIT_DEV_REPO=Dev-s-Calendar          → owner παίρνεται από το τρέχον repo
 *   ORBIT_DEV_REPO=owner/Dev-s-Calendar    → χρησιμοποιείται ως έχει
 *
 * Σε αποτυχία τυπώνει το ΠΡΑΓΜΑΤΙΚΟ σφάλμα του GitHub API (status + message),
 * όχι ένα γενικό «δεν έχει πρόσβαση». Το να κρύβουμε το stderr κάνει κάθε
 * διάγνωση αδύνατη.
 *
 *   node scripts/resolve-dev-repo.mjs
 *
 * Γράφει το πλήρες όνομα στο stdout ΜΟΝΟ αν όλα είναι εντάξει, ώστε το CI να το
 * χρησιμοποιήσει:  DEV_REPO=$(node scripts/resolve-dev-repo.mjs)
 */
const raw = (process.env.ORBIT_DEV_REPO || '').trim();
const token = process.env.GH_TOKEN || process.env.ORBIT_DEV_REPO_TOKEN || '';
const currentRepo = process.env.GITHUB_REPOSITORY || '';

if (!raw) {
  console.error('✖ Λείπει το ORBIT_DEV_REPO. Βάλε το όνομα του ιδιωτικού repo (π.χ. Dev-s-Calendar).');
  process.exit(1);
}
if (!token) {
  console.error('✖ Λείπει το ORBIT_DEV_REPO_TOKEN (Secret, όχι Variable).');
  process.exit(1);
}

// Σκέτο όνομα → ο owner είναι ο ίδιος με του repo που τρέχει το build.
let full = raw;
if (!raw.includes('/')) {
  const owner = currentRepo.split('/')[0];
  if (!owner) {
    console.error(`✖ Το ORBIT_DEV_REPO είναι "${raw}" χωρίς owner, και δεν ξέρω το τρέχον repo.`);
    console.error('  Δώσε το ως owner/repo.');
    process.exit(1);
  }
  full = `${owner}/${raw}`;
  console.error(`ℹ Το "${raw}" έγινε "${full}" (owner από το ${currentRepo}).`);
}

const res = await fetch(`https://api.github.com/repos/${full}`, {
  headers: {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'orbit-dev-ci',
  },
});

let body = null;
try { body = await res.json(); } catch { /* ignore */ }

if (!res.ok) {
  console.error(`✖ Το GitHub API απάντησε ${res.status} για το ${full}.`);
  // Δείξε το πραγματικό μήνυμα — όχι εικασία.
  if (body && body.message) console.error(`  Μήνυμα API: ${body.message}`);
  if (body && body.documentation_url) console.error(`  Docs: ${body.documentation_url}`);
  const remaining = res.headers.get('x-ratelimit-remaining');
  if (remaining === '0') console.error('  ⚠️ Έχει εξαντληθεί το rate limit του token.');

  if (res.status === 401) {
    console.error('  → Το token είναι άκυρο ή έληξε.');
  } else if (res.status === 404) {
    console.error('  → Το token δεν βλέπει αυτό το repo. Πιθανά:');
    console.error('     • το όνομα/owner είναι διαφορετικό από αυτό που νομίζουμε');
    console.error('     • το PAT δεν έχει αυτό το repo στο "Repository access"');
    console.error('     • το PAT είναι σε άλλο Resource owner από τον κάτοχο του repo');
    // Δείξε τι βλέπει όντως, για να διαλέξει ο χρήστης.
    const list = await fetch('https://api.github.com/user/repos?per_page=100', {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'orbit-dev-ci' },
    });
    if (list.ok) {
      const repos = await list.json();
      if (Array.isArray(repos) && repos.length) {
        console.error('  Το token βλέπει αυτά:');
        for (const r of repos) console.error(`    ${r.private ? '🔒' : '🌐'} ${r.full_name}`);
      } else {
        console.error('  Το token δεν βλέπει ΚΑΝΕΝΑ repo → στο PAT, Repository access:');
        console.error('     Only select repositories → διάλεξε το ιδιωτικό repo.');
      }
    }
  } else if (res.status === 403) {
    console.error('  → Απαγορεύεται. Έλεγξε permissions ή τυχόν organization approval του PAT.');
  }
  process.exit(1);
}

if (!body.private) {
  console.error(`✖ Το ${full} ΔΕΝ είναι private. Σταματάω για να μη δημοσιευτούν dev builds.`);
  process.exit(1);
}

const p = body.permissions || {};
if (!(p.push || p.admin || p.maintain)) {
  console.error(`✖ Το token είναι READ-ONLY στο ${full}.`);
  console.error('  Το CI χρειάζεται Contents: Read and write για να ανεβάζει releases.');
  process.exit(1);
}

console.error(`✔ ${full} — private, προσβάσιμο, με δικαίωμα εγγραφής.`);
// ΜΟΝΟ αυτό στο stdout, για να το πάρει το shell.
console.log(full);
