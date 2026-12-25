'use client';
import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { type VoiceLanguage, speak, useMicrophone } from './voice.ts';

type Props = {
  busy: boolean;
  isReplying: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
  /** Genie's newest finished reply, for reading aloud. */
  spoken: string;
};

export function Composer({ busy, isReplying, onSend, onStop, spoken }: Props) {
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
        placeholder="What do you feel like eating?"
        enterKeyHint="send"
        onChange={event => setText(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) send(event);
        }}
      />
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
        {microphone.isAvailable && (
          <button type="button" aria-pressed={microphone.isOn} onClick={() => microphone.toggle(language, text)}>
            {microphone.isOn ? 'Stop listening' : 'Speak'}
          </button>
        )}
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
