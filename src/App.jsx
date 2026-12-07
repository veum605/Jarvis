import { useEffect, useRef, useState } from 'react';
import { Activity, AudioLines, Bot, Command, Cpu, Mic, MicOff, Send, ShieldCheck, Sparkles, Volume2, VolumeX, Wifi, WifiOff } from 'lucide-react';

const welcome = {
  role: 'assistant',
  text: 'Dobrý den. Jsem J.A.R.V.I.S., váš osobní asistent. Základní rozhraní je připraveno. Pro skutečné odpovědi umělé inteligence bude potřeba bezpečně připojit AI službu.'
};

export default function App() {
  const [messages, setMessages] = useState([welcome]);
  const [draft, setDraft] = useState('');
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [status, setStatus] = useState('Rozhraní připraveno');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const recognition = useRef(null);
  const endRef = useRef(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  function speak(text) {
    if (!voiceEnabled || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'cs-CZ';
    const voices = window.speechSynthesis.getVoices();
    const czech = voices.find(v => v.lang?.toLowerCase().startsWith('cs'));
    if (czech) utterance.voice = czech;
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utterance);
  }

  function sendMessage(value = draft) {
    const text = value.trim();
    if (!text) return;
    setMessages(prev => [...prev, { role: 'user', text }]);
    setDraft('');
    const answer = 'Tuto zprávu jsem přijal. Zatím běží základní verze rozhraní bez připojeného AI serveru. V dalším kroku připojíme bezpečný AI backend, aby Jarvis mohl skutečně odpovídat, vyhledávat a pracovat s úkoly.';
    setTimeout(() => {
      setMessages(prev => [...prev, { role: 'assistant', text: answer }]);
      speak(answer);
    }, 350);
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
      setDraft(phrase);
      setStatus('Hlasový příkaz rozpoznán');
      sendMessage(phrase);
    };
    rec.onerror = () => { setStatus('Mikrofon není dostupný nebo nebyl povolen'); setListening(false); };
    rec.onend = () => setListening(false);
    rec.start();
  }

  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand"><div className="brand-mark"><AudioLines size={22}/></div><div><div className="brand-name">J.A.R.V.I.S.</div><div className="brand-sub">PERSONAL INTELLIGENCE SYSTEM</div></div></div>
        <div className="top-status"><span className="pulse-dot"/><span>SYSTÉM ONLINE</span><span className="divider"/> <span className="device-label">WEB INTERFACE 0.1</span></div>
      </header>

      <section className="dashboard">
        <aside className="left-panel">
          <div className="eyebrow"><Command size={14}/> CENTRÁLNÍ ROZHRANÍ</div>
          <div className="orb-wrap">
            <div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="orbit orbit-three"/>
            <div className={'core ' + (listening ? 'listening' : speaking ? 'speaking' : '')}><AudioLines size={54} strokeWidth={1.2}/></div>
            <div className="orb-caption">{listening ? 'NASLOUCHÁM' : speaking ? 'MLUVÍM' : 'JARVIS'}</div>
          </div>
          <div className="system-card">
            <div className="card-title">STAV SYSTÉMU</div>
            <div className="metric"><span><Activity size={15}/> Rozhraní</span><b className="good">AKTIVNÍ</b></div>
            <div className="metric"><span><Cpu size={15}/> AI připojení</span><b className="pending">NEPŘIPOJENO</b></div>
            <div className="metric"><span><ShieldCheck size={15}/> Bezpečnost</span><b className="good">ZÁKLADNÍ</b></div>
            <div className="metric"><span><Wifi size={15}/> Síť</span><b className="good">PŘIPRAVENA</b></div>
          </div>
          <div className="voice-row">
            <div><Volume2 size={17}/><span>Hlasový výstup</span></div>
            <button className={'toggle ' + (voiceEnabled ? 'on' : '')} onClick={() => {setVoiceEnabled(v => !v); window.speechSynthesis?.cancel();}} aria-label="Přepnout hlas"><span/></button>
          </div>
        </aside>

        <section className="chat-panel">
          <div className="chat-heading"><div><div className="eyebrow"><Sparkles size={14}/> OSOBNÍ ASISTENT</div><h1>Dobrý den.</h1><p>Jsem připraven přijímat vaše pokyny.</p></div><div className="chat-avatar"><Bot size={25}/></div></div>
          <div className="messages">
            {messages.map((m, i) => <div className={'message ' + m.role} key={i}><div className="message-icon">{m.role === 'assistant' ? <Bot size={17}/> : 'JM'}</div><div className="bubble"><div className="message-author">{m.role === 'assistant' ? 'J.A.R.V.I.S.' : 'VY'}</div><p>{m.text}</p></div></div>)}
            <div ref={endRef}/>
          </div>
          <div className="composer">
            <button className={'mic-button ' + (listening ? 'active' : '')} onClick={startListening} title="Hlasový příkaz">{listening ? <MicOff/> : <Mic/>}</button>
            <input value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => e.key === 'Enter' && sendMessage()} placeholder="Napište zprávu Jarvisovi…" aria-label="Zpráva pro Jarvise"/>
            <button className="send-button" onClick={() => sendMessage()} aria-label="Odeslat"><Send size={18}/></button>
          </div>
          <div className="composer-note">Hlasové rozpoznávání vyžaduje povolený mikrofon a podporovaný prohlížeč.</div>
        </section>
      </section>
      <footer><span><span className="pulse-dot"/> {status}</span><span>J.A.R.V.I.S. · PRVNÍ VERZE</span></footer>
    </main>
  );
}