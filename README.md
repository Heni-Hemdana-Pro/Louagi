# Louagi : réservation de places en louage en Tunisie

> « Réservez votre place, pas votre attente. »

Projet académique, ISSAT Sousse, 2026/2027.

**Application en ligne :** https://louagi-backend.onrender.com/

## Présentation

Louagi permet à un passager de choisir à l'avance un trajet et un siège dans un louage. Le chauffeur publie ses départs et suit les réservations.

## Fonctionnalités

**Visiteur**
- Page d'accueil responsive : menu qui réagit au défilement, carrousel de témoignages, formulaire de contact validé côté navigateur et côté serveur.

**Passager**
- Inscription et connexion.
- Choix du départ et de la destination sur une carte (gouvernorat et délégation).
- Liste des départs et plan des sièges, actualisés automatiquement.
- Réservation avec choix du mode de paiement (en ligne ou en station).
- Consultation et annulation de ses réservations.

**Chauffeur**
- Publication d'un trajet (carte, date, heure, prix, nombre de places, note).
- Tableau de bord des places réservées, sans le nom des passagers.
- Suppression d'un trajet jusqu'à 12 h avant le départ, avec calcul d'un remboursement de 30 %.

## Technologies

| Partie | Outils |
|---|---|
| Interface | HTML5, CSS3, JavaScript sans framework |
| Cartes | Leaflet 1.9.4, OpenStreetMap |
| Serveur | PHP 8.2, Apache, PDO |
| Base de données | PostgreSQL (Neon en ligne) |
| Déploiement | Docker sur Render |

## Architecture

Architecture web à trois niveaux : le navigateur affiche les pages et appelle des scripts PHP, qui répondent en JSON et accèdent à PostgreSQL.

```mermaid
flowchart LR
  N["Navigateur<br/>HTML, CSS, JS"] -->|"HTTPS, JSON"| A["Render<br/>Apache + PHP"]
  A -->|"SQL sur TLS"| B[("Neon<br/>PostgreSQL")]
  A --> M["API des municipalités"]
  N --> O["OpenStreetMap"]
```

```text
├── index.html          Page d'accueil
├── pages/              Connexion, inscription, réservation, chauffeur, mentions légales
├── js/                 Logique côté navigateur (config-api.js : URL du serveur et jeton CSRF)
├── php/                API (init.php : CORS, sessions, CSRF ; config.php : base de données)
├── db/louagi.sql       Schéma de la base
├── images/
├── style.css, pages.css, map.css
└── Dockerfile
```

## Lancer le projet en local

Prérequis : PHP 8 avec l'extension `pdo_pgsql`, et PostgreSQL.

1. Cloner le dépôt.
   ```bash
   git clone https://github.com/Heni-Hemdana-Pro/Louagi.git
   cd Louagi
   ```
2. Créer la base et importer le schéma.
   ```bash
   createdb -U postgres louagi_db
   psql -U postgres -d louagi_db -f db/louagi.sql
   ```
3. Créer un fichier `.env` à la racine (il n'est pas versionné).
   ```ini
   DB_HOST=localhost
   DB_PORT=5432
   DB_NAME=louagi_db
   DB_USER=postgres
   DB_PASS=votre_mot_de_passe
   ```
4. Démarrer le serveur, puis ouvrir http://localhost:8000.
   ```bash
   php -S localhost:8000
   ```

Ouvrir `index.html` directement depuis l'explorateur de fichiers ne suffit pas : les scripts PHP ont besoin d'un serveur.

## Déploiement

Render construit l'image à partir du `Dockerfile`. Variables d'environnement :

| Variable | Rôle |
|---|---|
| `DATABASE_URL` | Chaîne de connexion PostgreSQL (Neon) |
| `FRONTEND_URL` | Facultatif : adresse d'un frontend hébergé ailleurs |

Le schéma `db/louagi.sql` doit être importé une fois dans la base en ligne. Si le serveur change d'adresse, modifier `window.LOUAGI_BACKEND_URL` dans `js/config-api.js`.

## Sécurité

- Mots de passe hachés avec `password_hash`.
- Requêtes SQL préparées.
- Identifiant de session régénéré à la connexion.
- Jeton CSRF sur les requêtes qui modifient des données.
- Origines autorisées limitées (CORS).
- Réservation dans une transaction, pour éviter la double réservation d'un siège.

## Limites connues

- Le paiement en ligne est simulé : aucun montant n'est débité.
- Les dates passées ne sont pas encore refusées.
- Le nombre de places par passager n'est pas limité.
- Le nombre de tentatives de connexion n'est pas limité.
- Les pénalités d'annulation tardive et la règle de présence de 15 à 20 minutes sont affichées, mais pas appliquées par le serveur.
- Les chiffres et témoignages de la page d'accueil sont fictifs.

## Cadre académique

Projet réalisé à des fins d'apprentissage à l'ISSAT Sousse.