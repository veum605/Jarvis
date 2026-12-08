# J.A.R.V.I.S. – Personal AI Assistant

První verze osobního asistenta v češtině.

## Aktuální stav
- Futuristické responzivní rozhraní.
- Textové chatovací rozhraní.
- Základní hlasový vstup přes Web Speech API (podpora závisí na prohlížeči).
- Hlasový výstup přes systémové Speech Synthesis.
- Připraveno jako základ pro instalovatelnou PWA.

## Důležité omezení
Tato verze zatím **neobsahuje připojený AI backend**. Chat zobrazuje potvrzovací odpověď, nikoli odpovědi skutečného jazykového modelu. API klíče se nesmí ukládat do frontendového kódu ani do veřejného repozitáře.

## Spuštění
Vyžaduje Node.js 20 nebo novější.

```bash
npm install
npm run dev
```

Produkční sestavení:

```bash
npm run build
npm run preview
```

## Další plán
1. Bezpečný serverový backend a AI API.
2. Skutečná konverzace s AI.
3. Vylepšené hlasové ovládání a volba hlasu.
4. PWA instalace a testování na Windows a Androidu.
5. Autentizace, ochrana dat a synchronizace historie.

## AI backend – nasazení
Chat volá serverovou funkci `/api/chat` a používá oficiální OpenAI SDK přes Responses API. Klíč API se nikdy nevkládá do React aplikace ani do GitHub souborů.

### Doporučené nasazení na Vercel
1. Přihlas se na https://vercel.com/ přes GitHub.
2. Importuj repozitář `veum605/Jarvis`.
3. V nastavení projektu → Environment Variables přidej:
   - Název: `OPENAI_API_KEY`
   - Hodnota: tvůj tajný API klíč z OpenAI Platform.
   - Prostředí: Production, Preview (dle potřeby).
4. Volitelně přidej `OPENAI_MODEL` s modelem dostupným ve tvém API projektu. Výchozí hodnota v kódu je `gpt-6.2-sol`.
5. Spusť Deploy.

Po změně proměnných prostředí je potřeba nové nasazení. Nikdy neposílej API klíč do chatu ani ho neukládej do GitHubu.

### Lokální vývoj
V lokálním prostředí je potřeba spustit hosting, který podporuje Vercel Functions, například Vercel CLI. Samotný `vite dev` server endpoint `/api/chat` automaticky nespouští.


## Český ženský hlas Klára přes Gemini TTS

Hlasový výstup aplikace používá přednastavený hlas **Zephyr**, který je v projektu Klára označen jako „Klára“. Hlas generuje Google Gemini TTS na serverové funkci `/api/speech`. Tajný klíč se nikdy neposílá do prohlížeče ani neukládá do repozitáře.

Ve Vercelu otevři projekt **jarvis** → **Settings** → **Environment Variables** a přidej:

- `GEMINI_API_KEY` – API klíč z Google AI Studio (serverová proměnná, nikdy ne `VITE_...`).
- `GEMINI_TTS_MODEL` – volitelně přesný název TTS modelu, který máš povolený v Google AI Studio. Pokud proměnnou nevyplníš, použije se výchozí `gemini-2.5-flash-preview-tts`.

Nastav proměnné pro Production (a případně Preview) a spusť nové nasazení. Stávající `OPENAI_API_KEY` zůstává pro inteligentní textové odpovědi Jarvise; hlasový výstup bude samostatně generovat Gemini. Azure proměnné `AZURE_SPEECH_KEY` a `AZURE_SPEECH_REGION` už pro hlas Kláry nejsou potřeba.

**Poznámka:** Hlas Kláry je v této integraci navázán na hlas Gemini `Zephyr`. Pokud chceš přesně stejný hlasový profil jako v samostatné aplikaci Klára, nastav `GEMINI_TTS_MODEL` na model používaný v této aplikaci.


## Gmail – bezpečné připojení pouze pro čtení

Jarvis umí po připojení zobrazit posledních 10 zpráv z posledních 30 dnů. Používá pouze oprávnění `gmail.readonly`; neumí zprávy odesílat, mazat ani označovat jako přečtené.

### Nastavení Google Cloud

1. V projektu Google Cloud povol **Gmail API**.
2. V OAuth consent screen nastav aplikaci a přidej svůj Google účet mezi **Test users**, pokud je aplikace v režimu Testing.
3. V OAuth klientovi typu **Web application** přidej do **Authorized redirect URIs** přesnou adresu:
   `https://jarvis-jet-alpha.vercel.app/api/gmail/callback`
4. Pokud testuješ náhledovou (Preview) verzi na Vercelu, přidej také její přesnou adresu s cestou `/api/gmail/callback`. Adresa musí odpovídat doméně, na které test právě spouštíš.

### Vercel – proměnné prostředí

Nastav tyto proměnné pro **Production i Preview**:
- `GOOGLE_CLIENT_ID` – OAuth Client ID z Google Cloud.
- `GOOGLE_CLIENT_SECRET` – OAuth Client Secret z Google Cloud.

Tajný klíč se ukládá pouze na serveru. Obnovovací token Gmailu je šifrovaný pomocí AES-256-GCM a uložený v zabezpečeném HttpOnly cookie prohlížeče; není ukládán do GitHubu ani posílán do JavaScriptu. Připojení je proto vázané na konkrétní prohlížeč a jeho cookie, nesynchronizuje se mezi zařízeními.

Po změně proměnných prostředí spusť nové nasazení. V Jarvisovi zvol **Připojit Gmail** a přihlas se ke správnému Google účtu.
