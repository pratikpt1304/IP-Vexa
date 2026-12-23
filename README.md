<div align="center">

<img src="extracted_app/vexa-logo.png" alt="Vexa Logo" width="112" />

# Vexa

**A minimal, real-time AI workspace with a 3D landing page, multi-LLM switching, cloud sync, image generation, and desktop automation.**

[![Live Demo](https://img.shields.io/badge/Live%20App-vexa--ai--app.web.app-171717?style=flat-square&logo=firebase&logoColor=white)](https://vexa-ai-app.web.app)
[![Groq](https://img.shields.io/badge/Default%20AI-Groq%20%7C%20gpt--oss--120b-171717?style=flat-square)](https://console.groq.com)
[![Electron](https://img.shields.io/badge/Desktop-Electron%2028-171717?style=flat-square&logo=electron&logoColor=white)](https://www.electronjs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-171717?style=flat-square)](LICENSE)

[Live Landing Page](https://vexa-ai-app.web.app) &nbsp;·&nbsp; [Open Workspace](https://vexa-ai-app.web.app/app) &nbsp;·&nbsp; [Features](#features) &nbsp;·&nbsp; [Slash Commands](#slash-commands) &nbsp;·&nbsp; [Run Locally](#run-locally)

</div>

---

## Overview

**Vexa** combines a distraction-free, smoked-black frosted glass ChatGPT-style interface with real-time cloud persistence and desktop system control. Users sign in with **Email/Password** or **Google**, start chatting immediately via a fast server-side **Groq** proxy, and can switch to their own API key or provider anytime in **Settings**.

---

## Features

- **3D Interactive Landing Page** — Built with Three.js (floating wireframe icosahedron, matte obsidian core, orbital rings, drifting particles, and 3D hover-tilt Bento cards).
- **Smoked-Black Glass Workspace** — Clean two-column layout with a collapsible sidebar, monochrome SVG icons, and zero clutter.
- **Word-by-Word Streaming & Matrix Scan Loader** — Smooth ChatGPT-style token typing animation with an inline blinking cursor, Stop button (`AbortController`), and a monochrome 4×4 Matrix Scan thinking indicator.
- **Default Groq AI + Multi-LLM Support** — Powered out of the box by **Groq (`openai/gpt-oss-120b`)** through a serverless proxy, with instant switching in Settings to **OpenAI**, **Anthropic Claude**, **Google Gemini**, **DeepSeek**, **NVIDIA NIM**, **OpenRouter**, or any **Custom OpenAI-compatible endpoint**.
- **Mandatory Firebase Auth & Real-Time Firestore Sync** — Email/Password and Google Sign-In with live `onSnapshot` sync across devices for both chat threads (`users/{uid}/chat_sessions`) and learned memory (`users/{uid}/memory`).
- **Inline AI Image Generation** — Type `/image <prompt>` to render artwork via FLUX.1 with a frosted shimmer loading skeleton.
- **File Attachments & Drag-and-Drop** — Attach documents or code files directly into chat for analysis.
- **Code & Artifact Canvas** — Syntax highlighting (`highlight.js`), LaTeX math (`KaTeX`), diagrams (`Mermaid`), and a slide-out Canvas panel.
- **Command Palette (`Ctrl+K` / `Cmd+K`)** — Search and trigger any command, export, or settings action instantly.
- **Desktop Companion (Electron)** — Scan local project folders (`VEXA_SUMMARY.md`), inspect CPU/RAM/IP health, and run shell commands natively on Windows/Linux/macOS.

---

## Slash Commands

| Command | Availability | Description |
| :--- | :--- | :--- |
| `/image <prompt>` | Web + Desktop | Generate AI artwork inline using FLUX.1 |
| `/memory` | Web + Desktop | View self-learned user preferences and facts |
| `/export` | Web + Desktop | Export the current chat thread to a `.md` file |
| `/clear` | Web + Desktop | Clear visible messages (keeps saved memory intact) |
| `/search` | Web + Desktop | Toggle Web Search context mode |
| `/mode` | Web + Desktop | Open AI Provider & API Key Settings |
| `/joke` | Web + Desktop | Tell a programming joke |
| `/pomodoro` | Web + Desktop | Start a 25-minute focus timer |
| `/music` | Web + Desktop | Launch Spotify search via in-app prompt |
| `/hacker` | Web + Desktop | Toggle hacker persona mode |
| `/help` | Web + Desktop | Display the full command reference |
| `/scan` | Desktop (Electron) | Index a local folder and generate `VEXA_SUMMARY.md` |
| `/cpu` / `/ram` / `/ip` | Desktop (Electron) | View live CPU, memory, and network diagnostics |
| `/cmd <command>` | Desktop (Electron) | Execute an OS terminal command |

---

## Architecture

```text
User Browser / Electron App
        │
        ├──▶ Firebase Hosting (web_dist/index.html → 3D Landing, /app → Workspace)
        ├──▶ Firebase Auth (Email/Password + Google OAuth)
        ├──▶ Cloud Firestore (real-time onSnapshot: users/{uid}/chat_sessions & memory)
        └──▶ Serverless Proxy (/api/chat → Netlify Function → Groq API using server env var)
```

---

## Project Structure

```text
IP-Vexa/
├── extracted_app/
│   ├── index.html          # Main Vexa workspace UI (Web + Electron)
│   ├── landing.html        # Three.js 3D landing page
│   ├── main.js             # Electron main process & IPC handlers
│   ├── preload.js          # Secure contextBridge preload script
│   ├── vexa-logo.png       # Minimal monochrome Vexa brand mark
│   └── package.json        # Electron desktop config
├── web_dist/               # Deployed Firebase Hosting bundle (index.html, app.html, vexa-logo.png)
├── netlify/functions/
│   └── chat.js             # Serverless Groq proxy (reads process.env.GROQ_API_KEY)
├── firebase.json           # Multi-site Firebase Hosting & Firestore config
├── firestore.rules         # Strict owner-only Firestore security rules
├── netlify.toml            # Netlify build & /api/chat redirect config
├── run_app.bat             # Windows quick launcher
├── RUN_DESKTOP.vbs         # Silent Windows desktop launcher
└── start_linux.sh          # Linux launcher
```

---

## Run Locally

### Web App
Open `web_dist/` with any static server (or run `npx -y firebase-tools@latest emulators:start --only hosting`).

### Electron Desktop App
Requires **Node.js v18+**.

```bash
cd extracted_app
npm install
npm start
```

- **Windows 1-click:** Run `install_requirements.bat` (or `run_app.bat` after installing).
- **Linux:** Run `./start_linux.sh`.

### Environment Variables (Server Proxy)
Set the following in your serverless host (Netlify → Site configuration → Environment variables):

| Variable | Description |
| :--- | :--- |
| `GROQ_API_KEY` | Your Groq API key from [console.groq.com/keys](https://console.groq.com/keys) (kept strictly server-side) |

---

## Security & Privacy

- **Zero server secrets in Git:** `GROQ_API_KEY` lives exclusively in server-side environment variables inside the Netlify serverless function.
- **Public Firebase Web Config:** The Firebase Web `apiKey` in client HTML is intentionally public; access control is strictly enforced by **Firebase Authentication** and **owner-only Cloud Firestore Security Rules** (`request.auth != null && request.auth.uid == userId`).
- **Guest API override:** Personal API keys entered in **Settings** are stored only in the user's own browser `localStorage`.

---

## Authors

Built by **Pratik Thorat** & **Samu Gangad**

[Portfolio](https://pratikthorat.web.app/) &nbsp;·&nbsp; [LinkedIn](https://www.linkedin.com/in/pratikpt1304) &nbsp;·&nbsp; [GitHub](https://github.com/pratikpt1304)

## License

Copyright © 2026 **Pratik Thorat & Samu Gangad**. Distributed under the [MIT License](LICENSE).
