# Déploiement du frontend TABILO (Vercel)

Dépôt : `tabilo-web`. L'API est dans le dépôt `tabilo-back` (déployée sur Render, voir son `DEPLOIEMENT_GRATUIT.md`).

## Créer le projet
1. Vercel → **Add New → Project** → dépôt `tabilo-web`, racine du dépôt. `vercel.json` fixe Next.js, pnpm et la région Francfort.
2. Variables d'environnement (Production) :

| Variable | Valeur |
|---|---|
| `NEXT_PUBLIC_API_URL` | `https://<projet>.vercel.app` — l'adresse du frontend lui-même |
| `API_PROXY_TARGET` | `https://tabilo-api.onrender.com` |
| `NEXT_PUBLIC_REALTIME_URL` | `https://tabilo-api.onrender.com` |
| `API_RELAY_SECRET` | la même valeur que sur Render (`openssl rand -hex 32`) ; sans elle, tous les visiteurs partagent les limites par adresse IP, dont 5 inscriptions par heure |
| `NEXT_PUBLIC_SITE_URL` | l'adresse définitive (`https://…`), **seulement** quand le nom de domaine est fixé : elle autorise les moteurs de recherche à indexer les pages publiques (spec 066, R13) |
| `ENABLE_EXPERIMENTAL_COREPACK` | `1` — Vercel installe alors pnpm à la version de `packageManager` (12.3.4) ; sans elle, Vercel choisit sa propre version, qui risque de refuser le format de `pnpm-lock.yaml` écrit par pnpm 12 |

3. Déployer, puis reporter l'adresse finale dans `CORS_ORIGINS` et `PUBLIC_WEB_URL` côté Render.

## Prix de la page d'accueil
La page d'accueil garde les formules une minute et les relit à la visite suivante. Sans visite, un changement de prix attendrait
la suivante : créer sur cron-job.org une tâche `GET https://<projet>.vercel.app/` toutes les 3 minutes (spec 066, R5).
Si l'API est arrêtée pendant un déploiement, la page propose WhatsApp à la place des prix, puis les affiche dès son retour.

## Pourquoi ce relais
Les appels `/api/*` passent par Vercel vers Render : la page et l'API sont sur le même site, le cookie de
rafraîchissement (`SameSite=Strict`) est envoyé. Les WebSockets vont directement sur Render (Vercel ne les relaie pas).

Les variables `NEXT_PUBLIC_*` sont figées au build : après un changement, redéployer.
