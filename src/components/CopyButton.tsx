import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface CopyButtonProps {
  label: string;
  getText: () => string | Promise<string>;
}

export function CopyButton({ label, getText }: CopyButtonProps) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(await getText());
      setState('copied');
    } catch (err) {
      console.warn('[FoleyForge] Copy failed:', err);
      setState('failed');
    }
    window.setTimeout(() => setState('idle'), 1500);
  };

  return (
    <button type="button" className="btn" onClick={() => void copy()}>
      {state === 'copied' ? <Check size={15} /> : <Copy size={15} />}
      {state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : label}
    </button>
  );
}
