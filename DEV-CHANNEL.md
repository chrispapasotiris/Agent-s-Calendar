# Dev channel — ιδιωτικό κανάλι μόνο για τον developer

Τα δοκιμαστικά builds **δεν** ανεβαίνουν στο δημόσιο repo. Ζουν σε ένα ξεχωριστό
**ιδιωτικό** repo που φτιάχνεις εσύ, και το δηλώνεις ως `owner/repo`.

> Το GitHub δεν επιτρέπει αποστρόφους στα ονόματα repo. Το «Dev's Calendar»
> γίνεται αυτόματα **`Dev-s-Calendar`**.

---

## Τι αλλάζει σε σχέση με πριν

| | Παλιά | Τώρα |
|---|---|---|
| Πού ανεβαίνουν τα dev | ίδιο δημόσιο repo, ως prerelease | **ξεχωριστό ιδιωτικό repo** |
| Ποιος τα βλέπει | όλοι (το prerelease δεν κρύβει τίποτα) | **μόνο εσύ** |
| Ποιος τρέχει dev build | όποιος είχε write access | **μόνο ο owner** |
| Πώς ενημερώνεται η Dev εφαρμογή | ανώνυμο download | GitHub API με **read-only token** |

Το `prerelease: true` **δεν** είναι ιδιωτικότητα — είναι απλώς μια ταμπέλα
«μη σταθερό». Γι' αυτό χρειάστηκε ξεχωριστό repo.

---

## Βήμα 1 — Φτιάξε το ιδιωτικό repo

GitHub → **New repository**:
- Όνομα: **`Dev-s-Calendar`**
- **Private** (υποχρεωτικό)
- Άδειο, χωρίς README — δεν χρειάζεται κώδικα μέσα, μόνο releases.

Δεν χρειάζεται να σπρώξεις κώδικα εκεί. Ο κώδικας μένει στο δημόσιο repo·
το ιδιωτικό κρατά μόνο τα χτισμένα αρχεία.

## Βήμα 2 — Δώσε στο δημόσιο repo πρόσβαση στο ιδιωτικό

Φτιάξε ένα **fine-grained personal access token** για το *CI* (γράφει releases):

GitHub → Settings → Developer settings → Personal access tokens →
**Fine-grained tokens** → Generate new token:
- Repository access: **Only select repositories** → `Dev-s-Calendar`
- Permissions → Repository permissions → **Contents: Read and write**
- Τίποτα άλλο.

Μετά στο **δημόσιο** repo:

Settings → Secrets and variables → Actions:

| Πού | Όνομα | Τιμή |
|---|---|---|
| **Variables** | `ORBIT_DEV_REPO` | `Dev-s-Calendar` (σκέτο όνομα) ή `owner/repo` |
| **Secrets** | `ORBIT_DEV_REPO_TOKEN` | το token που μόλις έφτιαξες |

⚠️ **Το `ORBIT_DEV_REPO` είναι Variable, το `ORBIT_DEV_REPO_TOKEN` είναι Secret.**
Είναι διαφορετικές καρτέλες στην ίδια σελίδα. Αν βάλεις το token στα Variables,
το workflow θα δει κενό `GH_TOKEN` και θα σταματήσει.

Το token φαίνεται **μόνο μία φορά** όταν το φτιάχνεις. Αν το έχασες, φτιάξε νέο
(ή Regenerate) και ενημέρωσε το Secret.

### Έλεγξε το token πριν κάνεις retag

Αν το `verify` αποτύχει σε ~11 δευτερόλεπτα, είναι ο έλεγχος config — όχι ο κώδικας.
Για να δεις **ποιο** από τα πράγματα φταίει, χωρίς να περιμένεις το CI:

```bash
npm run check-dev-token
```

Ζητάει το token με **κρυφή** εισαγωγή (δεν φαίνεται στην οθόνη, δεν μπαίνει στο
shell history, δεν γράφεται σε αρχείο) και σου λέει ένα-ένα:

- αν το token είναι έγκυρο (401 → λάθος/μισό αντιγραφή ή έληξε)
- αν βλέπει το ιδιωτικό repo (404 → λείπει από το *Repository access*)
- αν το repo είναι όντως private
- αν έχει **εγγραφή** (read-only → το CI δεν μπορεί να ανεβάσει)

Στέλνει το token **μόνο** στο `api.github.com`, πουθενά αλλού.

### Το «Repository is empty» διορθώνεται αυτόματα

Το GitHub **δεν επιτρέπει release σε repo χωρίς commits**. Το ιδιωτικό repo το
φτιάχνουμε άδειο επίτηδες (κρατά μόνο releases, όχι κώδικα), οπότε το πρώτο
`gh release create` αποτύγχανε με `HTTP 422 … Repository is empty`.

Το CI τρέχει πλέον το `scripts/ensure-dev-repo.mjs`, που δημιουργεί **ένα αρχικό
README** μέσω του API **μόνο αν το repo είναι άδειο**, και επιβεβαιώνει ότι όντως
μπήκε commit. Αν υπάρχουν ήδη commits, δεν κάνει τίποτα. Δεν σβήνει τίποτα.

Επίσης το «create || upload» αντικαταστάθηκε με έλεγχο `gh release view`: αν το
release υπάρχει γίνεται upload, αλλιώς create. Το παλιό σχήμα έκρυβε το
πραγματικό σφάλμα του create πίσω από ένα ασαφές «release not found».

### Μπορείς να βάλεις σκέτο το όνομα του repo

Το `ORBIT_DEV_REPO` δέχεται **και τα δύο**:

- `Dev-s-Calendar` → ο owner παίρνεται αυτόματα από το repo που τρέχει το build
- `owner/Dev-s-Calendar` → χρησιμοποιείται ακριβώς όπως το έβαλες

Αν κάτι αποτύχει, το CI τυπώνει πλέον το **πραγματικό** μήνυμα του GitHub API
(status + message), όχι ένα γενικό «δεν έχει πρόσβαση». Παλιά το stderr
καταπινόταν με `2>/dev/null`, που έκανε τη διάγνωση αδύνατη — αυτό αφαιρέθηκε.

Σε 404 δείχνει και ποια repos βλέπει όντως το token, για να ξεχωρίσεις
«λάθος όνομα» από «λάθος δικαιώματα».

### Το 404 σημαίνει «δεν το βλέπει αυτό το όνομα»

Το `ORBIT_DEV_REPO` είναι **`owner/repo`** — το `owner` είναι ο λογαριασμός ή το
organization που κατέχει το **ιδιωτικό** repo. Το βάζεις εσύ· το εργαλείο δεν
μαντεύει κανένα όνομα.

Το `npm run check-dev-token` σε ρωτάει ποιο repo να ελέγξει (ή το δίνεις ως όρισμα)
και σε 404 **τυπώνει τα repos που βλέπει όντως το token**, με 🔒 για τα ιδιωτικά,
ώστε να διαλέξεις το ακριβές `full_name`:

```bash
npm run check-dev-token                        # σε ρωτάει
npm run check-dev-token -- owner/repo          # ή το δίνεις κατευθείαν
```

Αν το repo σου δεν εμφανίζεται στη λίστα, τότε στο PAT:
**Repository access → Only select repositories → πρόσθεσέ το.**
(Tο default `Public repositories only` δεν βλέπει ιδιωτικά repos.)

### Συχνά λάθη

| Σύμπτωμα | Αιτία |
|---|---|
| `Λείπει το SECRET ORBIT_DEV_REPO_TOKEN` | δεν μπήκε καθόλου, ή μπήκε στα **Variables** |
| `Το token δεν έχει πρόσβαση στο …` | το PAT δεν έχει το `Dev-s-Calendar` στο *Repository access*, ή λείπει το *Contents* permission |
| `ΔΕΝ είναι private` | το ιδιωτικό repo είναι public — άλλαξέ το σε Private |
| Το token δούλευε και ξαφνικά όχι | **έληξε** — τα fine-grained PAT έχουν ημερομηνία λήξης |

Το workflow ελέγχει το token, την πρόσβαση και το ότι το repo είναι όντως private
**στο `verify` job, πριν αρχίσει οποιοδήποτε build** — ώστε να μη περιμένεις
10 λεπτά για να μάθεις ότι λείπει ένα secret.

## Βήμα 3 — Token για τη Dev εφαρμογή (ξεχωριστό, read-only)

Η Dev εφαρμογή χρειάζεται το **δικό της** token για να κατεβάζει ενημερώσεις.
Είναι **άλλο** από το παραπάνω, με λιγότερα δικαιώματα:

- Repository access: **Only select repositories** → `Dev-s-Calendar`
- Permissions → **Contents: Read-only**

Αυτό το token **δεν** μπαίνει στο APK ούτε στο repo. Το βάζεις μία φορά μέσα
στην εφαρμογή: **Ρυθμίσεις → Ιδιωτικό dev repo → Ορισμός token**.

Μένει μόνο στη συσκευή σου:
- δεν εξάγεται σε backup
- δεν μπαίνει στα διαγνωστικά του Feedback
- δεν εμφανίζεται σε μηνύματα σφάλματος (μόνο masked, π.χ. `ghp_…a1b2`)
- στέλνεται **μόνο** στο `api.github.com`, ποτέ στα redirect hosts του GitHub

Μπορείς να το αφαιρέσεις οποιαδήποτε στιγμή από το ίδιο σημείο.

## Βήμα 4 — Χτίσε το πρώτο dev build

```bash
git tag dev-1.2.6
git push origin dev-1.2.6
```

Το workflow:
1. τρέχει tests + audit,
2. χτίζει `Orbit-Dev-1.2.6-*` (APK, deb, AppImage, exe),
3. φτιάχνει `SHA256SUMS.txt`,
4. επιβεβαιώνει ότι το `Dev-s-Calendar` είναι private,
5. ανεβάζει τα αρχεία **μόνο εκεί**, ως prerelease.

Στο δημόσιο repo **δεν εμφανίζεται τίποτα**.

## Βήμα 5 — Εγκατάσταση

Κατέβασε το `Orbit-Dev-1.2.6-android.apk` από το ιδιωτικό repo (με login) και
εγκατέστησέ το. Μετά, στις Ρυθμίσεις, βάλε το read-only token. Από εκεί και μετά
οι ενημερώσεις γίνονται μέσα από την εφαρμογή, όπως στο stable.

Η Dev εφαρμογή εγκαθίσταται **δίπλα** στο κανονικό Orbit:
άλλο applicationId (`app.orbit.calendar.dev`), πορτοκαλί εικονίδιο «DEV»,
ξεχωριστά δεδομένα. Δεν αγγίζει το κανονικό σου ημερολόγιο.

---

## Ροή εργασίας

```
αλλάζω κώδικα → dev-1.2.7 → δοκιμάζω στη Dev εφαρμογή
                              ↓ (όταν είμαι σίγουρος)
                          native-1.2.7 → δημόσιο stable
```

Τα δύο κανάλια είναι ανεξάρτητα. Το ίδιο version number μπορεί να υπάρχει και
στα δύο — «ευθυγράμμιση» σημαίνει ίδιος κώδικας, όχι κοινό αρχείο.

---

## Αν κάτι πάει στραβά

**«Λείπει το ORBIT_DEV_REPO»** — το variable δεν έχει οριστεί στο δημόσιο repo
(Variables, όχι Secrets).

**«Το … ΔΕΝ είναι private»** — το repo είναι public. Άλλαξέ το σε private στα
Settings του, ή διόρθωσε το `ORBIT_DEV_REPO`.

**«Το token δεν έγινε δεκτό»** — έληξε ή δεν έχει `Contents: Read-only` στο
σωστό repo. Φτιάξε νέο και βάλ' το πάλι στις Ρυθμίσεις.

**«Δεν βρέθηκε η έκδοση στο ιδιωτικό dev repo»** — το token δεν βλέπει το repo,
ή δεν έχει ανέβει ακόμα το build.

**Το dev workflow δεν τρέχει καθόλου** — τρέχει μόνο αν το tag το σπρώχνει ο
owner του repo (`github.actor == github.repository_owner`).

**Χάλασε το `dev-channel` release** — μην το σβήνεις χειροκίνητα. Το ξαναγράφει
το επόμενο dev build· στο μεταξύ η Dev εφαρμογή δεν βρίσκει ενημερώσεις.
