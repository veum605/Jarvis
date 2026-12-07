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
