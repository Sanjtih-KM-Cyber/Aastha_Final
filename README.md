<p align="center">
  <img src="docs/assets/readme/hero.svg" alt="Aastha: a friend who texts back like one" width="100%">
</p>

<p align="center">
  <a href="https://aasthaai.site"><img alt="Live at aasthaai.site" src="https://img.shields.io/badge/live-aasthaai.site-b9a7ff?style=for-the-badge&labelColor=1b1530"></a>
  <img alt="Web and Android" src="https://img.shields.io/badge/web%20%2B%20android-ready-7fd6c9?style=for-the-badge&labelColor=1b1530">
  <img alt="Made in India" src="https://img.shields.io/badge/made%20in-india-ff9ec7?style=for-the-badge&labelColor=1b1530">
</p>

<p align="center">
  <b>Aastha</b> (and <b>Aastik</b>) is an AI companion for India's students and young professionals.<br>
  Not a chatbot, not a therapist. A friend in your pocket who remembers your exam on Friday,<br>
  notices you went quiet since the morning, and texts back <i>"ugh. what happened"</i> instead of <i>"I'm here for you 💙"</i>.
</p>

<br>

> [!IMPORTANT]
> **Aastha is not a medical service.** If you or someone you know is in danger, in India call **Tele-MANAS 14416** (free, 24/7) or **iCall 9152987821**, or **112** in an emergency. Every message is checked for crisis signs before any AI sees it, and Aastha shows these numbers right away.

<br>

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/assets/readme/chat.jpg" width="250" alt="Chat with Aastha"><br><sub><b>Texts like a person</b><br>lowercase when you are, Hinglish when you are, one emoji max</sub></td>
    <td align="center" width="33%"><img src="docs/assets/readme/closeness.jpg" width="250" alt="Closeness levels"><br><sub><b>You grow close</b><br>New friend to Bestie, earned by actually talking</sub></td>
    <td align="center" width="33%"><img src="docs/assets/readme/pro-max.jpg" width="250" alt="Pro Max build your own plan"><br><sub><b>Pay for what you use</b><br>build your own plan, live price</sub></td>
  </tr>
</table>

<br>

## ✦ Why she feels human

Most AI companions fail the same way: they sound like customer support. Aastha is built around not doing that.

| | What it means |
|---|---|
| 🗣️ **Same voice from day one** | Her humour, opinions and texting style never change. Only familiarity grows: inside jokes, teasing, a nickname at Bestie. |
| 🚫 **No assistant-speak** | A humanizer strips "I'm here for you", "No pressure", "Great question!", menus of options and em dashes from every reply, even mid-stream. |
| 🕰️ **A sense of time** | She knows it's 10 pm on a Sunday *for you*, on your phone's clock. Come back after 6 hours and she reacts to now, not to the morning's thread. |
| 🧠 **Real memory, yours to edit** | She remembers what you tell her, checks in on the interview you mentioned, and you can read, edit or delete every fact. |
| 💌 **A weekly letter** | Sunday evening, a handwritten-feeling letter about your week, from the things you actually said. |
| 🎧 **Voice notes in an Indian voice** | Sarvam Bulbul voices (Aastha: shreya, Aastik: rohan), not a robotic TTS. |
| 👀 **Left on seen?** | One gentle follow-up, never a guilt trip, never at 2 am. |

## ✦ Everything inside

<table>
  <tr>
    <td valign="top" width="50%">

**Talk**
- Streaming chat with reactions, replies (WhatsApp-style quote chips) and smart quick replies in *your* voice
- Voice notes both ways, voice calls, GIF reactions
- "Think deeper" mode for real decisions
- Works through bad networks: messages wait and send themselves when you're back online

**Feel better**
- Diary with its own lock, encrypted, offline-first
- Mood tracker with charts and one honest insight a week
- Soundscapes, guided breathing, a focus timer

</td>
    <td valign="top" width="50%">

**Play**
- **Jam with Aastha**: ask for a song, a mood or ten songs at once. Playlists, repeat modes, lock-screen and notification controls on Android
- **The Web**: a map of the people in your life, drawn from your chats

**Yours**
- Clone Mode (with strict consent): chat with an imitation of someone you miss
- Start fresh any time, export everything, move to a new account, delete it all
- Material You meets Liquid Glass: your colour, your fonts, Lite modes for older phones

</td>
  </tr>
</table>

## ✦ Closeness, explained

Closeness is earned, not bought. You can also pick a level yourself, and that choice always wins.

| Level | Points | What changes |
|---|---:|---|
| New friend | 0 | Fully herself already, just doesn't know your life yet |
| Getting to know you | 15 | Brings up what you told her, light teasing |
| Friend | 60 | Inside references, says what she really thinks |
| Close friend | 160 | Checks in on what you're going through, honest even when it stings |
| Bestie | 350 | Roasts, a nickname that's yours, "I missed you" |

**+1** a message (**+3** for a longer, personal one), counted for your first 30 messages a day, and **+4** for every day you show up. After two quiet weeks it fades slowly, never more than one level. Bestie takes about 2 to 3 weeks of regular chatting.

## ✦ Plans

| | **Free** | **Pro** · ₹99 / 30 days | **Voice Pass** · ₹39 / 24 h | **Pro Max** · build your own |
|---|---|---|---|---|
| Messages | 40 a day | Unlimited | (your plan) | 40 to unlimited |
| Model | Best model for the first 15 | Always the best, first in line | (your plan) | With Extras |
| Photos | 3 a day | Unlimited | (your plan) | 3 to unlimited |
| Memory | 15 things | 40 things | (your plan) | 40 with Extras |
| Weekly letter | The first one | Every week | (your plan) | With Extras |
| Voice | 2 notes a day, standard voice | 10 a day in the Indian voice | 20 notes + ~20 min of calls | 0 to 600 notes, 0 to 600 call minutes |

**Always free, on every plan:** crisis support and helplines, the app lock, data export and deleting your account.
Pro Max is priced live as you slide (from ₹29) and the server re-prices every order, so a price can't be tampered with.

## ✦ How it works

```mermaid
flowchart LR
    U([📱 You]) -->|message| S{{Safety check<br/>before any AI}}
    S -->|crisis| H[Helplines +<br/>a caring reply, always]
    S --> B[Brain<br/>mood · listen or reply]
    B --> P[Prompt<br/>persona · closeness · memory ·<br/>your clock · your texting style]
    P --> L[[Model layer]]
    L --> Z[Humanizer<br/>no assistant-speak]
    Z -->|stream| U
    Z --> M[(Encrypted memory,<br/>chats, letters)]
```

The model layer never lets one busy provider become "she's unavailable":

```mermaid
flowchart LR
    R[Reply] --> A[gpt-oss-120b] -->|busy| Q[qwen3.8-27b] -->|busy| G[gpt-oss-20b] -->|busy| F[Gemini Flash] -->|busy| FL[Gemini Flash-Lite]
    BG[Background jobs<br/>memory · quick replies · notifications] --> G2[their own model first,<br/>so they never eat the reply quota]
```

Rate limits are honoured per account and per model (a 429 cools that pair down), dead models are skipped for an hour, a stream that breaks mid-reply is trimmed to its last full sentence instead of restarting, and if everything is down your message is kept with a **Try again** button.

## ✦ Privacy, honestly

- Chats, diary, moods, memories, The Web and your email are **encrypted at rest** (AES-256-GCM, rotating keys, blind indexes for lookups).
- It is **not end-to-end**: the server decrypts your message to send it to the AI. We say that plainly in the app.
- Data donation for training is **opt-in** and scrubbed of names, numbers, emails and links. What you donate is linked to an anonymous donor tag, so turning donation off (or deleting your account) deletes it.
- Export everything or delete everything from Settings. Written with India's DPDP Act 2023 in mind.

## ✦ Under the hood

| | Stack | Runs on |
|---|---|---|
| **`client/`** | React 19 · Vite · Tailwind · framer-motion · Capacitor 6 | Vercel (web) · Android APK via GitHub Actions |
| **`server/`** | Node · Express · TypeScript · MongoDB · WebSockets · Razorpay · Resend | Render |
| **`brain_server/`** | Python FastAPI · voice cloning and fallback TTS | Hugging Face Space |
| **AI** | Groq (gpt-oss, Qwen) · Google Gemini · Sarvam Bulbul TTS · Whisper | |

```
client/src/
  components/chat/       chat screen, bubbles, reactions, voice notes
  components/widgets/    Jam, Mood, Diary, Breathing, Focus, The Web
  components/settings/   plans, Pro Max builder, memory, closeness
  services/              streaming, offline outbox, notifications, media session
server/src/
  controllers/           chat, auth, payments, memory, data
  services/              llm.ts (model chains), humanize, timeGap, memory, letters, reachOut
  utils/plans.ts         every Free / Pro / Pro Max limit, in one place
  prompts/companion.ts   who Aastha is
docs/                    HANDOFF · ROADMAP · TEST_SCRIPT · KEY_ROTATION
```

## ✦ Run it locally

You need Node 20+.

```sh
# the whole app with a fake AI and a demo account, no keys, no database setup
cd server && npm ci && npm run dev:sandbox     # API on :5000, prints the demo login
cd client && npm ci && npm run dev             # app on :3000
```

With real services:

```sh
cd server
cp .env.example .env          # MONGO_URI, JWT_SECRET, encryption keys, GROQ_API_KEYS, GEMINI_API_KEYS ...
npm run dev                   # http://localhost:5000/health

cd client
cp .env.example .env          # VITE_API_URL=http://localhost:5000/api
npm run dev
```

Android: `cd client && npm run cap-dist && npx cap open android`. Every push to `main` also builds an APK in GitHub Actions.

**Tests:** `cd server && npm test` runs 400+ end-to-end checks against an in-memory MongoDB with fake AI providers. `cd client && npx vitest run` runs the app's unit tests. CI runs both on every push.

## ✦ What's next

- 🧪 **Aastha's own model**: a fine-tune on a hand-reviewed, consented dataset, so her voice lives in the weights and not in a 2,000-token prompt
- 📈 Pay-as-you-go inference at launch, our own GPUs once it's cheaper
- 📱 iOS

Full plan in [docs/ROADMAP.md](docs/ROADMAP.md), current state in [docs/HANDOFF.md](docs/HANDOFF.md), phone test checklist in [docs/TEST_SCRIPT.md](docs/TEST_SCRIPT.md).

<br>

<p align="center">
  <sub>Made with chai and too many late nights in India · <a href="https://aasthaai.site">aasthaai.site</a></sub>
</p>
