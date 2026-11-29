# Γιατί το Orbit δείχνει ακόμα την παλιά έκδοση

## Δεν φταίει η εγκατάσταση. Μη σβήσεις τίποτα.

Επιβεβαιώθηκε στον κώδικα (`boot.js`). Το πρόβλημα είναι λογικό σφάλμα, όχι
διπλή εγκατάσταση.

### Τι συμβαίνει

1. Κάθε native πακέτο περιέχει **όλες** τις ιστορικές εκδόσεις μέσα στο
   `releases/` (1.0.0 έως 1.2.1), ώστε το rollback να δουλεύει πάντα.
2. Το ποια έκδοση τρέχει αποθηκεύεται στο `localStorage` της εφαρμογής, στο
   κλειδί `orbit.release.v1`.
3. Τα `userData` **επιβιώνουν** της αναβάθμισης (σωστά — εκεί είναι τα γεγονότα).
4. Η `boot.js` διάβαζε `active: "1.0.8"` και φόρτωνε την 1.0.8, παρόλο που το
   καινούριο πακέτο είχε μέσα την 1.2.1.

Αποτέλεσμα: εγκαθιστούσες σωστά, αλλά η εφαρμογή επέμενε στην παλιά έκδοση.

### Η διόρθωση (έκδοση 1.2.2)

Η εγκατάσταση ενός νέου native πακέτου **είναι** η συγκατάθεση του χρήστη να
τρέξει η έκδοση που περιέχει. Η `boot.js` τώρα το αναγνωρίζει και αλλάζει στην
καινούρια έκδοση, κρατώντας την παλιά ως fallback.

Το web/PWA **εξαιρείται σκόπιμα**: εκεί η αλλαγή έκδοσης πρέπει να μένει πίσω
από τη ρητή συγκατάθεση στο dialog ενημέρωσης.

---

## Άμεση λύση, χωρίς νέο build

Αν έχεις ήδη την 1.2.1 εγκατεστημένη, τα αρχεία της 1.2.1 **είναι ήδη μέσα** στο
πακέτο. Αρκεί να καθαρίσεις τον δείκτη ενεργής έκδοσης — **όχι τα γεγονότα**.

### Τρόπος Α — Μέσα από την εφαρμογή (πιο ασφαλής)

Άνοιξε το Orbit και πάτα **F12** (ή Ctrl+Shift+I) για την κονσόλα. Επικόλλησε:

```js
(() => {
  const k = 'orbit.release.v1';
  const s = JSON.parse(localStorage.getItem(k) || '{}');
  console.log('Τρέχει τώρα:', s.active);
  s.previous = s.active;
  s.active = '1.2.1';
  localStorage.setItem(k, JSON.stringify(s));
  location.reload();
})();
```

Αυτό αλλάζει **μόνο** τον δείκτη έκδοσης. Τα γεγονότα είναι σε άλλο κλειδί
(`orbit.calendar.v1`) και σε IndexedDB (`orbit-calendar`) και δεν αγγίζονται.

### Τρόπος Β — Αν η κονσόλα δεν ανοίγει

Τα δεδομένα ζουν εδώ:

```bash
ls -la ~/.config/"Orbit Calendar"
```

Κράτα αντίγραφο **πρώτα**:

```bash
cp -a ~/.config/"Orbit Calendar" ~/orbit-backup-$(date +%F)
```

Μετά σβήσε **μόνο** το localStorage, όχι τη βάση με τα γεγονότα:

```bash
cd ~/.config/"Orbit Calendar"
rm -rf "Local Storage"
```

> ⚠️ Το `Local Storage` περιέχει και τις ρυθμίσεις εμφάνισης (θέμα, γλώσσα) και
> τον δείκτη έκδοσης. **Δεν** περιέχει τα γεγονότα — αυτά είναι στο
> `IndexedDB/`. Αν όμως είχες γεγονότα μόνο σε localStorage fallback
> (σπάνιο, σε private mode), θα χαθούν. Γι' αυτό κάνε πρώτα το αντίγραφο.

Στην πράξη **προτίμησε τον Τρόπο Α**.

---

## Έλεγξε ότι πέτυχε

**Ρυθμίσεις → Εφαρμογή & ενημερώσεις** πρέπει να δείχνει:

- Έκδοση **1.2.1** (ή 1.2.2 αν εγκατέστησες τη νέα διόρθωση)
- Badge **STABLE**
- Ενότητα **«Επικοινωνία & roadmap»**
- Ενότητα **«Αυτόματα αντίγραφα ασφαλείας»**

Αν αυτά υπάρχουν, τρέχει η νέα έκδοση.

---

## Δεν χρειάζεται απεγκατάσταση

Το `appId` (`app.orbit.calendar`) και το `productName` (`Orbit Calendar`) είναι
ίδια σε όλες τις εκδόσεις, οπότε:

- Το .deb εγκαθίσταται **πάνω** από το παλιό, σωστά.
- Τα γεγονότα μένουν στο `~/.config/Orbit Calendar`.
- Καμία απεγκατάσταση, κανένα `purge`, κανένα σβήσιμο φακέλου.

Αν είχες **και** AppImage, τότε απλώς είχες δύο τρόπους εκκίνησης και άνοιγες
τον παλιό. Έλεγξε με:

```bash
which orbit-calendar
dpkg -l | grep -i orbit
ls ~/Downloads ~/Desktop | grep -i -E 'orbit.*AppImage'
```

Αν βρεις AppImage, τρέχε το εγκατεστημένο από το μενού εφαρμογών, όχι το
AppImage — ή σβήσε το παλιό AppImage αρχείο (είναι μόνο ένα αρχείο, όχι
εγκατάσταση, και δεν περιέχει δεδομένα).

## CI: «Multiple artifacts named "github-pages" were unexpectedly found»

Αφορά **μόνο το GitHub Actions deploy**, όχι την εφαρμογή. Αν τα tests πέρασαν και
μόνο το `deploy` κόκκινο με `Artifact count is 2`, η ιστοσελίδα σου είναι μια χαρά —
απλώς δεν ανέβηκε η καινούρια έκδοση στο Pages.

**Αιτία:** ένα workflow run κρατάει τα artifacts από **όλα** τα attempts. Όταν
πατάς *Re-run*, το `upload-pages-artifact` ανεβάζει δεύτερο artifact με το ίδιο
όνομα `github-pages`, και το `deploy-pages` δεν ξέρει ποιο να διαλέξει.
Είναι γνωστό upstream θέμα ([actions/deploy-pages#338](https://github.com/actions/deploy-pages/issues/338)).

**Άμεση λύση για το υπάρχον κόκκινο run:** κάνε ένα **νέο push** (ή
*Actions → Deploy → Run workflow*) αντί για *Re-run*. Το νέο run ξεκινάει με άδεια
λίστα artifacts και περνάει.

Εναλλακτικά, στο κόκκινο run σβήσε το artifact `github-pages` από το προηγούμενο
attempt (κάτω στη σελίδα του run, ενότητα *Artifacts*) και μετά κάνε Re-run.

**Μόνιμη λύση (ήδη εφαρμοσμένη):** το artifact ονομάζεται
`github-pages-${{ github.run_attempt }}`, οπότε κάθε attempt έχει το δικό του
μοναδικό όνομα και το `deploy-pages` στοχεύει ακριβώς αυτό με `artifact_name`.
Ένα audit check το ελέγχει ώστε να μη ξαναγυρίσει πίσω κατά λάθος.

### Προειδοποίηση «Node.js 20 is deprecated»

Ακίνδυνη προειδοποίηση, δεν προκαλεί αποτυχία. Τα actions αναβαθμίστηκαν σε
εκδόσεις που τρέχουν σε Node 24 (`checkout@v7`, `setup-node@v7`,
`configure-pages@v6`, `upload-pages-artifact@v5`, `deploy-pages@v5`,
`upload-artifact@v7`, `download-artifact@v8`, `setup-java@v6`,
`action-gh-release@v3`), οπότε φεύγει και αυτή.

## Dev εκδόσεις: πότε χρειάζεται tag

Τα δύο κανάλια είναι **ανεξάρτητα** και θέλουν **διαφορετικό tag**:

| | Stable (δημόσιο) | Dev (μόνο για σένα) |
|---|---|---|
| Tag | `native-1.2.6` | `dev-1.2.6` |
| Workflow | `native.yml` | `dev.yml` |
| Εφαρμογή | Orbit Calendar | Orbit Dev (ξεχωριστά δεδομένα) |
| Αρχεία | `Orbit-Calendar-*` | `Orbit-Dev-*` |
| Πού ανεβαίνει | δημόσιο repo | **ξεχωριστό ΙΔΙΩΤΙΚΟ repo** (`Dev-s-Calendar`) |
| Release | **Latest** | **Prerelease**, ποτέ Latest |
| Ποιος το βλέπει | όλοι | **μόνο εσύ** |
| Manifest | Pages `versions.json` | ιδιωτικό `dev-channel/versions-dev.json` (API + token) |

Το `dev.yml` τρέχει **μόνο** σε tag `dev-*` ή χειροκίνητα (*Run workflow*).
Ένα push στο `main` ή ένα tag `native-*` **δεν** χτίζει dev — και σωστά, γιατί
αλλιώς κάθε δημόσια έκδοση θα δημιουργούσε και dev assets.

Αν δεν έχεις κάνει ποτέ push ένα `dev-*` tag, **δεν υπάρχει ακόμη εφαρμογή Orbit
Dev**. Είναι φυσιολογικό: το κανάλι είναι έτοιμο αλλά ανενεργό μέχρι να το
καλέσεις. Για να το ξεκινήσεις:

```bash
git tag dev-1.2.6
git push origin dev-1.2.6
```

**Πρώτη φορά χρειάζεται ρύθμιση** (ιδιωτικό repo + tokens) — δες το
**[DEV-CHANNEL.md](DEV-CHANNEL.md)**. Χωρίς αυτή το dev build σταματά επίτηδες.

Αυτό χτίζει `Orbit-Dev-1.2.6-*` και τα ανεβάζει **μόνο στο ιδιωτικό repo**. Η εγκατάσταση
του Dev **δεν αγγίζει** το κανονικό σου Orbit: άλλο applicationId
(`app.orbit.calendar.dev`), άλλο εικονίδιο (πορτοκαλί «DEV»), άλλα δεδομένα.

Μετά, κάθε φορά που θες νέα δοκιμαστική έκδοση, ανεβάζεις νέο `dev-<version>` tag.
Το rolling release `dev-channel` ενημερώνεται αυτόματα, οπότε η Dev εφαρμογή
βρίσκει πάντα το τελευταίο dev build χωρίς να αλλάξεις κάτι στο χέρι.

**Προσοχή:** το `dev-channel` release είναι σταθερό tag που το workflow
ξαναγράφει. Μην το σβήσεις χειροκίνητα — το αναδημιουργεί το επόμενο dev build,
αλλά στο μεταξύ η Dev εφαρμογή δεν θα βρίσκει ενημερώσεις.

**Το παλιό σχήμα ήταν δημόσιο.** Μέχρι το 1.2.5 τα dev ανέβαιναν στο ίδιο public
repo ως prerelease — αυτό **δεν** τα έκρυβε από κανέναν. Αν είχες ανεβάσει παλιά
dev builds, σβήσε τα από τα Releases του δημόσιου repo.

## «no keystore may be committed» — το test συνεχίζει να αποτυγχάνει

Αυτό **δεν** σημαίνει ότι λείπει το δικό σου κλειδί, ούτε ότι πρέπει να τρέξεις
`keytool`. Σημαίνει ότι **ένα παλιό κλειδί είναι ακόμα μέσα στο git repo**.

**Γιατί επιμένει:** το `unzip -o` και το `cp -a` μόνο **προσθέτουν/αντικαθιστούν**
αρχεία — **δεν σβήνουν** τίποτα. Έτσι το παλιό `orbit-update.p12` μένει στη θέση
του και συνεχίζει να είναι tracked, ακόμα κι αφού εφαρμόσεις τη νέα έκδοση.
Επιπλέον το κλειδί μπορεί να βρίσκεται σε **περισσότερα από ένα** σημεία:
το `sign-android.mjs` το αντιγράφει δίπλα στο `build.gradle`, και το CI γράφει
ένα `custom.p12`.

### Δες ποιο αρχείο φταίει

```bash
npm run keys
```

Δείχνει όλα τα κλειδιά που είναι στο repo, π.χ.:

```
Βρέθηκαν 1 κλειδί/ά στο git repo:
  ⚠️  native/android/app/orbit-update.p12
```

### Καθάρισέ τα

```bash
npm run keys:fix
npm test && npm run audit
git add -A && git commit -m "remove committed signing keys"
```

Τα αφαιρεί από το git **και** από τον δίσκο. Το `.gitignore` μπλοκάρει πλέον
`*.p12`, `*.pfx`, `*.jks`, `*.keystore` **σε κάθε φάκελο**, οπότε δεν μπορούν να
ξαναμπούν κατά λάθος.

Αν προτιμάς χειροκίνητα, για κάθε αρχείο που έδειξε το `npm run keys`:

```bash
git rm --cached <αρχείο>
rm -f <αρχείο>
```

### Και το keytool;

Είναι **άλλο** πράγμα και δεν επηρεάζει αυτά τα tests. Το χρειάζεσαι για να
υπογράφονται τα μελλοντικά Android builds με δικό σου κλειδί — πριν σπρώξεις
tag `native-*`. Μπορείς να καθαρίσεις το repo και να κάνεις push στο `main` τώρα,
και να φτιάξεις το keystore αργότερα. Οδηγίες στο `NATIVE.md`.

**Σημείωση για το history:** το `git rm --cached` αφαιρεί το κλειδί από εδώ και
πέρα, αλλά αυτό παραμένει στο git history. Δεν πειράζει: το παλιό κλειδί έτσι κι
αλλιώς αντικαθίσταται με το δικό σου, οπότε γίνεται άχρηστο. Δεν χρειάζεται να
ξαναγράψεις το history.

## `keytool: command not found`

Το `keytool` έρχεται μαζί με τη Java, που δεν είναι εγκατεστημένη στον υπολογιστή
σου. **Δεν τη χρειάζεσαι.** Το `openssl` φτιάχνει ακριβώς το ίδιο είδος κλειδιού
(PKCS12) και υπάρχει ήδη:

```bash
cd ~/calendar
npm run make-key
```

Σου γράφει τα δύο αρχεία (`~/orbit-keys/orbit-release.p12` και `.b64`), ελέγχει
ότι το κλειδί διαβάζεται, και τυπώνει έτοιμα τα 4 Secrets που πρέπει να βάλεις.
Αν δεν δώσεις κωδικό, φτιάχνει δυνατό τυχαίο και **στον δείχνει μία φορά** —
βάλ' τον αμέσως σε password manager.

Το script γράφει **εκτός του repo** και αρνείται να αντικαταστήσει υπάρχον κλειδί.

Αν προτιμάς το keytool: `sudo apt install openjdk-17-jre-headless` και μετά την
εντολή του `NATIVE.md` (Τρόπος Β).

## Ένα `gradle.log` εμφανίστηκε στα Assets του Release

Αν δεις `gradle.log` στα Assets, είναι από build πριν τη διόρθωση. **Δεν είναι
επικίνδυνο** (είναι build log, όχι κλειδί), αλλά δεν ανήκει σε ένα δημόσιο Release.

Σβήσ' το από το UI: Release → ✏️ Edit → δίπλα στο `gradle.log` → 🗑 → Update release.
Δεν χρειάζεται νέο build.

Διορθώθηκε μόνιμα με δύο τρόπους: το `download-artifact` παίρνει πλέον `pattern`
(μόνο `orbit-*`), και το `prune-artifacts.mjs` αφαιρεί οτιδήποτε δεν είναι installer
πριν το ανέβασμα — συμπεριλαμβανομένων `.log`, `.p12`, `.b64`.

## CI: «Cannot find module …/scripts/make-checksums.mjs» στο release job

Το job `release` κατέβαζε τα artifacts αλλά **δεν έκανε `actions/checkout`**. Τα
artifacts περιέχουν μόνο τα installers — όχι τα scripts του repo. Άρα ο runner
δεν είχε το `scripts/make-checksums.mjs` και έπεφτε με `MODULE_NOT_FOUND`.

Διορθώθηκε: το `release` job κάνει πλέον `checkout` + `setup-node` **πριν** τρέξει
οποιοδήποτε script. (Το `dev.yml` το είχε ήδη σωστό.)

Υπάρχει και γενικό audit check που ελέγχει **κάθε** job όλων των workflows: αν
τρέχει script του repo, πρέπει να έχει checkout. Αν ξεχαστεί σε νέο job, το
`npm run audit` αποτυγχάνει και σου λέει ποιο job (`native.yml:release`).

**Σημαντικό:** αυτό το σφάλμα σημαίνει ότι το Android APK και τα desktop builds
**πέτυχαν**. Έμεινε μόνο το ανέβασμα στο Release.

## CI: Android APK — 9000+ γραμμές και «Received status code 429»

### Τι σημαίνει

Αν στο τέλος του log δεις:

```
Could not resolve org.jetbrains.kotlin:kotlin-stdlib-jdk8:1.9.0
> Could not GET 'https://repo.maven.apache.org/...'.
  Received status code 429 from server: Too Many Requests
```

**Δεν φταίει ο κώδικάς σου, ούτε το keystore, ούτε το SDK.** Το Maven Central
έβαλε όρια κατανάλωσης και μπλοκάρει τις IP των GitHub Actions runners, επειδή
χιλιάδες builds μοιράζονται την ίδια εξωτερική IP. Το build πεθαίνει πριν καν
αρχίσει να μεταγλωττίζει.

### Η λύση

Η [επίσημη οδηγία της Sonatype](https://central.sonatype.org/faq/429-error/) είναι
**όχι** «κάνε retry» — τα πολλά retry κάνουν το μπλοκάρισμα χειρότερο και πιο
μακρύ. Η οδηγία είναι «μείωσε την κίνηση με caching και mirror». Αυτό κάνει πλέον
το CI:

1. **`native/android/ci-mirror.init.gradle`** — βάζει το επίσημο read-only mirror
   της Google (`maven-central.storage-download.googleapis.com/maven2`) **μπροστά**
   από το `mavenCentral()`, σε pluginManagement, buildscript classpath και project
   repositories. Είναι πλήρες αντίγραφο του Central, όχι κάποιου τρίτου.
2. **`actions/cache@v4`** στα `~/.gradle/caches/modules-2` και `~/.gradle/wrapper`,
   ώστε τα ίδια artifacts να μην κατεβαίνουν σε κάθε run.

Το `mavenCentral()` παραμένει ως fallback, άρα αν το mirror δεν έχει κάτι, το build
συνεχίζει κανονικά.

### Πώς βρίσκεις πλέον το σφάλμα σε 20 γραμμές

Το CI γράφει όλο το log στο `native/android/gradle.log` και, αν αποτύχει, τυπώνει
ομάδα **«Το πραγματικό σφάλμα (σύνοψη)»** με μόνο τις γραμμές που μετάνε. Στο 429
σου λέει ρητά ότι δεν φταίει ο κώδικας.

Επιπλέον ανεβάζει artifact **`gradle-log-stable`** (ή `gradle-log-dev`) *ακόμα και
όταν αποτύχει το build*, για να κατεβάσεις ολόκληρο το log αν χρειαστεί.

Τοπικά:

```bash
node scripts/gradle-error-summary.mjs gradle.log
```

## CI: το Android APK αποτυγχάνει στα ~15 δευτερόλεπτα

Αν τα desktop jobs περνούν και μόνο το **Android APK** κόκκινο σε λίγα
δευτερόλεπτα, απέτυχε σε **πρώιμο** βήμα — όχι στο signing (αυτό τρέχει στο τέλος,
μετά το Gradle build, και θα κρατούσε λεπτά).

**Πιθανή αιτία:** το βήμα «Prepare Android SDK» έψαχνε το `sdkmanager` σε
hardcoded μονοπάτι του runner image:

```
/usr/local/lib/android/sdk/cmdline-tools/latest/bin/sdkmanager
```

Αυτό το μονοπάτι **αλλάζει** μεταξύ εκδόσεων του `ubuntu-latest`, και η Google
έχει προαναγγείλει την απόσυρση του `sdkmanager`. Αν δεν βρεθεί, το βήμα έβγαινε
με «Android sdkmanager was not found on this runner».

**Διόρθωση (έγινε):** χρησιμοποιείται πλέον το επίσημο
`android-actions/setup-android@v4`, που εγκαθιστά τα cmdline-tools σε γνωστό
σημείο, τα βάζει στο `PATH` και δέχεται τις άδειες:

```yaml
- name: Prepare Android SDK
  uses: android-actions/setup-android@v4
  with:
    accept-android-sdk-licenses: true
    packages: 'platform-tools platforms;android-34 build-tools;34.0.0'
```

Ισχύει και για τα δύο κανάλια (`native.yml`, `dev.yml`).

**Πώς διαβάζεις το πραγματικό σφάλμα:** στο κόκκινο check πάτα **Details** →
διάλεξε το job **Android APK** → άνοιξε το βήμα με το ❌. Το όνομα του βήματος
λέει ακριβώς πού σταμάτησε:

| Βήμα που απέτυχε | Τι σημαίνει |
|---|---|
| Prepare Android SDK | λείπει/μετακινήθηκε το SDK στο runner image |
| Install dependencies | πρόβλημα npm |
| Sync web assets | λείπει config (π.χ. `ORBIT_DEV_REPO` στο dev) |
| Use a stable signing key | λείπουν τα `ORBIT_KEYSTORE_*` secrets |
| Build debug APK | σφάλμα Gradle/κώδικα |

## CI: «Δεν βρέθηκε κλειδί υπογραφής» — τα secrets είναι κενά

Αν το log δείχνει:

```
env:
  ORBIT_KEYSTORE_BASE64:
  ORBIT_KEYSTORE_PASSWORD:
  ORBIT_KEY_ALIAS:
  ORBIT_KEY_PASSWORD:
```

δηλαδή **κενά** δίπλα σε κάθε όνομα, τότε το GitHub **δεν βρίσκει** αυτά τα
secrets στο repo που τρέχει το build. Δεν φταίει το keystore ούτε ο κώδικας.

Οι τρεις συνήθεις αιτίες:

1. **Μπήκαν σε άλλο repo.** Το stable build τρέχει στο **δημόσιο**
   `Agent-s-Calendar`. Αν τα έβαλες στο ιδιωτικό `Dev-s-Calendar`, δεν τα βλέπει.
   Χρειάζονται **και στα δύο** αν θέλεις να χτίζεις και τα δύο κανάλια.
2. **Μπήκαν ως Variables αντί για Secrets.** Στο Settings → Secrets and
   variables → Actions υπάρχουν **δύο tabs**. Τα `ORBIT_KEYSTORE_*` πρέπει να
   μπουν στο tab **Secrets**. (Μόνο το `ORBIT_DEV_REPO` είναι Variable.)
3. **Τυπογραφικό στο όνομα.** Πρέπει να είναι ακριβώς:
   `ORBIT_KEYSTORE_BASE64`, `ORBIT_KEYSTORE_PASSWORD`, `ORBIT_KEY_ALIAS`,
   `ORBIT_KEY_PASSWORD`.

**Πού μπαίνουν ανά κανάλι:**

| Όνομα | Είδος | Δημόσιο repo (stable) | Ιδιωτικό repo (dev) |
|---|---|---|---|
| `ORBIT_KEYSTORE_BASE64` | Secret | ✅ | ✅ |
| `ORBIT_KEYSTORE_PASSWORD` | Secret | ✅ | ✅ |
| `ORBIT_KEY_ALIAS` | Secret | ✅ | ✅ |
| `ORBIT_KEY_PASSWORD` | Secret | ✅ | ✅ |
| `ORBIT_DEV_REPO` | **Variable** | ✅ | — |
| `ORBIT_DEV_REPO_TOKEN` | Secret | ✅ | — |

Τα `ORBIT_DEV_REPO*` χρειάζονται μόνο στο δημόσιο, γιατί από εκεί τρέχει το dev
workflow για να δημοσιεύσει στο ιδιωτικό.

**Έλεγχος πριν το build:** το βήμα πλέον σταματά αμέσως και τυπώνει ποια λείπουν
και σε ποιο repo πρέπει να μπουν, αντί να προχωρά και να αποτυγχάνει αργότερα.
Ελέγχει επίσης ότι το base64 έδωσε πραγματικό αρχείο — αν αντιγράψεις το base64
με κενά ή κομμένο, το πιάνει εκεί.
