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
  const [draft, setDraft] = useState('');
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('Rozhraní připraveno');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [availableVoices, setAvailableVoices] = useState([]);
  const recognition = useRef(null);
  const endRef = useRef(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, loading]);

  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    const loadVoices = () => setAvailableVoices(window.speechSynthesis.getVoices());
    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
  }, []);

  function speak(text) {
    if (!voiceEnabled || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();

    // Zkratku Jarvis převádíme na běžné jméno Jarvis, aby ji hlas nehláskoval.
    const spokenText = text.replace(/\bJ\s*\.?\s*A\s*\.?\s*R\s*\.?\s*V\s*\.?\s*I\s*\.?\s*S\s*\.?/gi, 'Jarvis');
    const utterance = new SpeechSynthesisUtterance(spokenText);
    const femaleHint = /female|woman|zira|hazel|susan|jenny|aria|sonia|natasha|eva|katja|katerina|lucia|jana|tereza|zuzana|vlasta|iva|iveta|eli[sš]ka|lenka|petra|barbora|microsoft\s*(?:vlasta|helena)|google.*female/i;

    // Výběr je záměrně omezen na rozpoznatelně ženské hlasy. Pokud žádný není,
    // Jarvis raději nebude mluvit mužským hlasem.
    // Použijeme výhradně český ženský hlas. Anglický hlas nesmí být náhradou,
    // protože by český text četl s anglickou výslovností.
    const voicesNow = window.speechSynthesis.getVoices();
    const voices = voicesNow.length ? voicesNow : availableVoices;
    const czechFemale = voices.find(v =>
      v.lang?.toLowerCase().startsWith('cs') && femaleHint.test(v.name)
    );

    if (!czechFemale) {
      setStatus('Český ženský hlas není v zařízení dostupný. Nainstalujte český ženský hlas ve Windows a obnovte stránku.');
      return;
    }

    utterance.voice = czechFemale;
    utterance.lang = 'cs-CZ';
    utterance.rate = 0.96;
    utterance.pitch = 1.08;

    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utterance);
  }

  async function sendMessage(value = draft) {
    const text = value.trim();
    if (!text || loading) return;
    const nextMessages = [...messages, { role: 'user', text }];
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
            .map(({ role, text }) => ({ role, text }))
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Požadavek se nepodařilo dokončit.');
      const answer = normalizeAssistantText(data.reply || 'Omlouvám se, nedostala jsem textovou odpověď.');
      setMessages(prev => [...prev, { role: 'assistant', text: answer }]);
      setStatus('AI asistent připraven');
      speak(answer);
    } catch (error) {
      const message = error.message || 'Došlo k chybě spojení.';
      setMessages(prev => [...prev, { role: 'assistant', text: message }]);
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
            <div className="metric"><span><Cpu size={15}/> AI připojení</span><b className={status === 'AI asistent připraven' ? 'good' : 'pending'}>{status === 'AI asistent připraven' ? 'PŘIPRAVENO' : 'VYŽADUJE NASTAVENÍ'}</b></div>
            <div className="metric"><span><ShieldCheck size={15}/> Klíč API</span><b className="pending">MIMO KÓD</b></div>
            <div className="metric"><span><Wifi size={15}/> Síť</span><b className="good">PŘIPRAVENA</b></div>
          </div>
          <div className="voice-row">
            <div><Volume2 size={17}/><span>Hlasový výstup</span></div>
            <button className={'toggle ' + (voiceEnabled ? 'on' : '')} onClick={() => {setVoiceEnabled(v => !v); window.speechSynthesis?.cancel();}} aria-label="Přepnout hlas"><span/></button>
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
          <div className="composer-note">Mikrofon vyžaduje povolení v prohlížeči. Hlas závisí na hlasech dostupných v zařízení.</div>
        </section>
      </section>
      <footer><span><span className="pulse-dot"/> {status}</span><span>Jarvis · VERZE 0.2</span></footer>
    </main>
  );
}
