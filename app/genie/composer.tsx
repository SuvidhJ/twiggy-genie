'use client';
import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { type VoiceLanguage, speak, useMicrophone } from './voice.ts';

type Props = {
  busy: boolean;
  isReplying: boolean;
  placeholder: string;
  onSend: (text: string) => void;
  onStop: () => void;
  /** Genie's newest finished reply, for reading aloud. */
  spoken: string;
};

export function Composer({ busy, isReplying, placeholder, onSend, onStop, spoken }: Props) {
  const [text, setText] = useState('');
  const [language, setLanguage] = useState<VoiceLanguage>('en-IN');
  const [aloud, setAloud] = useState(false);
  const microphone = useMicrophone(setText);
  const already = useRef(spoken);
  useEffect(() => {
    if (aloud && spoken && spoken !== already.current) speak(spoken, language);
    already.current = spoken || already.current;
  }, [aloud, spoken, language]);

  function send(event: FormEvent | KeyboardEvent) {
    event.preventDefault();
    if (busy || !text.trim()) return;
    microphone.drop();
    onSend(text);
    setText('');
  }

  return (
    <form className="composer" onSubmit={send}>
      <label className="unseen" htmlFor="message">
        Message to Genie
      </label>
      <textarea
        id="message"
        rows={1}
        maxLength={1000}
        value={text}
        placeholder={placeholder}
        enterKeyHint="send"
        onChange={event => setText(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) send(event);
        }}
      />
      {microphone.isAvailable && (
        <button
          type="button"
          className="mic"
          aria-pressed={microphone.isOn}
          aria-label={microphone.isOn ? 'Stop listening' : 'Speak'}
          onClick={() => microphone.toggle(language, text)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
            <path
              d="M6 11a6 6 0 0 0 12 0M12 17v4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </button>
      )}
      {isReplying ? (
        <button type="button" className="primary" onClick={onStop}>
          Stop
        </button>
      ) : (
        <button className="primary" disabled={busy}>
          Send
        </button>
      )}
      <div className="voice">
        <button
          type="button"
          aria-pressed={aloud}
          onClick={() => {
            setAloud(!aloud);
            if (aloud) window.speechSynthesis?.cancel();
          }}
        >
          Read aloud{aloud ? ': on' : ''}
        </button>
        <label>
          <span className="unseen">Voice language</span>
          <select value={language} onChange={event => setLanguage(event.target.value as VoiceLanguage)}>
            <option value="en-IN">English</option>
            <option value="hi-IN">हिन्दी</option>
          </select>
        </label>
        <span role="status">{microphone.note}</span>
      </div>
    </form>
  );
}
