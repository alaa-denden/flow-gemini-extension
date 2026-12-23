# Guide de démarrage rapide (FR)

Ce guide explique pas à pas comment installer, diagnostiquer et utiliser **`flow-gemini-extension`** avec **Gemini CLI** sur Windows, macOS ou Linux.

---

## 1. Prérequis

| Outil | Obligatoire ? | Commande d'installation |
| --- | --- | --- |
| **Node.js 22+** | Oui | [nodejs.org](https://nodejs.org/) ou `winget install OpenJS.NodeJS.LTS` |
| **Gemini CLI** | Oui | `npm install -g @google/gemini-cli` |
| **Google Chrome** | Oui (pour Flow) | `winget install Google.Chrome` / `brew install --cask google-chrome` |
| **FFmpeg / ffprobe** | Recommandé (montage, audio, sous-titres) | Windows : `winget install Gyan.FFmpeg` · macOS : `brew install ffmpeg` · Linux : `sudo apt install ffmpeg` |
| **whisper.cpp (`whisper-cli`)** | Optionnel (sous-titres gratuits) | macOS : `brew install whisper-cpp` · Windows : release officielle GitHub `whisper-cli.exe` dans le `PATH` |

---

## 2. Installation en 3 commandes

```bash
git clone https://github.com/Rvigoo/flow-gemini-extension.git
cd flow-gemini-extension
npm run setup
gemini extensions link .
```

> **Conseil Windows :** évite `Desktop` ou `Documents` s'ils sont synchronisés par OneDrive. Utilise plutôt `C:\Users\<toi>\projects\flow-gemini-extension`.
>
> **Conseil macOS :** évite `~/Desktop`, `~/Documents` et `~/Downloads` (permissions TCC). Utilise `~/projects/flow-gemini-extension`.

---

## 3. Diagnostic immédiat (`/flow:doctor`)

Ouvre **Gemini CLI** et lance :

```text
/flow:doctor
```

L'outil vérifie localement (0 crédit, sans ouvrir Chrome) :
- Version de Node.js (`>= 22`)
- Chemin Google Chrome détecté
- Port CDP (`9333` par défaut)
- Présence de `ffmpeg`, `ffprobe` et `whisper-cli`
- État de la voix locale Kokoro et présence éventuelle de `GEMINI_API_KEY` *(sans jamais afficher la clé)*
- Espace disque libre et droits d'écriture sur `FLOW_MCP_OUTPUT`

---

## 4. Connexion manuelle unique à Google Flow

```bash
npm run login
```

1. Une fenêtre Chrome dédiée s'ouvre (profil séparé dans `~/.flow-mcp/chrome-profile`).
2. Connecte-toi manuellement à ton compte Google et ouvre (ou crée) un projet Flow.
3. Laisse cette fenêtre ouverte pendant tes générations.

Vérifie ensuite l'interface en direct avec :

```text
/flow:probe
/flow:status
```

---

## 5. Créer ton premier Short en mode gratuit (`50 crédits/jour`)

Dans Gemini CLI :

```text
/flow:free-short Une astuce productivité de 30 secondes pour développeurs
```

Gemini CLI va :
1. Vérifier ton environnement (`flow_doctor`) et les mouvements de caméra (`flow_techniques`).
2. Construire un storyboard hybride : **images à `0` crédit** + **1 à 2 clips vidéo courts**.
3. Valider le coût avec `flow_cost_plan(plan: "free")` **avant** toute dépense.
4. Te montrer le plan et les optimisations possibles (ex. `360p` brouillon ou `<=10s`), et attendre ton accord.
5. Ensuite, tu peux générer la voix off locale (`flow_narrate` Kokoro), transcrire (`flow_transcribe`), valider le texte, brûler les sous-titres (`flow_captions`), et assembler le tout en `-14 LUFS` (`flow_assemble`).

---

## 6. Clé Google AI Studio (optionnelle)

Si tu veux les voix Google TTS en plus des 28 voix locales gratuites **Kokoro**, ne colle **jamais** ta clé dans le chat. Configure-la dans le trousseau système via :

```bash
gemini extensions config flow-gemini
```

---

## 7. Dépannage express

| Symptôme | Solution |
| --- | --- |
| `Dependencies or build output are missing` | Exécute `npm run setup` dans le dossier de l'extension puis `/mcp refresh`. |
| Un bouton Flow est introuvable / timeout | Lance `/flow:probe` pour vérifier le layout (`classic` / `agent-first` / `unknown`). |
| Un clip a été généré mais pas téléchargé | Appelle `flow_download` (ou `flow_assets`) : **ne régénère jamais** pour ne pas payer deux fois. |
| Erreur `EXDEV` entre deux disques Windows | Corrigé nativement par `moveFile()` depuis la `v0.2.0`. |

Pour plus de détails, consulte la [FAQ](FAQ.md) et le [guide Plan Gratuit](FREE-PLAN-PLAYBOOK.md).

---

## Chaîne YouTube & Auteur

- **Mainteneur :** **علاء الدين دندن** (`Rvigoo` / `rvigo dev`)
- **YouTube :** [@علاء_الدين_دندن](https://www.youtube.com/@%D8%B9%D9%84%D8%A7%D8%A1_%D8%A7%D9%84%D8%AF%D9%8A%D9%86_%D8%AF%D9%86%D8%AF%D9%86)
- **GitHub :** [github.com/Rvigoo](https://github.com/Rvigoo)
