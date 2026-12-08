import React, { useEffect, useRef, useState } from 'react';
import { Activity, AudioLines, Bot, Command, Cpu, Mic, MicOff, Send, ShieldCheck, Sparkles, Volume2, Wifi } from 'lucide-react';

const welcome = {
  role: 'assistant',
  text: 'Dobrý den. Jsem Jarvis, vaše osobní digitální asistentka. Rozhraní je připravené. Napište mi zprávu nebo použijte mikrofon. Pro živé odpovědi musí být aplikace nasazená a musí mít bezpečně nastavený OpenAI API klíč.'
};

function normalizeAssistantText(value) {
  return value
    .replace(/\bJ\s*\.?\s*A\s*\.?\s*R\s*\.?\s*V\s*\.?\s*I\s*\.?\s*S\s*\.?/gi, 'Jarvis')
    .replace(/tvůj osobní digitální asistent/gi, 'vaše osobní digitální asistentka')
    .replace(/tvůj osobní asistent/gi, 'vaše osobní asistentka');
}

export default function App() {
  const [messages, setMessages] = useState([welcome]);
  // User-approved memory is stored locally in this browser, never in the public repository.
  const [memory, setMemory] = useState(() => {
    const defaults = ['Jméno uživatele je Jiří.'];
    try {
      const saved = JSON.parse(window.localStorage.getItem('jarvis.memory.v1') || '[]');
      const stored = Array.isArray(saved) ? saved.filter(item => typeof item === 'string') : [];
      return [...new Set([...defaults, ...stored])].slice(-20);
    } catch {
      return defaults;
    }
  });
  const [draft, setDraft] = useState('');
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('Rozhraní připraveno');
  const [aiReady, setAiReady] = useState(null);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const recognition = useRef(null);
  const endRef = useRef(null);
  const audioRef = useRef(null);
  const audioUrlRef = useRef(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, loading]);

  useEffect(() => () => {
    audioRef.current?.pause();
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
  }, []);

  async function speak(text) {
    if (!voiceEnabled) return;
    audioRef.current?.pause();
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    window.speechSynthesis?.cancel();
    setSpeaking(false);
    setStatus('Připravuji český ženský hlas…');

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch('/api/speech', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text.slice(0, 1800) }),
        signal: controller.signal,
        cache: 'no-store'
      });
      window.clearTimeout(timeoutId);
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `Hlasová služba vrátila chybu HTTP ${response.status}.`);
      }

      const audioBytes = await response.arrayBuffer();
      if (audioBytes.byteLength < 44) throw new Error('Hlasová služba vrátila neúplný WAV soubor.');
      const signature = String.fromCharCode(...new Uint8Array(audioBytes, 0, 4));
      const waveType = String.fromCharCode(...new Uint8Array(audioBytes, 8, 4));
      if (signature !== 'RIFF' || waveType !== 'WAVE') {
        throw new Error('Server neposlal platný WAV zvuk. Zkontrolujte nasazení hlasové služby.');
      }
      const audioBlob = new Blob([audioBytes], { type: 'audio/wav' });
      const audioUrl = URL.createObjectURL(audioBlob);
      audioUrlRef.current = audioUrl;
      const audio = new Audio();
      audioRef.current = audio;
      audio.preload = 'auto';
      audio.src = audioUrl;
      audio.onplay = () => { setSpeaking(true); setStatus('Klára mluví'); };
      audio.onended = () => {
        setSpeaking(false);
        URL.revokeObjectURL(audioUrl);
        if (audioUrlRef.current === audioUrl) audioUrlRef.current = null;
        setStatus('Klára domluvila – připravena');
      };
      audio.onerror = () => {
        setSpeaking(false);
        setStatus('Zvuk byl vytvořen, ale prohlížeč jej nedokázal přehrát. Zkontrolujte výstup zvuku.');
      };
      setStatus('Ženský hlas připraven – spouštím přehrávání…');
      await audio.play();
    } catch (error) {
      window.clearTimeout(timeoutId);
      setSpeaking(false);
      const reason = error?.name === 'AbortError'
        ? 'Hlasová odpověď se do 8 sekund nepřipravila.'
        : (error?.message || 'Neznámá chyba hlasového výstupu.');
      console.error('Jarvis Gemini speech output failed:', error);
      // Fallback to the computer's installed Czech speech voice if Gemini TTS is unavailable.
      const synth = window.speechSynthesis;
      if (synth && typeof SpeechSynthesisUtterance !== 'undefined') {
        const voices = synth.getVoices();
        const czechVoice = voices.find(voice => /^cs(-|_)/i.test(voice.lang) && /vlasta|zuzana|jana|iveta|tereza|barbora|eliška|eliska|lucie|kateřina|katerina|female|žensk/i.test(voice.name));
        if (czechVoice) {
          const utterance = new SpeechSynthesisUtterance(text);
          utterance.voice = czechVoice;
          utterance.lang = czechVoice.lang || 'cs-CZ';
          utterance.rate = 0.96;
          utterance.pitch = 1.04;
          utterance.onstart = () => { setSpeaking(true); setStatus('Klára mluví – záložní český hlas počítače'); };
          utterance.onend = () => { setSpeaking(false); setStatus('Klára domluvila – připravena'); };
          utterance.onerror = () => { setSpeaking(false); setStatus(`Klára nemluví: Gemini TTS selhalo a záložní hlas se nepodařilo spustit. ${reason}`); };
          synth.cancel();
          synth.speak(utterance);
          return;
        }
      }
      setStatus(`Klára nemluví: Gemini TTS selhalo a počítač nenabízí rozpoznaný český ženský hlas. ${reason}`);
    }
  }

  async function sendMessage(value = draft) {
    const text = value.trim();
    if (!text || loading) return;
    const nextMessages = [...messages, { role: 'user', text }];
    let nextMemory = memory;
    // Save only explicit "remember this" requests; never store credentials or recovery secrets.
    const asksToRemember = /zapamatuj|pamatuj si|ulož si/i.test(text);
    const looksSensitive = /(heslo|password|api[ _-]?key|obnovovací fráze|seed phrase|soukromý klíč|private key)/i.test(text);
    if (asksToRemember && !looksSensitive) {
      // Convert common identity statements into clear, reusable memory facts.
      const nameMatch = text.match(/(?:jmenuji se|mé jméno je|moje jméno je)\s+([\p{L}][\p{L}'’-]*)/iu);
      const languageMatch = text.match(/(?:mluv|komunikuj|odpovídej)\s+(?:se mnou\s+)?(česky|slovensky|anglicky)/iu);
      const facts = [];
      if (nameMatch) facts.push(`Jméno uživatele je ${nameMatch[1]}.`);
      if (languageMatch) facts.push(`Preferovaný jazyk komunikace je ${languageMatch[1]}.`);
      if (!facts.length) facts.push(text.replace(/^.*?(?:zapamatuj(?:\s+si)?|pamatuj\s+si|ulož\s+si)[,:\s]*/iu, '').trim().slice(0, 1200));
      nextMemory = [...memory.filter(item => !facts.includes(item)), ...facts].filter(Boolean).slice(-20);
      try {
        window.localStorage.setItem('jarvis.memory.v1', JSON.stringify(nextMemory));
        setMemory(nextMemory);
      } catch {
        setStatus('Paměť nelze uložit v tomto prohlížeči');
      }
    }
    setMessages(nextMessages);
    setDraft('');
    setLoading(true);
    setStatus('Jarvis přemýšlí…');
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextMessages
            .filter(m => m.role === 'user' || m.role === 'assistant')
            .slice(-20)
            .map(({ role, text }) => ({ role, text })),
          memory: nextMemory
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Požadavek se nepodařilo dokončit.');
      const answer = normalizeAssistantText(data.reply || 'Omlouvám se, nedostala jsem textovou odpověď.');
      setMessages(prev => [...prev, { role: 'assistant', text: answer }]);
      setAiReady(true);
      setStatus('AI asistent připraven');
      speak(answer);
    } catch (error) {
      const message = error.message || 'Došlo k chybě spojení.';
      setMessages(prev => [...prev, { role: 'assistant', text: message }]);
      setAiReady(false);
      setStatus('AI služba vyžaduje nastavení');
    } finally {
      setLoading(false);
    }
  }

  function startListening() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setStatus('Hlasové rozpoznávání není v tomto prohlížeči dostupné');
      return;
    }
    if (listening) {
      recognition.current?.stop();
      setListening(false);
      return;
    }
    const rec = new SpeechRecognition();
    recognition.current = rec;
    rec.lang = 'cs-CZ';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onstart = () => { setListening(true); setStatus('Poslouchám…'); };
    rec.onresult = event => {
      const phrase = event.results?.[0]?.[0]?.transcript || '';
      setStatus('Hlasový příkaz rozpoznán');
      sendMessage(phrase);
    };
    rec.onerror = () => { setStatus('Mikrofon není dostupný nebo nebyl povolen'); setListening(false); };
    rec.onend = () => setListening(false);
    try { rec.start(); } catch { setListening(false); setStatus('Mikrofon se nepodařilo spustit'); }
  }

  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand"><div className="brand-mark"><AudioLines size={22}/></div><div><div className="brand-name">Jarvis</div><div className="brand-sub">PERSONAL INTELLIGENCE SYSTEM</div></div></div>
        <div className="top-status"><span className="pulse-dot"/><span>SYSTÉM ONLINE</span><span className="divider"/> <span className="device-label">WEB INTERFACE 0.2</span></div>
      </header>

      <section className="dashboard">
        <aside className="left-panel">
          <div className="eyebrow"><Command size={14}/> CENTRÁLNÍ ROZHRANÍ</div>
          <div className="orb-wrap">
            <div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="orbit orbit-three"/>
            <div className={'core ' + (listening ? 'listening' : speaking ? 'speaking' : '')}><AudioLines size={54} strokeWidth={1.2}/></div>
            <div className="orb-caption">{listening ? 'NASLOUCHÁM' : speaking ? 'MLUVÍM' : loading ? 'PŘEMÝŠLÍM' : 'JARVIS'}</div>
          </div>
          <div className="system-card">
            <div className="card-title">STAV SYSTÉMU</div>
            <div className="metric"><span><Activity size={15}/> Rozhraní</span><b className="good">AKTIVNÍ</b></div>
            <div className="metric"><span><Cpu size={15}/> AI připojení</span><b className={aiReady === true ? 'good' : 'pending'}>{aiReady === true ? 'PŘIPRAVENO' : aiReady === false ? 'VYŽADUJE NASTAVENÍ' : 'NEOVĚŘENO'}</b></div>
            <div className="metric"><span><ShieldCheck size={15}/> Klíč API</span><b className="good" title="API klíč je uložený v zabezpečeném prostředí hostingu, ne ve zdrojovém kódu.">BEZPEČNĚ V HOSTINGU</b></div>
            <div className="metric"><span><Wifi size={15}/> Síť</span><b className="good">PŘIPRAVENA</b></div>
          </div>
          <div className="voice-row">
            <div><Volume2 size={17}/><span>Hlasový výstup</span></div>
            <button className={'toggle ' + (voiceEnabled ? 'on' : '')} onClick={() => { const next = !voiceEnabled; setVoiceEnabled(next); if (!next) { audioRef.current?.pause(); setSpeaking(false); } }} aria-label="Přepnout hlas"><span/></button>
          </div>
        </aside>

        <section className="chat-panel">
          <div className="chat-heading"><div><div className="eyebrow"><Sparkles size={14}/> OSOBNÍ ASISTENT</div><h1>Dobrý den.</h1><p>Jsem připravená přijímat vaše pokyny.</p></div><div className="chat-avatar"><Bot size={25}/></div></div>
          <div className="messages">
            {messages.map((m, i) => <div className={'message ' + m.role} key={i}><div className="message-icon">{m.role === 'assistant' ? <Bot size={17}/> : 'JM'}</div><div className="bubble"><div className="message-author">{m.role === 'assistant' ? 'Jarvis' : 'VY'}</div><p>{m.text}</p></div></div>)}
            {loading && <div className="message assistant"><div className="message-icon"><Bot size={17}/></div><div className="bubble"><div className="message-author">Jarvis</div><p>Pracuji na odpovědi…</p></div></div>}
            <div ref={endRef}/>
          </div>
          <div className="composer">
            <button className={'mic-button ' + (listening ? 'active' : '')} onClick={startListening} title="Hlasový příkaz">{listening ? <MicOff/> : <Mic/>}</button>
            <input value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => e.key === 'Enter' && sendMessage()} placeholder="Napište zprávu Jarvisovi…" aria-label="Zpráva pro Jarvise" disabled={loading}/>
            <button className="send-button" onClick={() => sendMessage()} aria-label="Odeslat" disabled={loading}><Send size={18}/></button>
          </div>
          <div className="composer-note">Mikrofon vyžaduje povolení v prohlížeči. Hlasový výstup zajišťuje Klára přes Gemini TTS.</div>
        </section>
      </section>
      <footer><span><span className="pulse-dot"/> {status}</span><span>Jarvis · VERZE 0.2</span></footer>
    </main>
  );
}
