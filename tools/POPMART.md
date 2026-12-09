# Veille POP MART

Chaque lundi matin, une tâche GitHub regarde les produits Hirono de popmart.com et prépare le tri dans **l'onglet Catalogue de la page admin**. Le site n'est jamais modifié automatiquement : c'est toi qui valides, puis une commande ajoute les figurines au catalogue.

```
popmart.com ──(lundi, tâche GitHub)──▶ tools/popmart-sync.mjs ──▶ Firestore admin_private/popmart
                                                                         │
                     admin.html, onglet Catalogue ◀──────────────────────┘
                     (à trier, noms différents, validation) ──▶ admin_private/popmart_review
                                                                         │
                     « Télécharger le fichier pour le catalogue »  ──────┘
                                         │
              node tools/popmart-apply.mjs fichier.json --write ──▶ data.js
```

## Installation (une seule fois)

1. **Règle Firestore.** Dans la console Firebase, ouvre Firestore → Règles. Ajoute ce bloc à côté des autres `match`, puis clique sur Publier :
   ```
   match /admin_private/{docId} {
     allow read, write: if request.auth != null && request.auth.uid == "OL3t9jEDaDO1uZwNrrcvi26DZ1x1";
   }
   ```
2. **Clé du compte de service.** Dans la console Firebase, va dans ⚙️ Paramètres du projet → Comptes de service, puis clique sur **Générer une nouvelle clé privée**. Un fichier JSON se télécharge.
3. **Secret GitHub.** Sur github.com/HRNtrack/app, va dans Settings → Secrets and variables → Actions, puis **New repository secret** :
   - Name : `FIREBASE_SERVICE_ACCOUNT`
   - Secret : tout le contenu du fichier JSON (copier-coller).

   Ensuite, **supprime le fichier JSON de ton ordinateur**. Ne le mets jamais dans le dossier du site : cette clé donne tous les droits sur la base.
4. **Premier essai.** Sur GitHub, va dans Actions → « Veille POP MART », puis **Run workflow**. Après environ 1 minute, l'onglet Catalogue de l'admin se remplit.

## Ce que fait la veille (tools/popmart-sync.mjs)

- Elle lit robots.txt et s'arrête si les pages utilisées deviennent interdites.
- Elle lit la page 1 de `/us/collection/hirono` (environ 60 produits).
- Elle relie automatiquement les titres à nos séries quand c'est sûr (« … Series Figures », « … Fridge Magnet Blind Box »…). Le reste passe dans **À trier**.
- Elle ouvre au plus 4 fiches de produits à trier par semaine (les plus récents d'abord) pour lire leurs figurines : nom, secrète, photo.
- Elle vérifie aussi **une série connue par semaine**, à tour de rôle, et la compare à data.js : noms différents (ex. « Digital Blind » / « Digital Bind »), statut secret, figurines absentes d'un côté ou de l'autre.
- Elle fait au plus 7 requêtes, avec 2 s entre chacune et le User-Agent `HRNtrack-veille/1.0`. Sur un 403, un 429 ou un captcha, elle s'arrête et garde les résultats de la semaine précédente. L'erreur s'affiche dans l'onglet.

Essais sans réseau ni Firestore : `node tools/popmart-sync.mjs --offline tools/popmart-test/raw`. Le résultat va dans `tools/popmart-local/state.json`.

## Trier dans l'admin (onglet Catalogue)

- **Ajouter au catalogue…** : choisis **Dans une série existante** (ex. une spéciale ou un 200 % à ranger dans « Special 200% » : le préfixe des ID est repris de la série, et les figurines déjà présentes sont décochées) ou **Nouvelle série** (nom + préfixe proposé). Coche les figurines à garder, corrige les noms, la case secrète. Puis **Valider**.
- **Déjà tout au catalogue** : rien à ajouter, toutes ses figurines y sont déjà. Choisis leur série : le produit sort de la liste, et ses noms seront comparés aux nôtres les semaines suivantes.
- **Ignorer** : vêtements, coffrets, objets qu'on ne suit pas. Le produit ne réapparaît plus.
- **Différences de noms** : « Faute chez nous » (le nom sera corrigé dans data.js) ou « C'est voulu ».
- Tout se rattrape dans « Déjà au catalogue ou ignorés » → remettre à trier.

## Ajouter au catalogue

1. Admin → Catalogue → **Télécharger le fichier pour le catalogue** (`popmart-valides-AAAA-MM-JJ.json`).
2. `node tools/popmart-apply.mjs popmart-valides-AAAA-MM-JJ.json` affiche ce qui va changer. Ajoute `--write` pour écrire data.js. Les ID sont créés tout seuls (ex. CASA-DRA), et les « fautes chez nous » sont renommées.
3. Suis la fin de la procédure « Ajouter des figurines » : photos WebP dans `image/`, badge de série, NEW_SECTIONS, `?v=` de data.js, `node tools/build-figures.mjs`, journal, push.
4. Admin → Catalogue → **Marquer comme ajoutées**.

Les photos POP MART servent seulement de référence dans l'admin. Elles ont un décor et appartiennent à POP MART : ne pas les mettre dans `image/`.
