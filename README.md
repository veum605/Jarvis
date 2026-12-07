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