# 🚀 DevJAM – Jam Together. Code Forever.

![DevJAM Banner](./assets/logo.png)

**DevJAM** is a full-stack collaborative code editor designed for developers and teams to jam together in real time — just like a musical jam, but with code 🎸💻

- 🔄 Real-time collaborative editing
- ✍️ Collaborative drawing canvas (Tldraw)
- 💬 Live group chat with user presence
- 📂 File & folder management system
- 🤖 AI Copilot for code generation
- ☀️/🌙 Light/Dark mode toggle
- 🧠 Built with React, Node.js, Socket.IO, and Vite

---

## 🌐 Live Demo

- **Client** (Frontend): [devjam.vercel.app](https://dev-jam-jade.vercel.app/)
- **Server** (Backend): [Render Link](https://devjam-backend.onrender.com)

---

## 📸 Preview

![Preview](./assets/preview.png)

---

## 🧩 Features

| Feature            | Description                                                                 |
|--------------------|-----------------------------------------------------------------------------|
| 🎨 Theme Toggle    | Light/Dark mode with emoji switcher (☀️/🌙)                                   |
| 👥 Live Presence    | See connected users and their status                                       |
| 🧠 Copilot AI       | Generate code using prompts (powered by AI)                                |
| 📝 Editor           | Syntax-highlighted, tabbed, collaborative coding                           |
| 🖌️ Whiteboard       | Shared drawing canvas (using Tldraw)                                       |
| 📁 File Explorer    | Create, rename, delete files/folders in your workspace                     |
| 💬 Chat Room        | Group chat with typing indicators                                           |
| 🧩 GitHub Corner    | Custom corner badge, with DevJAM theme styling                             |

---

## 🛠️ Tech Stack

- **Frontend**: Vite + React + TailwindCSS
- **Backend**: Node.js + Express + Socket.IO
- **Editor**: CodeMirror 6 + Tldraw
- **AI Assistant**: Language model API integration (optional)
- **Hosting**: Vercel (client), Render (server)

---

## ⚙️ Getting Started

```bash
# Clone the repo
git clone https://github.com/lakshaygupta2004/DevJAM.git
cd DevJAM

# Client Setup
cd client
npm install
npm run dev

# Server Setup
cd ../server
npm install
npm run dev
```

## Additional capabilities

- Download workspace files as a ZIP archive.
- Join collaborative rooms using a room ID.
- Run code, customize editor settings, and receive language-aware suggestions.

## Security and configuration

- Copy `client/.env.example` and `server/.env.example` to the respective `.env` files for local development.
- `VITE_BACKEND_URL` points to the Socket.IO service; `VITE_PISTON_API_URL` and `VITE_COPILOT_API_URL` can point to compatible public endpoints; `VITE_COPILOT_MODEL` selects a supported model. Never put secrets into `VITE_*` variables: they are included in the browser bundle.
- Set `CLIENT_ORIGINS` on Render to permitted browser origins when previews are not needed. An unset value preserves public preview compatibility. CORS is not authentication.
- Rooms remain invitation-by-ID collaboration spaces, not authenticated or private workspaces. Do not share sensitive source code or credentials. File/chat/drawing packets are bounded and validated, with server-derived chat identities and room-scoped forwarding.
- Render health endpoint: `GET /health` (HTTP 200 with `{"status":"ok"}`). Vercel serves editor deep links through the SPA rewrite.
- The Piston and Copilot services are third-party APIs; availability, terms and authentication can change. Public Piston execution returned HTTP 401 (whitelist only) during verification, so use an authorized Piston-compatible endpoint for execution; a public runtime list alone does not prove execution access. The Copilot default uses the anonymous `openai-fast` model, verified by a minimal live request. The browser reports failures without exposing credentials.

### Verification

```bash
cd server && npm ci && npm test && npm audit --audit-level=high
cd ../client && npm ci && npm run build && npm audit --audit-level=high
```

The browser smoke test exercises two users against a local Socket.IO server; it mocks the third-party code runner to verify graceful network failure. Run `python -m pip install playwright` and `python -m playwright install chromium`, then start the backend on port 3000 and front end on port 5173 with `VITE_BACKEND_URL=http://127.0.0.1:3000`, and execute `python client/tests/smoke.py` from the root.

The whiteboard keeps its compatible tldraw major, bundles version-matched assets locally to avoid CDN outages, and narrowly overrides the vulnerable ID-generator dependency rather than adopting a new license-sensitive SDK major. Review tldraw’s license before commercial use. The tooling-only Sucrase glob dependency is also pinned to a patched range; review overrides on future dependency upgrades.

## ✍️ About Developer

<table>
  <tbody>
    <tr>
      <td align="center" valign="top">
        <img src="https://github.com/lakshaygupta2004.png" width="120px;" alt="Lakshay Gupta"/>
        <br />
        <b>Lakshay Gupta</b>
      </td>
    </tr>
    <tr>
        <td align="center">
            <a href="https://github.com/lakshaygupta2004">
            <img src="https://img.shields.io/badge/GitHub-100000.svg?style=for-the-badge&logo=github&logoColor=white"/>
            </a>
            <br/>
            <a href="https://linkedin.com/in/lakshay--gupta">
            <img src="https://img.shields.io/badge/linkedin-%230077B5.svg?style=for-the-badge&logo=linkedin&logoColor=white"/>
            </a>
        </td>
    </tr>
  </tbody>
</table>
