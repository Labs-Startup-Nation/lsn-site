# Alertes des propositions de projet

Chaque proposition envoyée depuis `/propose` est enregistrée dans Supabase (table `proposals`). Une alerte e-mail part aussitôt vers **labsstartupnation@gmail.com**.

## Ce qui se passe

1. Le visiteur envoie le formulaire, et la ligne est créée dans `proposals`.
2. Un **Database Webhook** Supabase (*Database → Webhooks*, nommé `notify-proposal`) appelle l'Edge Function `notify-proposal` avec l'en-tête secret `x-webhook-secret`.
3. La fonction envoie un e-mail en texte brut par **Resend**, expéditeur `onboarding@resend.dev`. L'e-mail contient le nom, l'adresse, le type, l'échéance, le problème, la première version et un lien vers la table.
4. **« Répondre »** écrit directement à la personne qui a fait la proposition.

L'e-mail part **après** l'enregistrement. Si Resend est en panne, la proposition est quand même enregistrée : seule l'alerte manque. Il faut donc aller regarder la table de temps en temps.

## Où sont les réglages

| Réglage | Où |
|---|---|
| Code de la fonction | `supabase/functions/notify-proposal/` (`email.ts` pour le texte, `handler.ts` pour les contrôles et l'envoi) |
| `RESEND_API_KEY` | Supabase, *Edge Functions → Secrets* (la clé se crée sur resend.com, *API Keys*) |
| `WEBHOOK_SECRET` | Supabase, *Edge Functions → Secrets* **et** l'en-tête du webhook. Les deux valeurs doivent être identiques. |
| `NOTIFY_TO` (facultatif) | Supabase, *Edge Functions → Secrets*, pour changer de destinataire (`labsstartupnation@gmail.com` par défaut) |
| Webhook | Supabase, *Database → Webhooks* (délai d'attente réglé sur **5000 ms**, le maximum, sinon le premier appel peut expirer alors que l'e-mail part quand même) |

Aucun de ces secrets n'est dans le dépôt.

## Modifier la fonction

```bash
npx supabase login
npx supabase functions deploy notify-proposal --project-ref cdsdofwpxqrmuujzonbw
```

## Couper les alertes

Désactiver ou supprimer le webhook dans *Database → Webhooks*. Le formulaire continue de fonctionner.

## Les e-mails n'arrivent plus

1. **Regarder les spams** de la boîte Gmail. Marquer l'e-mail comme « non spam » une fois suffit en général.
2. **Consulter les journaux de la fonction** : Supabase, *Edge Functions → notify-proposal → Logs*.
   - `401` : le secret du webhook ne correspond pas à `WEBHOOK_SECRET`.
   - `500 Not configured` : il manque un secret.
   - `502` avec `Resend answered HTTP 4xx` : la clé Resend est invalide ou a été révoquée. Le tableau de bord de Resend (*Logs*) donne le détail.
3. **Vérifier que le projet n'est pas en pause** : voir ci-dessous.

## Projet Supabase en pause

En plan gratuit, Supabase met le projet **en pause après environ 7 jours sans activité**. Le formulaire échoue alors.

Pour l'éviter, la tâche GitHub **Keep Supabase awake** (`.github/workflows/keep-alive.yml`) appelle la fonction SQL `keep_alive()` chaque lundi et chaque jeudi.

- Elle utilise les variables du dépôt `PUBLIC_SUPABASE_URL` et `PUBLIC_SUPABASE_ANON_KEY` (GitHub, *Settings → Secrets and variables → Actions → Variables*). La clé est publique : elle figure déjà dans le site.
- **Si la tâche passe au rouge**, GitHub envoie un e-mail. Ouvrir alors le tableau de bord Supabase et cliquer sur **Restore project**.
- GitHub suspend les tâches planifiées d'un dépôt qui reste 60 jours sans commit. Les publications de la Tech Watch suffisent à l'éviter, mais pas forcément pendant les vacances d'été. GitHub prévient par e-mail avant de suspendre la tâche : il suffit alors de la réactiver depuis l'onglet *Actions*.
