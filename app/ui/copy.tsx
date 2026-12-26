'use client';
import { useState } from 'react';

/** Something to copy, with its button. */
export function Copy({ name, text, block = false }: { name: string; text: string; block?: boolean }) {
  const [label, setLabel] = useState('Copy');
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => setLabel('Copied'),
      () => setLabel('Select it and copy'),
    );
  return (
    <div className="copy">
      {block ? <pre>{text}</pre> : <code>{text}</code>}
      <button type="button" onClick={copy} aria-label={`${label} ${name}`}>
        {label}
      </button>
    </div>
  );
}
