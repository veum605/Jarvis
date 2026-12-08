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
  const [gmailStatus, setGmailStatus] = useState({ connected: false, email: null });
  const [gmailConfiguration, setGmailConfiguration] = useState({ clientIdConfigured: null, clientSecretConfigured: null });
  const [gmailMessages, setGmailMessages] = useState([]);
  const [selectedGmailMessage, setSelectedGmailMessage] = useState(null);
  const [gmailDetailLoading, setGmailDetailLoading] = useState(false);
  const [gmailLoading, setGmailLoading] = useState(false);
  const [gmailError, setGmailError] = useState('');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const recognition = useRef(null);
  const listeningRef = useRef(false);
  const submitAfterStopRef = useRef(false);
  const transcriptRef = useRef('');
  const restartTimerRef = useRef(null);
  const endRef = useRef(null);
  const audioRef = useRef(null);
  const audioUrlRef = useRef(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, loading]);

  useEffect(() => {
    fetch('/api/gmail/status', { cache: 'no-store' })
      .then(response => response.json())
      .then(data => {
        setGmailStatus({ connected: Boolean(data.connected), email: data.email || null });
        setGmailConfiguration(data.configuration || { clientIdConfigured: false, clientSecretConfigured: false });
      })
      .catch(() => {
        setGmailStatus({ connected: false, email: null });
        setGmailConfiguration({ clientIdConfigured: false, clientSecretConfigured: false });
      });
  }, []);

  useEffect(() => () => {
    listeningRef.current = false;
    window.clearTimeout(restartTimerRef.current);
    recognition.current?.abort();
    audioRef.current?.pause();
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
  }, []);

  async function speak(text) {
    if (!voiceEnabled) return;
    audioRef.current?.pause();
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    window.speechSynthesis?.cancel();
    setSpeaking(false);
    setStatus('Připravuji hlas Kláry…');

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 12000);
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
      if (audioBytes.byteLength < 128) throw new Error('Hlasová služba vrátila prázdný nebo neúplný zvuk.');
      const contentType = response.headers.get('content-type') || 'audio/mpeg';
      const audioBlob = new Blob([audioBytes], { type: contentType });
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
        ? 'Hlasová odpověď se do 12 sekund nepřipravila.'
        : (error?.message || 'Neznámá chyba hlasového výstupu.');
      console.error('Jarvis speech output failed:', error);
      setStatus(`Klára nemluví: ${reason}`);
    }
  }

  async function speakEmail(text) {
    if (!voiceEnabled) {
      setStatus('Nejprve zapněte hlasový výstup.');
      return;
    }
    const cleanText = String(text || '').trim();
    if (!cleanText) return;
    audioRef.current?.pause();
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    window.speechSynthesis?.cancel();
    setSpeaking(false);

    // TTS endpoint accepts up to 1,800 characters per request. Split at sentence
    // boundaries and play every chunk in order so long emails are read completely.
    const sentences = cleanText.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [cleanText];
    const chunks = [];
    let chunk = '';
    for (const sentence of sentences) {
      const part = sentence.trim();
      if (!part) continue;
      if (chunk && (chunk.length + part.length + 1) > 1700) {
        chunks.push(chunk);
        chunk = '';
      }
      if (part.length > 1700) {
        if (chunk) chunks.push(chunk);
        chunk = '';
        for (let i = 0; i < part.length; i += 1700) chunks.push(part.slice(i, i + 1700));
      } else {
        chunk = chunk ? chunk + ' ' + part : part;
      }
    }
    if (chunk) chunks.push(chunk);

    try {
      for (let index = 0; index < chunks.length; index += 1) {
        setStatus(`Klára čte e-mail · část ${index + 1}/${chunks.length}`);
        const response = await fetch('/api/speech', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: chunks[index] }),
          cache: 'no-store'
        });
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          throw new Error(data.error || `Hlasová služba vrátila chybu HTTP ${response.status}.`);
        }
        const bytes = await response.arrayBuffer();
        if (bytes.byteLength < 128) throw new Error('Hlasová služba vrátila prázdný zvuk.');
        const url = URL.createObjectURL(new Blob([bytes], { type: response.headers.get('content-type') || 'audio/mpeg' }));
        audioUrlRef.current = url;
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onplay = () => setSpeaking(true);
        await new Promise((resolve, reject) => {
          audio.onended = resolve;
          audio.onerror = () => reject(new Error('Přehrávání zvuku se nezdařilo.'));
          audio.play().catch(reject);
        });
        URL.revokeObjectURL(url);
        if (audioUrlRef.current === url) audioUrlRef.current = null;
      }
      setSpeaking(false);
      setStatus('Klára dočetla celý e-mail.');
    } catch (error) {
      setSpeaking(false);
      setStatus(`Klára nemůže e-mail přečíst: ${error.message || 'neznámá chyba'}`);
    }
  }

  async function openGmailMessage(id) {
    setGmailDetailLoading(true);
    setGmailError('');
    setSelectedGmailMessage(null);
    try {
      const response = await fetch('/api/gmail/message?id=' + encodeURIComponent(id), { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Celý e-mail se nepodařilo otevřít.');
      setSelectedGmailMessage(data.message || null);
    } catch (error) {
      setGmailError(error.message || 'Nastala chyba při otevírání e-mailu.');
    } finally {
      setGmailDetailLoading(false);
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

  function connectGmail() {
    window.location.href = '/api/gmail/auth';
  }

  async function loadGmailMessages() {
    setGmailLoading(true);
    setGmailError('');
    try {
      const response = await fetch('/api/gmail/messages', { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'E-maily se nepodařilo načíst.');
      setGmailMessages(Array.isArray(data.messages) ? data.messages : []);
    } catch (error) {
      setGmailError(error.message || 'Nastala chyba při načítání Gmailu.');
    } finally {
      setGmailLoading(false);
    }
  }

  async function disconnectGmail() {
    await fetch('/api/gmail/disconnect', { method: 'POST' });
    setGmailStatus({ connected: false, email: null });
    setGmailMessages([]);
    setSelectedGmailMessage(null);
    setGmailError('');
  }

  function startListening() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setStatus('Hlasové rozpoznávání není v tomto prohlížeči dostupné');
      return;
    }

    // Druhé stisknutí mikrofonu ukončí diktování a odešle celou zachycenou otázku.
    if (listeningRef.current) {
      listeningRef.current = false;
      submitAfterStopRef.current = true;
      setListening(false);
      setStatus('Dokončuji rozpoznání celé otázky…');
      recognition.current?.stop();
      return;
    }

    transcriptRef.current = '';
    submitAfterStopRef.current = false;
    listeningRef.current = true;

    const rec = new SpeechRecognition();
    recognition.current = rec;
    rec.lang = 'cs-CZ';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      setListening(true);
      setStatus('Naslouchám – domluvte celou otázku a potom znovu stiskněte mikrofon');
    };
    rec.onresult = event => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const phrase = result?.[0]?.transcript || '';
        if (result.isFinal && phrase.trim()) {
          transcriptRef.current = `${transcriptRef.current} ${phrase.trim()}`.trim();
        } else {
          interim += phrase;
        }
      }
      setStatus(interim.trim()
        ? `Rozpoznávám: ${interim.trim().slice(0, 90)}…`
        : 'Naslouchám dál – otázka se průběžně ukládá');
    };
    rec.onerror = event => {
      if (event.error === 'not-allowed' || event.error === 'audio-capture') {
        listeningRef.current = false;
        submitAfterStopRef.current = false;
        setListening(false);
        setStatus('Mikrofon nemá oprávnění nebo není dostupný');
      } else if (event.error !== 'no-speech') {
        setStatus(`Problém rozpoznávání řeči: ${event.error}`);
      }
    };
    rec.onend = () => {
      if (submitAfterStopRef.current) {
        submitAfterStopRef.current = false;
        const fullQuestion = transcriptRef.current.trim();
        setListening(false);
        if (fullQuestion) {
          setStatus('Celá otázka rozpoznána – odesílám Jarvisovi');
          sendMessage(fullQuestion);
        } else {
          setStatus('Nerozpoznala jsem žádnou řeč. Zkuste to prosím znovu.');
        }
        return;
      }

      // Chrome někdy ukončí rozpoznávání po krátkém tichu. Znovu ho spustíme,
      // dokud uživatel sám nestiskne mikrofon pro dokončení otázky.
      if (listeningRef.current) {
        window.clearTimeout(restartTimerRef.current);
        restartTimerRef.current = window.setTimeout(() => {
          if (!listeningRef.current) return;
          try { rec.start(); } catch {
            setStatus('Obnovuji mikrofon – chvíli prosím počkejte');
          }
        }, 250);
      } else {
        setListening(false);
      }
    };

    try {
      rec.start();
    } catch {
      listeningRef.current = false;
      setListening(false);
      setStatus('Mikrofon se nepodařilo spustit');
    }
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
          <section className="gmail-card">
            <div className="gmail-heading">
              <div><div className="card-title">GMAIL · POUZE ČTENÍ</div><div className="gmail-account">{gmailStatus.connected ? gmailStatus.email : 'Účet není připojen'}</div></div>
              <span className={gmailStatus.connected ? 'gmail-indicator connected' : 'gmail-indicator'}>{gmailStatus.connected ? 'PŘIPOJENO' : 'ODPOJENO'}</span>
            </div>
            {gmailConfiguration.clientIdConfigured === false || gmailConfiguration.clientSecretConfigured === false ? (
              <p className="gmail-error">Nastavení Vercelu: GOOGLE_CLIENT_ID {gmailConfiguration.clientIdConfigured ? 'OK' : 'CHYBÍ'} · GOOGLE_CLIENT_SECRET {gmailConfiguration.clientSecretConfigured ? 'OK' : 'CHYBÍ'}. Doplňte chybějící proměnné pro prostředí Preview a znovu nasaďte aplikaci.</p>
            ) : null}
            {!gmailStatus.connected ? (
              <button className="gmail-button" onClick={connectGmail}>Připojit ge.web3.global@gmail.com</button>
            ) : (
              <div className="gmail-actions">
                <button className="gmail-button" onClick={loadGmailMessages} disabled={gmailLoading}>{gmailLoading ? 'Načítám…' : 'Načíst poslední e-maily'}</button>
                <button className="gmail-disconnect" onClick={disconnectGmail}>Odpojit</button>
              </div>
            )}
            {gmailError && <p className="gmail-error">{gmailError}</p>}
            {gmailMessages.map(message => (
              <article className="gmail-message" key={message.id}>
                <strong>{message.subject}</strong>
                <span>{message.from}</span>
                <p>{message.snippet}</p>
                <small>{message.date}</small>
                <button className="gmail-open-button" onClick={() => openGmailMessage(message.id)}>Otevřít celý e-mail</button>
              </article>
            ))}
            {gmailDetailLoading && <p className="gmail-detail-status">Otevírám celý e-mail…</p>}
            {selectedGmailMessage && (
              <section className="gmail-full-message">
                <div className="gmail-full-heading">
                  <strong>{selectedGmailMessage.subject}</strong>
                  <button className="gmail-disconnect" onClick={() => setSelectedGmailMessage(null)}>Zavřít</button>
                </div>
                <span>Od: {selectedGmailMessage.from}</span>
                <span>Datum: {selectedGmailMessage.date}</span>
                <div className="gmail-full-body">{selectedGmailMessage.body || 'Tato zpráva neobsahuje čitelný text.'}</div>
                <button className="gmail-button" onClick={() => speakEmail(selectedGmailMessage.body)}>Přečíst celý e-mail nahlas</button>
              </section>
            )}
          </section>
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
          <div className="composer-note">Mikrofon vyžaduje povolení v prohlížeči. Hlasový výstup zajišťuje Klára.</div>
        </section>
      </section>
      <footer><span><span className="pulse-dot"/> {status}</span><span>Jarvis · VERZE 0.2</span></footer>
    </main>
  );
}
