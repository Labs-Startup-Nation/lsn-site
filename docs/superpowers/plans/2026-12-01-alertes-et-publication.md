# Alertes de proposition et publication des veilles — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prévenir l'équipe par e-mail à chaque nouvelle proposition de projet, et permettre de publier une veille depuis un formulaire web (Pages CMS) au lieu d'écrire le JSON à la main.

**Architecture:** Un *Database Webhook* Supabase appelle, à chaque INSERT dans `proposals`, une Edge Function `notify-proposal` qui envoie un e-mail texte via l'API Resend ; la logique (construction du mail, contrôle de l'appel) est en TypeScript pur, testée sous Vitest, et seul `index.ts` dépend de Deno. Pages CMS (hébergé, gratuit) lit un `.pages.yml` à la racine du dépôt, écrit les fichiers `src/content/issues/AAAA-MM-JJ.json` et les PDF dans `public/pdf/` par des commits sur `main` ; Vercel republie à chaque commit, et le schéma zod existant bloque toute publication invalide.

**Tech Stack:** Supabase Edge Functions (Deno) + Database Webhooks, API REST Resend, Pages CMS (app.pagescms.org), Vitest, paquet `yaml` (dev, pour tester la config).

**Spec:** demande de l'utilisateur du 1er décembre 2026 (« 1. alerte e-mail à chaque proposition ; 2. publier les veilles facilement et que le site se mette à jour ») ; spec V1 `PLAN.md` (tâche 9 « Plus tard : notification e-mail à l'équipe ») ; plan V1 `docs/superpowers/plans/2026-11-23-site-lsn.md` pour le schéma d'un numéro.

## Global Constraints

- Aucun secret dans le dépôt : `RESEND_API_KEY` et `WEBHOOK_SECRET` vivent uniquement dans les secrets Supabase ; l'utilisateur les saisit lui-même.
- Destinataire des alertes : `labsstartupnation@gmail.com` ; expéditeur `LSN <onboarding@resend.dev>` (pas de domaine vérifié).
- Un échec d'envoi d'e-mail ne doit jamais empêcher l'enregistrement d'une proposition (le webhook est asynchrone, après l'INSERT).
- E-mail en **texte brut uniquement** (pas de HTML) : le contenu vient de visiteurs anonymes. Textes de l'e-mail en français.
- La fonction est appelable publiquement (`verify_jwt = false`) : elle refuse tout appel sans l'en-tête `x-webhook-secret` égal à `WEBHOOK_SECRET`.
- Pages CMS doit écrire exactement le format validé par `src/lib/issue-schema.ts` : `settings.content.merge: true`, nom de fichier = date `yyyy-MM-dd`, PDF stockés `public/pdf/` et référencés `/pdf/<fichier>.pdf`.
- Les numéros restent en anglais ; l'interface de Pages CMS (libellés, descriptions) est en français.
- Pas de nouveau service payant (GitHub Actions gratuit pour la tâche 0) : Resend gratuit (3 000 e-mails/mois, 100/jour), Pages CMS hébergé gratuit, Vercel Hobby (déploiements gratuits, 100/jour).

## Review Focus

1. **Resend indisponible ou clé invalide** : la proposition reste enregistrée ; la fonction répond 502 et journalise l'erreur, sans boucle de nouvelles tentatives. → test `handler returns 502 when Resend fails` (tâche 2).
2. **Appel de la fonction par un inconnu** (son URL est publique) : réponse 401, aucun e-mail envoyé. → tests `rejects calls without the secret` et `rejects a wrong secret` (tâche 2).
3. **Contenu de visiteur piégé** (retours à la ligne ou 500 caractères dans le nom, balises HTML, problème de 4 000 caractères) : sujet sur une ligne et ≤ 120 caractères, corps texte complet, balises laissées telles quelles et inoffensives. → tests de la tâche 1.
4. **Pages CMS qui renomme le fichier** (slugification de la date) **ou supprime des clés** : le build échoue et le site garde la version précédente ; la config impose `merge: true` et `filename: '{fields.date}.json'`. → test de config (tâche 3) + essai réel « enregistrer S44 sans rien changer » (tâche 4).
5. **Le schéma d'un numéro évolue plus tard sans que `.pages.yml` suive** : le test compare l'arbre des champs du CMS à celui de `issueSchema` et échoue au moindre écart. → tâche 3.

---

### Task 0: Garder le projet Supabase éveillé

En plan gratuit, Supabase met le projet en pause après ~7 jours sans activité ; le formulaire échoue alors (constaté le 1er décembre 2026). Une tâche GitHub Actions planifiée appelle deux fois par semaine une fonction SQL inoffensive.

**Files:**
- Create: `supabase/migrations/002_keep_alive.sql`, `scripts/keep-alive.mjs`, `.github/workflows/keep-alive.yml`
- Test: `tests/integration/keep-alive-sql.test.ts`, `tests/unit/keep-alive.test.ts`

**Interfaces:**
- Produces:
  - SQL : `public.keep_alive() returns boolean` (`select true`, `stable`, `security invoker`, `set search_path = ''`), `revoke execute … from public`, `grant execute … to anon`. Ne lit aucune table.
  - `pingSupabase(url: string, key: string, fetchFn = fetch): Promise<void>` dans `scripts/keep-alive.mjs` : `POST <url>/rest/v1/rpc/keep_alive` avec `apikey` et `Authorization: Bearer <key>`, corps `{}`, délai 20 s ; lève une `Error` dont le message cite le statut HTTP et rappelle « projet en pause ? Restore project dans le tableau de bord Supabase » si la réponse n'est pas 2xx ou ≠ `true`. Le message ne contient jamais la clé. Exécuté directement, le script lit `PUBLIC_SUPABASE_URL` et `PUBLIC_SUPABASE_ANON_KEY` et sort en code 1 sur erreur (ou si une variable manque).
  - Workflow : `on: schedule: cron '17 6 * * 1,4'` (lundi et jeudi) + `workflow_dispatch` ; Node 24 ; `node scripts/keep-alive.mjs` avec `env` venant des variables de dépôt `vars.PUBLIC_SUPABASE_URL` / `vars.PUBLIC_SUPABASE_ANON_KEY` (clé publique, déjà visible dans le site). Un échec rend la tâche rouge et GitHub prévient par e-mail.

- [ ] **Step 1: Écrire les tests qui échouent**
  - `keep-alive-sql.test.ts` (PGlite, même prélude que `proposals-rls.test.ts`, migrations 001 puis 002) : `anon can call keep_alive` → `select public.keep_alive() as ok` donne `{ ok: true }` en rôle anon ; `anon still cannot read proposals` (lecture refusée ou vide).
  - `keep-alive.test.ts` : `posts to the rpc endpoint with the key` (URL `https://abcd.supabase.co/rest/v1/rpc/keep_alive`, méthode POST, en-têtes `apikey` et `Authorization`) ; `throws with the status when the project is paused` (réponse 540 → message contenant `540` et `Restore`, sans la clé) ; `throws when the body is not true` ; `throws on network error` sans la clé dans le message.
- [ ] **Step 2: Lancer** `npx vitest run tests/unit/keep-alive.test.ts tests/integration/keep-alive-sql.test.ts` → FAIL.
- [ ] **Step 3: Implémenter** la migration, le script, le workflow.
- [ ] **Step 4: Relancer** → PASS ; `npm test` → tout vert.
- [ ] **Step 5: Commit** `feat: keep the Supabase project awake with a twice-weekly ping`

Mise en service (tâche 4) : appliquer `002_keep_alive.sql` dans le *SQL Editor* Supabase, créer les deux variables de dépôt GitHub, lancer le workflow à la main (*Run workflow*) et vérifier qu'il est vert.

---

### Task 1: Construction de l'e-mail d'alerte

**Files:**
- Create: `supabase/functions/notify-proposal/email.ts`
- Test: `tests/unit/notify-email.test.ts`

**Interfaces:**
- Produces:
  - `type ProposalRecord = { id: string; created_at: string; name: string; email: string; organisation: string | null; kind: string; problem: string; first_version: string | null; timing: string; consent: boolean; status: string }`
  - `buildProposalEmail(record: ProposalRecord, dashboardUrl: string): { subject: string; text: string; replyTo: string | null }`
  - `projectRefFromUrl(supabaseUrl: string): string | null` (`https://abcd.supabase.co` → `abcd`)
  - Libellés : `kind` → `app` « Application mobile ou web », `site` « Site web », `tool` « Outil interne », `automation` « Automatisation », `other` « Je ne sais pas encore » ; `timing` → `none` « Pas d'échéance », `month` « D'ici un mois », `quarter` « D'ici trois mois », `fixed` « Date précise ». Valeur inconnue → affichée telle quelle.

- [ ] **Step 1: Écrire les tests qui échouent** (`tests/unit/notify-email.test.ts`)
  - sujet : `buildProposalEmail(rec, url).subject === 'Nouvelle proposition : Ada Lovelace — Application mobile ou web'`
  - corps : contient, chacun sur sa ligne, `Nom : Ada Lovelace`, `E-mail : ada@example.org`, `Organisation : —` (si `null`), `Type : Application mobile ou web`, `Échéance : Pas d'échéance`, `Reçue le : 1 décembre 2026 à 14:05` (heure de Paris pour `created_at = '2026-12-01T13:05:00Z'`), puis les blocs `Problème :` et `Première version :` avec le texte complet, puis `Voir dans Supabase : <dashboardUrl>`
  - `replyTo === 'ada@example.org'` ; e-mail invalide (`'pas-un-mail'`) → `replyTo === null`
  - piégé (Review Focus 3) : nom `'Ada\r\nBcc: x@y.z' + 'a'.repeat(500)` → sujet sans `\r` ni `\n`, longueur ≤ 120 ; problème de 4 000 caractères présent en entier dans `text` ; `<script>` reste littéral dans `text`
  - `projectRefFromUrl('https://cdsdofwpxqrmuujzonbw.supabase.co') === 'cdsdofwpxqrmuujzonbw'` ; `projectRefFromUrl('http://localhost:54321') === null`

- [ ] **Step 2: Lancer** `npx vitest run tests/unit/notify-email.test.ts` → FAIL (module absent).
- [ ] **Step 3: Implémenter** `email.ts` sans aucune API Deno (import sous Node et sous Deno). Date via `Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long', timeStyle: 'short' })`, remplacer la virgule éventuelle par « à ».
- [ ] **Step 4: Relancer** → PASS.
- [ ] **Step 5: Commit** `feat: build the plain-text alert email for new proposals`

---

### Task 2: Fonction `notify-proposal` (contrôle de l'appel + envoi Resend)

**Files:**
- Create: `supabase/functions/notify-proposal/handler.ts`, `supabase/functions/notify-proposal/index.ts`, `supabase/config.toml`
- Modify: `tsconfig.json` (exclure `supabase/functions/**/index.ts`, seul fichier qui utilise `Deno`)
- Test: `tests/unit/notify-handler.test.ts`

**Interfaces:**
- Consumes: `buildProposalEmail`, `projectRefFromUrl`, `ProposalRecord` (tâche 1).
- Produces:
  - `interface NotifyEnv { resendApiKey: string; webhookSecret: string; to: string; from: string; supabaseUrl: string }`
  - `handleWebhook(req: Request, env: NotifyEnv, fetchFn: typeof fetch = fetch): Promise<Response>`
  - Règles : méthode ≠ POST → 405 ; en-tête `x-webhook-secret` absent ou différent → 401 (comparaison à temps constant) ; corps non JSON, `type !== 'INSERT'` ou `table !== 'proposals'` → 400 ; sinon `POST https://api.resend.com/emails` avec `Authorization: Bearer <resendApiKey>`, corps `{ from, to: [to], subject, text, reply_to? }` → 200 si Resend répond 2xx, 502 sinon (avec `console.error` du statut, jamais de la clé).
  - `index.ts` : `Deno.serve((req) => handleWebhook(req, { resendApiKey: Deno.env.get('RESEND_API_KEY') ?? '', webhookSecret: Deno.env.get('WEBHOOK_SECRET') ?? '', to: Deno.env.get('NOTIFY_TO') ?? 'labsstartupnation@gmail.com', from: Deno.env.get('NOTIFY_FROM') ?? 'LSN <onboarding@resend.dev>', supabaseUrl: Deno.env.get('SUPABASE_URL') ?? '' }))`. Si `resendApiKey` ou `webhookSecret` est vide → 500 « not configured » (testé via `handleWebhook`).
  - `supabase/config.toml` : `project_id = "lsn-site"` puis `[functions.notify-proposal]` / `verify_jwt = false`.

- [ ] **Step 1: Écrire les tests qui échouent** (`tests/unit/notify-handler.test.ts`), avec un `fetchFn` factice qui enregistre les appels :
  - `sends one email for an INSERT on proposals` : 200, un seul appel à `https://api.resend.com/emails`, en-tête `Authorization: Bearer re_test`, corps avec `to: ['labsstartupnation@gmail.com']`, `reply_to: 'ada@example.org'`, `subject` commençant par `Nouvelle proposition : `, `text` contenant `https://supabase.com/dashboard/project/abcd/editor`
  - `rejects calls without the secret` → 401, 0 appel ; `rejects a wrong secret` → 401, 0 appel (Review Focus 2)
  - `ignores other events` : `type: 'UPDATE'` → 400, 0 appel ; `table: 'other'` → 400 ; corps `'not json'` → 400 ; `GET` → 405
  - `handler returns 502 when Resend fails` : Resend 403 puis `fetchFn` qui lève → 502 les deux fois, et la clé n'apparaît dans aucun `console.error` (espionner `console.error`) (Review Focus 1)
  - `refuses to run unconfigured` : `resendApiKey: ''` → 500, 0 appel
- [ ] **Step 2: Lancer** `npx vitest run tests/unit/notify-handler.test.ts` → FAIL.
- [ ] **Step 3: Implémenter** `handler.ts`, `index.ts`, `config.toml`, exclusion `tsconfig.json`.
- [ ] **Step 4: Relancer** le test → PASS ; `npx astro check` → 0 erreur ; `npm test` → tout vert.
- [ ] **Step 5: Commit** `feat: notify-proposal edge function sending alerts through Resend`

---

### Task 3: Configuration Pages CMS

**Files:**
- Create: `.pages.yml`
- Test: `tests/unit/pages-cms-config.test.ts`
- Modify: `package.json` (devDependency `yaml`)

**Interfaces:**
- Consumes: `issueSchema` (`src/lib/issue-schema.ts`).
- Produces: `.pages.yml` avec :
  - `media` : une bibliothèque `name: pdf`, `input: public/pdf`, `output: /pdf`, `extensions: [pdf]`.
  - `settings.content.merge: true`.
  - `content` : collection `issues` (`label: Veille tech`, `type: collection`, `path: src/content/issues`, `format: json`, `filename: '{fields.date}.json'`, `view.fields: [date, title]`, tri `date` `desc`) dont les champs reproduisent `issueSchema` clé pour clé : `date` (`date`, `options.format: yyyy-MM-dd`, requis), `week` (`number`, min 1, max 53), `title`, `oneLine` (`text`), `period` (facultatif), `topStories` (objet `list: {min: 1, max: 3}` : `label`, `title`, `text`, `url`), `sections` (objet en liste : `id` select `[market, jobs, ai-tools, dev-tools, paris, rules]`, `title`, `accent` select `[ember, tangerine, sky, salmon]`, `note` facultatif, `articles` objet en liste : `label`, `title`, `text`, `why`, `figure`, `figureLabel`, `url`, `sources` objet `list: {min: 1}` : `name`, `url`), `agenda` (objet en liste : `date`, `title`, `url`, `text`), `concept` (objet : `name`, `whatItIs`, `thinkOfIt`, `seenThisWeek`, `inPractice`), `number` (objet : `value`, `label` facultatif, `text`, `source` objet : `name`, `url`), `terms` (objet en liste : `term`, `definition`), `pdf` (`file`, `options.media: pdf`, facultatif, `description` : « Nommer le fichier AAAA-MM-JJ.pdf, sans espace ni accent, avant de le déposer. » — le schéma n'accepte que `[\w.-]`).
  - Chaque champ `url` : `type: string`, `pattern: { regex: '^https://', message: 'Le lien doit commencer par https://' }`.
  - `sections.default` : les six rubriques (id, titre anglais, accent du numéro 44) avec `articles: []`, pour qu'un nouveau numéro démarre prérempli.
  - Libellés et `description` en français (ex. `date` : « Date du lundi. Elle donne le nom du fichier et l'adresse de la page. »).
  - Collection `projects` (`label: Projets`, `path: src/content/projects`, `format: json`, `filename: '{fields.date}-{fields.name}.json'`) avec les champs de la collection `projects` de `src/content.config.ts`.

- [ ] **Step 1: Écrire les tests qui échouent** (`tests/unit/pages-cms-config.test.ts`) :
  - `fields mirror the issue schema` : un helper `cmsTree(fields)` (nom → sous-arbre ou `true`) appliqué à la collection `issues` est strictement égal à `zodTree(issueSchema)` (parcourt `shape`, déballe `optional`/`array`) (Review Focus 5)
  - `required matches the schema` : un champ est `required: true` ⇔ il n'est pas optionnel dans le schéma
  - `file name and format are safe` : `filename === '{fields.date}.json'`, `format === 'json'`, champ `date` avec `options.format === 'yyyy-MM-dd'`, `settings.content.merge === true` (Review Focus 4)
  - `every url field requires https` : chaque champ nommé `url` a un `pattern.regex` qui accepte `https://a.b` et refuse `http://a.b`
  - `pdf media maps public/pdf to /pdf`, et la description du champ `pdf` contient `AAAA-MM-JJ.pdf` (un nom avec espace, `/pdf/Carrousel S45.pdf`, est refusé par `issueSchema` — vérifié dans le test)
  - `section ids and accents match the schema` : les `values` des selects égalent `['market','jobs','ai-tools','dev-tools','paris','rules']` et `ACCENTS`
  - `default sections parse` : `issueSchema.shape.sections.safeParse(defaultSections).success === true`
- [ ] **Step 2: Lancer** `npx vitest run tests/unit/pages-cms-config.test.ts` → FAIL (fichier absent).
- [ ] **Step 3: Écrire** `.pages.yml` (et `npm i -D yaml`).
- [ ] **Step 4: Relancer** → PASS ; `npm test` → tout vert.
- [ ] **Step 5: Commit** `feat: Pages CMS configuration for Tech Watch issues and projects`

---

### Task 4: Mise en service et documentation (avec l'utilisateur)

**Files:**
- Create: `docs/alertes-propositions.md`
- Modify: `docs/publier-un-numero.md` (Pages CMS devient la méthode principale, le JSON à la main reste en annexe), `README.md` (liens vers les deux docs)

Étapes à faire par l'utilisateur (comptes, secrets) — l'exécutant fournit les commandes exactes et vérifie chaque résultat :

- [ ] **Step 0: Keep-alive** (tâche 0) : exécuter `supabase/migrations/002_keep_alive.sql` dans le *SQL Editor* ; `gh variable set PUBLIC_SUPABASE_URL` et `PUBLIC_SUPABASE_ANON_KEY` sur le dépôt ; *Actions → Keep Supabase awake → Run workflow* → vert.
- [ ] **Step 1: Resend** : compte créé avec `labsstartupnation@gmail.com`, clé API « Sending access ». L'utilisateur garde la clé.
- [ ] **Step 2: Secrets Supabase** (par l'utilisateur) : `RESEND_API_KEY`, `WEBHOOK_SECRET` (chaîne aléatoire générée par `openssl rand -hex 32`), depuis le tableau de bord (*Edge Functions → Secrets*) ou `npx supabase secrets set --project-ref <ref> NOM=valeur`.
- [ ] **Step 3: Déployer la fonction** : `npx supabase login` (utilisateur), puis `npx supabase functions deploy notify-proposal --project-ref <ref>`. Vérifier : `curl -X POST <url-fonction>` sans en-tête → `401`.
- [ ] **Step 4: Webhook** (tableau de bord Supabase → *Database Webhooks*) : table `proposals`, événement `Insert`, type *Supabase Edge Functions* → `notify-proposal`, méthode `POST`, délai 5000 ms, en-tête `x-webhook-secret: <WEBHOOK_SECRET>`.
- [ ] **Step 5: Essai réel** : envoyer une proposition depuis `/fr/propose`. Attendu : la ligne apparaît dans `proposals` **et** un e-mail arrive dans la Gmail en moins d'une minute, avec « Répondre » adressé au proposant (vérifie le nom du champ `reply_to` côté Resend). Supprimer ensuite la ligne de test.
- [ ] **Step 6: Pages CMS** (utilisateur) : sur app.pagescms.org, se connecter avec GitHub (`nzitooo45`), installer l'application GitHub sur l'organisation `Labs-Startup-Nation` (dépôt `lsn-site`), ouvrir la branche `main`.
- [ ] **Step 7: Essai réel sans risque** (Review Focus 4) : ouvrir le numéro du 26 octobre 2026, enregistrer **sans rien modifier**. Attendu : le commit créé ne change aucune valeur (au plus l'indentation ou l'ordre des clés), aucun fichier renommé ; la CI et le déploiement Vercel passent. Sinon : annuler le commit (`git revert`) et corriger `.pages.yml` avant toute publication.
- [ ] **Step 8: Rédiger** `docs/alertes-propositions.md` (ce que fait l'alerte, où sont les secrets, comment la couper, quoi faire si les e-mails n'arrivent plus) et mettre à jour `docs/publier-un-numero.md` (créer un numéro dans Pages CMS : rubriques préremplies, joindre le PDF, enregistrer = publication sous deux minutes ; en cas d'échec, l'onglet *Deployments* de Vercel montre l'erreur de schéma et le site garde la version précédente).
- [ ] **Step 9: Commit** `docs: proposal alerts and publishing with Pages CMS`

---

## Ordre

Tâches 0 → 1 → 2 → 3 en code (0 et 3 sont indépendantes des autres). La tâche 4 demande l'utilisateur (comptes Resend, Supabase CLI, Pages CMS) et se fait en dernier.
