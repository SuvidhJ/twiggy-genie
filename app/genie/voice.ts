'use client';
// Voice in and out, with what the browser already has: nothing to install and nothing to pay for.
import { useEffect, useRef, useState } from 'react';

export type VoiceLanguage = 'en-IN' | 'hi-IN';

const NOTES: Record<string, string> = {
  'not-allowed': 'The microphone is blocked. Allow it in the address bar, or type instead.',
  'service-not-allowed': 'This browser does not allow voice here. Please type instead.',
  'no-speech': 'I did not hear anything. Please try again.',
  'audio-capture': 'No microphone was found. Please type instead.',
  network: 'Voice needs an internet connection. Please type instead.',
};
const FAILED = 'Voice did not work. Please type instead.';

/** What you say goes into the message box and is never sent by itself, so a misheard "yes" cannot place an order. */
export function useMicrophone(onWords: (text: string) => void) {
  const [isAvailable, setAvailable] = useState(false);
  const [isOn, setOn] = useState(false);
  const [note, setNote] = useState('');
  const current = useRef<any>(null);

  useEffect(() => {
    setAvailable('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);
    return () => current.current?.abort();
  }, []);

  /** `before` is what was already typed: the words are added to it. */
  function toggle(language: VoiceLanguage, before: string) {
    if (current.current) return current.current.stop(); // the words heard so far still arrive
    window.speechSynthesis?.cancel(); // or Genie would hear its own voice
    const Recognition = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
    const recognition = new Recognition();
    current.current = recognition;
    const isCurrent = () => current.current === recognition;
    Object.assign(recognition, { lang: language, interimResults: true, continuous: false });
    recognition.onresult = ({ results }: any) => {
      if (!isCurrent()) return;
      const heard = Array.from(results as any[], result => result[0].transcript.trim());
      onWords([before.trim(), ...heard].filter(Boolean).join(' ').slice(0, 1000));
    };
    recognition.onerror = ({ error }: any) => {
      if (isCurrent() && error !== 'aborted') setNote(NOTES[error] ?? FAILED);
    };
    recognition.onend = () => {
      if (isCurrent()) {
        current.current = null;
        setOn(false);
      }
    };
    setNote('');
    try {
      recognition.start();
      setOn(true);
    } catch {
      current.current = null;
      setNote(FAILED);
    }
  }

  /** On Send: words that arrive late are ignored. */
  function drop() {
    const recognition = current.current;
    current.current = null;
    recognition?.abort();
    setOn(false);
  }
  return { isAvailable, isOn, note, toggle, drop };
}

/** Up to 400 characters, and whole sentences when there is one. */
const shorten = (text: string) =>
  text.length <= 400 ? text : (/^[^]*[.!?।]/.exec(text.slice(0, 400))?.[0] ?? text.slice(0, 400).replace(/\S*$/, ''));

/** Reads a reply aloud, in Hindi when it is written in Hindi. */
export function speak(text: string, language: VoiceLanguage) {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const words = text
    .replace(/₹\s?([\d,]+)/g, '$1 rupees')
    .replace(/\((?:(?:D|R)\d+|ord_\w+)\)|\bord_\w+/g, '')
    .replace(/[*_#·]/g, ' ');
  const utterance = new SpeechSynthesisUtterance(shorten(words));
  utterance.lang = /[\u0904-\u0939]/.test(text) ? 'hi-IN' : language;
  window.speechSynthesis.speak(utterance);
}
