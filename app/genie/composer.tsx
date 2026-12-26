'use client';
import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { Icon } from '../ui/icons.tsx';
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
      <div className="tools">
        {microphone.isAvailable && (
          <button
            type="button"
            className="round"
            aria-pressed={microphone.isOn}
            aria-label={microphone.isOn ? 'Stop listening' : 'Speak'}
            title="Speak your order"
            onClick={() => microphone.toggle(language, text)}
          >
            <Icon name="mic" />
          </button>
        )}
        <button
          type="button"
          className="round"
          aria-pressed={aloud}
          aria-label="Read replies aloud"
          title="Read replies aloud"
          onClick={() => {
            setAloud(!aloud);
            if (aloud) window.speechSynthesis?.cancel();
          }}
        >
          <Icon name="sound" />
        </button>
        <label>
          <span className="unseen">Voice language</span>
          <select value={language} onChange={event => setLanguage(event.target.value as VoiceLanguage)}>
            <option value="en-IN">English</option>
            <option value="hi-IN">हिन्दी</option>
          </select>
        </label>
        <span role="status">{microphone.note || (aloud ? 'Replies are read aloud' : '')}</span>
      </div>
      {isReplying ? (
        <button type="button" className="round primary" aria-label="Stop" onClick={onStop}>
          <Icon name="stop" />
        </button>
      ) : (
        <button className="round primary" aria-label="Send" disabled={busy || !text.trim()}>
          <Icon name="send" />
        </button>
      )}
    </form>
  );
}
