# Publier la veille depuis la routine du lundi

La routine cloud « Weekly tech watch – Labs Startup Nation » prépare chaque lundi la page web, le carrousel et le post LinkedIn. Sa dernière étape propose le même numéro au site, dans une *pull request* (demande de modification) sur ce dépôt.

**Côté équipe :**
1. Ouvrir la pull request « Tech watch · week of … » sur GitHub.
2. Relire l'aperçu Vercel dont le lien est dans la pull request.
3. Cliquer sur **Merge** : le numéro est en ligne 1 à 2 minutes plus tard.

Pour corriger un numéro avant ou après la publication, ouvrir ce numéro dans Pages CMS (voir [publier-un-numero.md](publier-un-numero.md)).

Le reste de ce document s'adresse à la routine.

---

## Instructions for the routine

The site issue is the **same issue as the web page artifact, word for word**. Every title, text, figure, caption, link and source on the web page appears here unchanged, and nothing appears here that is not on the web page.

### File

Write `src/content/issues/<date>.json`, where `<date>` is the Monday of the issue (`YYYY-MM-DD`, the same date as « week of … »). Use `src/content/issues/2026-10-26.json` as the model for shape and tone. Use only the keys listed below: Pages CMS hides any other key, and the tests reject it.

| JSON key | Web page element |
|---|---|
| `date` | Monday of the week, `YYYY-MM-DD` |
| `week` | ISO week number (the « Issue · week N » label) |
| `title` | A headline of the issue in sentence case, built from the top stories (e.g. « Copilot becomes an agent hub, Anthropic files for its IPO ») |
| `oneLine` | « The week in one line » |
| `period` | « News from <first day> to <last day> <month year> · updated <publication date> » |
| `topStories[]` (1 to 3) | the three Top stories: `label` (rubric only, e.g. « Market »), `title`, `text`, `url` (main source link) |
| `sections[]` | the six rubrics, always in this order, with exactly these values, even when a rubric has no item (`"articles": []`) |
| `sections[].articles[]` | each card: `label` (« Market · US · 10 November »), `title`, `text` (the summary), `why` (the « Why it matters » text, without the prefix), `figure`, `figureLabel` (its caption), `url` (the « Read the story » link), `sources[]` (`name` + `url` for every source link) |
| `sections[].note` | the vibe-coding line, in the `ai-tools` section only; leave it out otherwise |
| `agenda[]` | Coming up: `date` (short, e.g. « 5 Nov. » or « 9–12 Nov. »), `title`, `url`, `text` |
| `concept` | Tech concept: `name`, `whatItIs`, `thinkOfIt`, `seenThisWeek`, `inPractice` |
| `number` | Number of the week: `value`, `text`, `label` (optional caption), `source` (`name` + `url`) |
| `terms[]` | Tech terms: `term`, `definition` |
| `pdf` | `/pdf/<date>.pdf`, only when the carousel PDF is available; otherwise leave the key out |

The six sections, in order:

```json
{ "id": "market",    "title": "Market & money",        "accent": "ember" }
{ "id": "jobs",      "title": "Jobs & careers",        "accent": "tangerine" }
{ "id": "ai-tools",  "title": "AI & tools to try",     "accent": "sky" }
{ "id": "dev-tools", "title": "Dev tools & stack",     "accent": "ember" }
{ "id": "paris",     "title": "Paris & Île-de-France", "accent": "salmon" }
{ "id": "rules",     "title": "Rules & society",       "accent": "tangerine" }
```

Every URL starts with `https://`. Keep typographic apostrophes and dashes as on the web page.

### Carousel

When the carousel PDF is available (a PDF file published with the web page artifact), copy it to `public/pdf/<date>.pdf` and set `pdf`. Without it, leave `pdf` out: the page simply has no download button.

### Checks (all must pass before opening the pull request)

```bash
npm ci
npx vitest run tests/unit/cms-fit.test.ts tests/unit/issue-schema.test.ts tests/unit/issues.test.ts
npm run build
```

`cms-fit.test.ts` checks the file against the site schema and the Pages CMS form, and checks that `week` matches `date`. `npm run build` fails if the PDF is missing or the file name does not match the date. Fix the JSON and rerun until all pass. Never edit any other file of the repository.

### Pull request

- Branch: `claude/tech-watch-<date>`, from `main`, with only the files above.
- Commit message: `content: tech watch week of <date>`.
- Pull request into `main`, titled `Tech watch · week of <date>`. Its description lists the number of items per rubric and the link to the web page artifact. **Never merge it**: the team reviews and merges it.
- If a file for that date already exists on `main`, do not overwrite it: stop and say so in the final message.
