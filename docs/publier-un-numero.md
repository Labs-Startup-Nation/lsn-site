# Publier un numéro de la Tech Watch

> Normalement, la routine du lundi propose le numéro toute seule ([routine-veille.md](routine-veille.md)). Cette page sert à saisir un numéro à la main ou à corriger un numéro déjà publié.

Depuis un formulaire web : **Pages CMS**. Compter 10 minutes une fois le numéro rédigé. Il n'y a ni code, ni Git, ni installation.

## 1. Ouvrir Pages CMS

1. Aller sur [app.pagescms.org](https://app.pagescms.org) et se connecter avec GitHub.
2. Choisir le dépôt **Labs-Startup-Nation / lsn-site**, branche **main**.
3. Dans le menu de gauche, ouvrir **Veille tech**.

Pour publier, il faut être membre de l'organisation GitHub *Labs-Startup-Nation* avec un accès en écriture au dépôt. Pour ajouter un rédacteur, il suffit de l'inviter dans l'organisation.

## 2. Créer le numéro

Cliquer sur **Ajouter**, puis remplir le formulaire :

- **Date** : la date **du lundi**. Elle donne le nom du fichier et l'adresse de la page. Ne plus la changer après publication.
- **Numéro de semaine** : la semaine ISO (de 1 à 53).
- **À la une** : de 1 à 3 sujets.
- **Rubriques** : les six rubriques sont préremplies ; il suffit d'y ajouter les articles. Une rubrique sans article n'apparaît pas sur le site. Il en va de même pour un agenda ou un lexique vides.
- Tous les liens commencent par `https://`. Le formulaire refuse les autres.
- Le numéro reste **en anglais**. La version française du site affiche « Ce numéro est rédigé en anglais. »
- **PDF du carrousel** (facultatif) : renommer d'abord le fichier `AAAA-MM-JJ.pdf` (par exemple `2026-11-02.pdf`), sans espace ni accent, puis le déposer.

Pour gagner du temps, demander à Claude de produire la veille « au format du schéma de `src/lib/issue-schema.ts` », puis copier chaque champ.

## 3. Enregistrer = publier

**Enregistrer publie directement** : Pages CMS crée le fichier `src/content/issues/AAAA-MM-JJ.json` sur `main`, et Vercel reconstruit le site. Le numéro est en ligne **en une à deux minutes**. L'accueil affiche automatiquement les top stories et le chiffre de la semaine du nouveau numéro.

Il n'y a pas d'aperçu avant publication. En revanche, **un numéro invalide n'est jamais publié** :

- Le site vérifie chaque numéro avant de se construire. En cas d'erreur, le déploiement échoue et **le site en ligne garde la version précédente**.
- Pour voir l'erreur, aller sur Vercel, ouvrir le projet *lsn-site*, puis l'onglet **Deployments** et le dernier déploiement en rouge. Exemple de message :

  ```
  [InvalidContentEntryDataError] issues → 2026-11-02 data does not match collection schema.
    topStories.0.url: Must be an https:// URL
  ```

  Lecture : le lien de la **première** top story (`topStories.0`, on compte à partir de 0) ne commence pas par `https://`. Il suffit de corriger le champ dans Pages CMS et d'enregistrer à nouveau.
- Chaque enregistrement est un commit sur GitHub : on peut toujours revenir à une version précédente.

## 4. Poster sur LinkedIn

Poster le carrousel et le résumé de la semaine, avec le lien :

```
https://lsn-site-theta.vercel.app/en/tech-watch/AAAA-MM-JJ
```

L'aperçu LinkedIn (titre, image) se règle tout seul. En cas de doute, le vérifier avec le *Post Inspector* de LinkedIn.

---

## Annexe : publier sans Pages CMS

Un numéro est un simple fichier JSON, `src/content/issues/AAAA-MM-JJ.json`. On peut le créer à la main :

- partir du numéro précédent et remplacer le contenu ;
- le champ `date` doit être **exactement** le nom du fichier ;
- le PDF va dans `public/pdf/AAAA-MM-JJ.pdf`, référencé par `"pdf": "/pdf/AAAA-MM-JJ.pdf"`.

`npm run build` vérifie le numéro en local. Ensuite, ouvrir une pull request : les tests se lancent tout seuls, et Vercel publie une prévisualisation avant la fusion.
