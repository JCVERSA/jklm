# BombParty Live — Documentation complète

Documentation opérationnelle en français : installation, gestionnaire `bb`,
API REST, WebSocket, salons bot, crons, tunnel Cloudflare, anti-OOM,
dépannage. (La version anglaise courte est dans le [`README.md`](README.md).)

---

## 1. Vue d'ensemble

- **App** : jeu BombParty multijoueur (Express + WebSocket, client React/Vite).
  Le serveur écoute sur `0.0.0.0` au port défini par `PORT` (défaut `3000`).
- **Déploiement** : VPS + Cloudflare Tunnel → HTTPS instantané, aucun port ouvert.
- **Adresse publique** : `https://bp.mco.indevs.in`
- **Gestionnaire** : commande `bb` (= `manage.sh`) — start/stop/status/update/watchdog/swap/env/doctor.
- **Branche vivante** : `arena/ca2819fd-jklm` (c'est elle que l'installeur clone et que `bb update` pull).

Arborescence utile :

| Fichier | Rôle |
|---|---|
| `server.ts` | Serveur HTTP + WebSocket, routes REST |
| `src/server/gameEngine.ts` | Logique de jeu, salons, bots |
| `manage.sh` | Le gestionnaire (commande `bb`) |
| `scripts/install.sh` | Installateur one-line |
| `.env` | Configuration (créé depuis `.env.example`) |

---

## 2. Installation

### One-liner (VPS Debian/Ubuntu)

```bash
curl -fsSL https://raw.githubusercontent.com/JCVERSA/jklm/arena/ca2819fd-jklm/scripts/install.sh | sh
```

Ce que fait l'installeur :

1. Vérifie Linux + Node ≥ 20.19 / ≥ 22.12 (installe Node 22 LTS via NodeSource si root).
2. Clone `JCVERSA/jklm` branche `arena/ca2819fd-jklm` dans `/root/jklm`
   (ou fast-forward si le clone existe déjà ; ré-exécutable sans danger).
3. `npm install --legacy-peer-deps` puis build de production (`dist/`).
4. Crée `.env` depuis `.env.example` (n'écrase jamais un `.env` existant).
5. Installe la commande `bb` (`/usr/local/bin/bb` en root, `~/.local/bin/bb` sinon).
   Si un ancien lien `bombparty` pointe vers ce checkout, il est retiré (renommé en `bb`).
6. **Ne démarre pas** le serveur.

Options : `--dir /chemin` (dossier d'installation), variable `JKLM_BRANCH` (autre branche).

### Après l'installation

```bash
bb env set APP_URL https://bp.mco.indevs.in   # URL publique pour les liens d'invitation
bb start
bb status
```

Puis pointer le tunnel Cloudflare sur `http://localhost:3000` (voir §8).

---

## 3. Le gestionnaire `bb`

Toutes les commandes existent aussi en invoquant `./manage.sh <cmd>` directement
(l'aide affiche alors `manage.sh` au lieu de `bb`).

| Commande | Effet |
|---|---|
| `bb start` | Démarre le serveur en production (détaché, log `bombparty.log`), attend le health OK, applique les caps anti-OOM |
| `bb stop` | Arrête (SIGTERM sur le shim tsx **et** le process node réel, SIGKILL après 10 s max) |
| `bb restart` | stop + start |
| `bb status` | État : PID, port, health, `APP_URL`, dossier, log |
| `bb logs [-f]` | 100 dernières lignes du log (`-f` : suivre) |
| `bb update` | `git pull --ff-only` + npm install (heap plafonné) + build + restart |
| `bb watchdog` | Tâche cron : redémarre le serveur **seulement s'il est down** |
| `bb watchdog install` | Installe l'entrée cron (`* * * * * … manage.sh watchdog`) |
| `bb swap` | Crée un swap d'urgence 512 MB (root, VPS — voir §7) |
| `bb env list` | Liste le `.env` (secrets masqués) |
| `bb env set KEY VALUE` | Ex. `bb env set APP_URL https://bp.mco.indevs.in` |
| `bb env get KEY` | Affiche une valeur |
| `bb env unset KEY` | Supprime une variable |
| `bb doctor` | Diagnostic : Node, deps, build, `.env`, health, mémoire, caps anti-OOM |
| `bb version` | Version + commit git |
| `bb help` | Aide complète |

Détails importants :

- **Un seul checkout par dossier** : la détection des processus se fait par
  répertoire de travail (`/proc/<pid>/cwd`) — deux installations sur la même
  machine ne se killent pas entre elles.
- **`bb update` tolère les fichiers non suivis** (`.env`, logs, pid,
  `package-lock.json`) ; il ne bloque que si un fichier **suivi** est modifié.
- **Verrou d'update** : le watchdog/cron ne peut pas redémarrer pendant un update.
- **PID exact** : le pid-file contient le vrai process serveur (le sous-shell
  de lancement `exec` dans tsx — aucun process bash résiduel qui pourrait
  bloquer cron/SSH).

---

## 4. Variables d'environnement (`.env`)

| Variable | Défaut | Description |
|---|---|---|
| `PORT` | `3000` | Port d'écoute (`0.0.0.0`). Cible du tunnel/proxy. |
| `APP_URL` | *(vide)* | URL publique, ex. `https://bp.mco.indevs.in`. Sert à construire les liens d'invitation (`/api/config` → `{appUrl}`). Vide = origin du navigateur. |
| `HOST_HEADER_GUARD` | `0` | `1` = rejeter les requêtes dont le Host ≠ `APP_URL` (protection DNS-rebinding). Opt-in : mal configuré, ça ne verrouille pas l'app. |
| `GEMINI_API_KEY` | *(vide)* | Optionnel, fonctionnalités IA. |

Modifier sans éditer le fichier : `bb env set KEY VALUE` puis `bb restart`.

---

## 5. API REST

Base : `https://bp.mco.indevs.in` (local : `http://127.0.0.1:3000`).
Toutes les réponses sont en JSON. Pas d'authentification.

### 5.1 `GET /api/config`

```json
{ "appUrl": "https://bp.mco.indevs.in" }
```

Pratique pour construire les liens d'invitation côté client/externe.

### 5.2 `GET /api/health`

```json
{ "ok": true,
  "dictionaries": { "en": 275155, "fr": 323685, "es": 635259 },
  "dictionaryDetails": { "en": { "words": 275155, "prompts": { "easy": 701, "medium": 1705, "hard": 2045 } }, … } }
```

Utilisé par `bb start`/`bb status`/`bb doctor` et le watchdog.

### 5.3 `GET /api/rooms` — liste publique

```json
{ "rooms": [ { "code": "BOTS", "name": "Bot Arena", "language": "fr",
               "phase": "LOBBY", "gameMode": "classic", "fuseRange": "normal",
               "bannedLetters": [], "playerCount": 7, "seatedCount": 7,
               "maxSeats": 16, "hostName": "Host" } ],
  "stats": { "totalPlayers": 0, "publicRoomsCount": 0, "privateRoomsCount": 0 } }
```

- Trié par `playerCount` décroissant.
- Les salons bot (§6) restent listés même avec 0 humain connecté ;
  leur `playerCount` compte les bots assis.
- Les salons privés et les salons ordinaires sans humain n'apparaissent pas.

### 5.4 `GET /api/rooms/:code/exists`

```json
{ "exists": true, "code": "BOTS" }
```

### 5.5 `POST /api/rooms` — créer un salon

Corps JSON **entièrement optionnel** :

| Champ | Valeurs | Défaut |
|---|---|---|
| `name` | texte (max 18 chars gardés) | `"FR BombParty"` selon la langue |
| `language` | `en` `fr` `es` | `en` |
| `visibility` | `public` `private` | `public` |
| `bots` | nombre de CPU à installer (0–`maxPlayers`) | `0` |
| `botDifficulty` | `easy` `medium` `hard` | `medium` |
| `code` | code voulu, exactement 4 caractères `[A-Z0-9]` | aléatoire |
| `rules` | objet partiel, voir plus bas | défauts du jeu |

**`rules`** (bornes serveur) : `startingLives` 1–10 (déf. 2), `maxLives` 1–10 (déf. 3),
`minTurnSeconds` 1–15 (déf. 5), `maxPromptAge` 1–10 (déf. 2), `maxPlayers` 2–16 (déf. 16),
`fuseRange` `normal|fast|chaotic`, `gameMode` `classic|sudden_death|teams`,
`promptDifficulty` `easy|medium|hard`, `bannedLetters` (max 4 lettres),
`powerUpsEnabled`, `customWords`, `bannedWords`, `alphabetBonusEnabled`, `bonusAlphabet`.

**Réponse : `201`**

```json
{ "code": "BOTS" }
```

ou, si le salon existait déjà (voir idempotence) :

```json
{ "code": "BOTS", "reused": true }
```

**Idempotence via `code`** : si un salon avec ce code existe, il est renvoyé
tel quel (aucun doublon). Un code invalide (longueur ≠ 4 ou caractères
interdits) est ignoré silencieusement → code aléatoire. Le charset des codes
aléatoires exclut O/I/0/1 pour éviter les confusions ; un code **choisi** peut
utiliser tout l'alphabet.

**Exemples**

```bash
# Salon public avec 7 bots difficiles, code fixe BOTS
curl -X POST https://bp.mco.indevs.in/api/rooms \
  -H "Content-Type: application/json" \
  -d '{"name":"Bot Arena","language":"fr","visibility":"public","bots":7,"botDifficulty":"hard","code":"BOTS"}'

# Minimal : tout par défaut
curl -X POST https://bp.mco.indevs.in/api/rooms -H "Content-Type: application/json" -d '{}'

# Privé, règles custom
curl -X POST https://bp.mco.indevs.in/api/rooms \
  -H "Content-Type: application/json" \
  -d '{"name":"Tournoi","language":"fr","visibility":"private","rules":{"startingLives":3,"maxPlayers":8,"promptDifficulty":"hard","fuseRange":"fast","gameMode":"sudden_death"}}'
```

**Rejoindre** : `https://bp.mco.indevs.in/?room=CODE` (le client auto-rejoint).

### 5.6 `GET /api/dictionary/check` — chercher des mots

Params : `lang` (`en|fr|es`, déf. `en`), `q` préfixe (max 32), `limit` 1–48 (déf. 24),
`banned` lettres interdites séparées par `,` (max 4, ex. `banned=E,A`).

```bash
curl "https://bp.mco.indevs.in/api/dictionary/check?lang=fr&q=bom&limit=5"
```

### 5.7 `GET /api/dictionary/prompt` — générer une consigne

Params : `lang`, `diff` (`easy|medium|hard`), `prev` (consigne précédente, éviter répétition),
`banned` (max 4 lettres). Réponse : `{ language, difficulty, prompt, wordCount, sampleWords }`.

```bash
curl "https://bp.mco.indevs.in/api/dictionary/prompt?lang=fr&diff=hard&banned=E"
```

### 5.8 WebSocket `/ws` (protocole de jeu)

Même port que le HTTP, chemin `/ws`. Après `room:join`, le serveur pousse des
`room:state` (snapshot complet) après chaque changement.

Messages client (JSON `{type, …}`) :

| Type | Charge |
|---|---|
| `room:join` | `{code, player:{name, avatarId, color}}` |
| `room:leave` | — |
| `room:updateProfile` | `{name, avatarId, color}` |
| `seat:toggle` | `{seated}` |
| `team:set` | `{team}` |
| `bot:add` / `bot:remove` | `{difficulty}` / `{botId}` (hôte) |
| `host:kick` / `host:transfer` | `{targetId}` (hôte) |
| `vote:mode` | `{mode}` |
| `rules:update` | `{rules?, language?, visibility?, name?}` (hôte) |
| `game:start` / `game:reset` | — (hôte) |
| `turn:typing` | `{text}` |
| `turn:submit` | `{word}` |
| `chat:send` | `{text}` |
| `reaction:send` | `{emoji}` |

Événements serveur principaux : `room:state`, `room:error`, `player:typing`,
`word:accepted`, `word:rejected`, `bomb:exploded`, `fuse:urgency`, messages de chat,
podium/fin de partie.

---

## 6. Salons bot (créés par l'API)

Comportement spécifique quand `bots > 0` au POST :

- **Listés même sans humain** (dans `GET /api/rooms`, `playerCount` = bots assis).
- **Pas de démarrage fantôme** : les bots sont assis en LOBBY ; la partie
  démarre au **premier humain qui rejoint** (compte à rebours 10 s, comme un
  lobby normal ≥ 2 joueurs assis). Tu peux donc regarder ou jouer avec eux.
- **Expiration d'inactivité 30 min** sans humain connecté (au lieu de 60 s
  pour un salon ordinaire vide) ; timer annulé dès qu'un humain rejoint,
  ré-armé quand le dernier part.
- Les salons vivent **en mémoire** : un `bb restart` les vide → le cron les recrée.

Nom des bots par langue (8 noms disponibles) : fr `MotsBot, FuseeBot, LutinBot,
PlumeBot, EclairBot, VifBot, VoltBot, CarambaBot` — en/es similaires.

### 6.1 Création en masse de salons bot (ex. 400)

Script fourni : **`scripts/bot-rooms.sh`** (installé avec le repo).

```bash
# 400 salons bot publics (fr, 7 bots hard), codes B001..B190 — local VPS
sh /root/jklm/scripts/bot-rooms.sh 400 B

# Via le tunnel (depuis n'importe où)
JKLM_HOST=https://bp.mco.indevs.in sh /root/jklm/scripts/bot-rooms.sh 400 B
```

| Option / env | Défaut | Description |
|---|---|---|
| 1er arg `COUNT` | `10` | Nombre de salons (**max 4095** par préfixe — codes 4 caractères) |
| 2e arg `PREFIX` | `B` | Préfixe des codes → `B001`, `B002`, … `B190` |
| `JKLM_HOST` | `http://127.0.0.1:3000` | URL de base (local ou tunnel) |
| `JKLM_LANG` | `fr` | Langue des salons |
| `JKLM_BOTS` | `7` | Bots par salon |
| `JKLM_DIFF` | `hard` | Difficulté (`easy` `medium` `hard`) |

Comportement (mesuré) :

- **Rapide** : 400 salons / 2800 bots en ~1,5 s en local (8 requêtes parallèles) ;
  via le tunnel, ~10–60 s selon la latence.
- **Mémoire : aucun impact** — RSS serveur identique avant/après (les salons
  LOBBY ne coûtent presque rien).
- **Codes déterministes et idempotents** : ré-exécuter le script ne crée
  **jamais de doublons** — les salons existants répondent `{"code":…,"reused":true}`.
- **Liens prévisibles** : `https://bp.mco.indevs.in/?room=B001` … `?room=B190`.

Vérifier :

```bash
curl -s http://127.0.0.1:3000/api/rooms \
  | python3 -c "import json,sys; d=json.load(sys.stdin); print(len(d['rooms']), 'salons,', sum(r['playerCount'] for r in d['rooms']), 'bots')"
```

**Durée de vie** : chaque salon s'auto-détruit après **30 min sans humain**
(comme tout salon bot) et `bb restart` vide tout. Pour les maintenir en
permanence, re-exécuter le script avant l'expiration — entrée cron VPS
(`crontab -e`, toutes les 25 min) :

```
*/25 * * * * /bin/sh /root/jklm/scripts/bot-rooms.sh 400 B >/dev/null 2>&1
```

(Ré-exécution sans danger grâce à l'idempotence.) Nettoyage manuel complet :
`bb restart`. Équivalent one-liner sans le script :

```bash
seq 1 400 | xargs -P 8 -I{} sh -c 'c=$(printf "B%03X" {}); curl -s -o /dev/null -X POST http://127.0.0.1:3000/api/rooms -H "Content-Type: application/json" -d "{\"name\":\"Bot Arena #{}\",\"language\":\"fr\",\"visibility\":\"public\",\"bots\":7,\"botDifficulty\":\"hard\",\"code\":\"$c\"}"'
```

---

## 7. Anti-OOM

Deux couches, mode nebula-p :

**Caps mémoire à chaque `bb start`** — `MALLOC_ARENA_MAX=2` (arènes glibc) et
heap V8 plafonné à ~60 % de la limite mémoire du conteneur (borné 128–1024 MB,
512 MB si illimité). `bb doctor` vérifie que les caps sont actifs sur le process
et affiche le RSS. `bb update` installe avec un heap plafonné (256 MB) pour ne
pas OOM-kill le serveur pendant l'update.

**Swap d'urgence (`bb swap`, root, une fois)** — si aucun swap actif : crée
`/swapfile` 512 MB (`fallocate`, sinon `dd`), `chmod 600`, `mkswap`, `swapon`,
persiste dans `/etc/fstab`, applique `vm.swappiness=10` et
`vm.vfs_cache_pressure=50` (`/etc/sysctl.d/99-bombparty-swap.conf`). Idempotent
(re-scan = no-op si swap actif). Sur conteneur sans swap (OpenVZ/LXC) il
l'honnêtement — les caps mémoire restent la protection principale.

**Watchdog** — `bb watchdog install` ajoute au cron :
`* * * * * /root/jklm/manage.sh watchdog >/dev/null 2>&1`
- serveur en vie → exit 0 silencieux (~ms) ;
- serveur down → redémarre + log dans `bombparty-watchdog.log` ;
- verrou anti-concurrence (stalé après 3 min) ; jamais pendant un `bb update`.

---

## 8. Tunnel Cloudflare (aucun port ouvert)

```bash
cloudflared tunnel create bombparty
cloudflared tunnel route dns bombparty bp.mco.indevs.in
cat > /etc/cloudflared/config.yml <<EOF
tunnel: <UUID>
credentials-file: /root/.cloudflared/<UUID>.json
ingress:
  - hostname: bp.mco.indevs.in
    service: http://localhost:3000
  - service: http_status:404
EOF
cloudflared tunnel run bombparty &
```

(ou installer comme service : `cloudflared service install`.) Mettre
`APP_URL=https://bp.mco.indevs.in` dans le `.env` pour les liens d'invitation.

---

## 9. Cron externe — garder un salon bot en vie (cron-job.org)

But : recréer le salon bot s'il a expiré (30 min sans humain) ou après un
restart. Grâce au champ `code`, le POST est **idempotent** : jamais de doublon.

Sur [console.cron-job.org](https://console.cron-job.org) → Create job :

| Champ | Valeur |
|---|---|
| **URL** | `https://bp.mco.indevs.in/api/rooms` |
| **Method** | `POST` |
| **Headers** | `Content-Type: application/json` |
| **Request body** | `{"name":"Bot Arena","language":"fr","visibility":"public","bots":7,"botDifficulty":"hard","code":"BOTS"}` |
| **Schedule** | `*/30 * * * *` (toutes les 30 min) |
| **Notifications** | activer "on failure" (mail) |

⚠️ **Erreur classique** : coller la commande **curl entière** dans le body →
« Sorry, we couldn't process your request (malformed job) ». Le body ne contient
**que le JSON** ; l'URL va dans le champ URL, le header dans la section Headers.
Bouton **TEST RUN** : réponse attendue `201` avec `{"code":"BOTS"}` (ou
`{"code":"BOTS","reused":true}` si le salon existe déjà).

Lien d'invitation permanent : **https://bp.mco.indevs.in/?room=BOTS**

Sur le VPS en local, l'équivalent :

```bash
curl -X POST http://127.0.0.1:3000/api/rooms -H "Content-Type: application/json" \
  -d '{"name":"Bot Arena","language":"fr","visibility":"public","bots":7,"botDifficulty":"hard","code":"BOTS"}'
```

---

## 10. Mises à jour

```bash
bb update && bb restart
```

Fast-forward git + install (heap plafonné) + build + restart automatique si le
serveur tournait. Le `.env` n'est jamais touché. Les salons en mémoire sont
perdus au restart (le cron les recrée).

Après la toute première installation d'une version précédente (commande
`bombparty`) : relancer l'installeur une fois → il retire le vieux lien et
installe `bb`.

---

## 11. Dépannage

| Symptôme | Cause / solution |
|---|---|
| `bb update` → « Tracked files have local changes » | Un fichier **suivi** a été modifié à la main. `git -C /root/jklm status --short` pour voir ; `git checkout -- <fichier>` ou commit/stash. Les fichiers non suivis (`.env`, `package-lock.json`, logs) ne bloquent plus. |
| « Still alive after SIGTERM — sending SIGKILL » (ancienne version) | Corrigé : le stop signale maintenant le shim tsx **et** le process node réel. Faire `bb update`. |
| Plusieurs lignes « server listening » dans `bb logs` | Normal : le log est en append, une ligne par démarrage. Un seul serveur = un seul PID dans `bb status`. |
| Salon disparu | Durée de vie en mémoire : 30 min sans humain (salon bot) ou 60 s (salon vide jamais rejoint) ; et tout restart vide les salons. Le cron le recrée. |
| `bb swap` échoue (swapon) | Conteneur sans support swap (OpenVZ/LXC). Les caps mémoire de `bb start` restent actifs. |
| `bb watchdog install` → crontab not found | `apt install cron` puis relancer, ou ajouter la ligne cron à la main. |
| Health KO après start | `bb logs` pour l'erreur ; vérifier le port (`bb env get PORT`) et qu'un autre process ne l'occupe pas. |
| 403 en dev derrière tunnel/preview | Normal en dev si host non autorisé — la config Vite autorise tous les hôtes (`allowedHosts: true`) ; en production c'est un serveur statique, pas de 403. |
| Liens d'invitation avec la mauvaise URL | `bb env set APP_URL https://bp.mco.indevs.in` puis `bb restart` ; vérifier `bb status` et `GET /api/config`. |

---

## 12. Checklist première mise en prod

```bash
curl -fsSL https://raw.githubusercontent.com/JCVERSA/jklm/arena/ca2819fd-jklm/scripts/install.sh | sh
bb env set APP_URL https://bp.mco.indevs.in
bb env set PORT 3000
bb start                       # ou bb doctor avant, pour tout vérifier
sudo bb swap                   # une fois (VPS)
bb watchdog install            # auto-restart toutes les minutes
# tunnel cloudflared (§8), puis service cloudflared
# cron-job.org (§9) pour le salon bot permanent BOTS
bb status && bb doctor         # tout doit être vert
```
