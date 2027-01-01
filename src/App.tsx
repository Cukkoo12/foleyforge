import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Settings, Sparkles, Square, Volume2, X } from 'lucide-react';
import { type SoundPatch } from './schema/soundSchema';
import { STARTER_PRESETS } from './presets/starterPresets';
import { livePlayer } from './engine/player';
import { type Take, createTakes } from './engine/variation';
import { downloadPatchAsWav, renderTake, toAudioBuffer } from './engine/takeAudio';
import { generateSoundPatch } from './api/geminiSfx';
import { WaveformCanvas } from './components/WaveformCanvas';
import { TakeCard } from './components/TakeCard';
import { AdvancedMixer } from './components/AdvancedMixer';

const MODELS = [
  'gemini-4-helium',
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
];

// Vite inlines VITE_* values into the bundle, so the .env key is read in dev only:
// a production build must never carry it.
const DEV_API_KEY: string = import.meta.env.DEV ? (import.meta.env.VITE_GEMINI_API_KEY ?? '') : '';

export default function App() {
  const [takes, setTakes] = useState<Take[]>(() => createTakes(STARTER_PRESETS[0]));
  const [selectedId, setSelectedId] = useState('original');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [prompt, setPrompt] = useState('');
  const [refineMode, setRefineMode] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [volume, setVolume] = useState(0.8);
  const [apiKey, setApiKey] = useState(() => sessionStorage.getItem('ff_api_key') || DEV_API_KEY);
  const [model, setModel] = useState<string>(
    () => sessionStorage.getItem('ff_model') || import.meta.env.VITE_GEMINI_MODEL || MODELS[0]
  );

  const playRequest = useRef(0);
  const generation = useRef<AbortController | null>(null);

  const selected = takes.find((t) => t.id === selectedId) ?? takes[0];
  const selectedNumber = takes.indexOf(selected) + 1;

  const stop = useCallback(() => {
    playRequest.current++;
    livePlayer.stop();
    setPlayingId(null);
  }, []);

  const play = useCallback(async (take: Take) => {
    const request = ++playRequest.current;
    setSelectedId(take.id);
    const audio = await renderTake(take.patch);
    // Rendering takes a moment; a newer Play or Stop wins.
    if (request !== playRequest.current) return;
    setPlayingId(take.id);
    livePlayer.play(toAudioBuffer(audio), () => setPlayingId(null));
  }, []);

  const loadPatch = (patch: SoundPatch) => {
    const next = createTakes(patch);
    setTakes(next);
    void play(next[0]);
  };

  // Space previews the selected take, unless a control needs the key itself.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.code !== 'Space' || e.repeat || el.matches('input, select, textarea')) return;
      if (el.matches('button:focus-visible, summary:focus-visible')) return;
      e.preventDefault();
      if (playingId) stop();
      else void play(selected);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [play, playingId, selected, stop]);

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || isGenerating) return;
    const controller = new AbortController();
    generation.current = controller;
    setError(null);
    setIsGenerating(true);

    try {
      const result = await generateSoundPatch({
        apiKey,
        model,
        prompt: prompt.trim(),
        currentPatch: selected.patch,
        refineMode,
        signal: controller.signal,
        onStatus: setStatus,
      });
      setStatus(`${result.model} · seed ${result.patch.seed.toString(16).toUpperCase()} · ${(result.elapsedMs / 1000).toFixed(1)}s`);
      loadPatch(result.patch);
    } catch (err) {
      setStatus('');
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : 'Could not generate the sound.');
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const saveSettings = (nextKey: string, nextModel: string) => {
    setApiKey(nextKey);
    setModel(nextModel);
    sessionStorage.setItem('ff_api_key', nextKey);
    sessionStorage.setItem('ff_model', nextModel);
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-dot" />
          <div>
            <h1>FoleyForge</h1>
            <span className="subtitle">Describe a sound, get three takes</span>
          </div>
        </div>

        <div className="topbar-actions">
          <label className="volume" title="Listening volume (does not change exported files)">
            <Volume2 size={16} />
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              aria-label="Listening volume"
              onChange={(e) => {
                const next = Number(e.target.value);
                setVolume(next);
                livePlayer.setVolume(next);
              }}
            />
          </label>
          <button type="button" className="btn" onClick={stop} disabled={!playingId}>
            <Square size={15} /> Stop
          </button>
          <button
            type="button"
            className={`btn btn-ghost ${showSettings ? 'active' : ''}`}
            aria-expanded={showSettings}
            onClick={() => setShowSettings((v) => !v)}
          >
            <Settings size={15} /> API / Model
          </button>
        </div>
      </header>

      {showSettings && (
        <section className="settings-panel">
          <div className="settings-row">
            <label>
              <span>Gemini API key (kept in this browser tab only)</span>
              <input
                type="password"
                autoComplete="off"
                placeholder="Paste your key from Google AI Studio"
                value={apiKey}
                onChange={(e) => saveSettings(e.target.value, model)}
              />
            </label>
            <label>
              <span>Preferred model (others are used if it is busy)</span>
              <select value={model} onChange={(e) => saveSettings(apiKey, e.target.value)}>
                {Array.from(new Set([...MODELS, model])).map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </label>
          </div>
        </section>
      )}

      <main>
        <form className="prompt-bar" onSubmit={handleGenerate}>
          <div className="segmented" role="group" aria-label="Generation mode">
            <button type="button" aria-pressed={!refineMode} onClick={() => setRefineMode(false)}>
              New
            </button>
            <button type="button" aria-pressed={refineMode} onClick={() => setRefineMode(true)}>
              Refine
            </button>
          </div>
          <input
            type="text"
            className="prompt-input"
            aria-label="Sound description"
            placeholder={
              refineMode
                ? `Change Take ${selectedNumber}, e.g. heavier, darker, more metallic`
                : 'Describe a sound, e.g. rusty dungeon gate creaking open'
            }
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
          />
          {isGenerating ? (
            <button type="button" className="btn" onClick={() => generation.current?.abort()}>
              <X size={16} /> Cancel
            </button>
          ) : (
            <button type="submit" className="btn btn-primary" disabled={!prompt.trim()}>
              <Sparkles size={16} /> Generate
            </button>
          )}
        </form>

        {error && <div className="error-banner" role="alert">{error}</div>}
        <p className="status-line" aria-live="polite">{status}</p>

        <section className="preset-strip">
          <span className="strip-label">Examples:</span>
          {STARTER_PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              className={`chip ${selected.patch.name === preset.name ? 'active' : ''}`}
              disabled={isGenerating}
              onClick={() => {
                setStatus('');
                loadPatch(preset);
              }}
            >
              {preset.name}
            </button>
          ))}
        </section>

        <section className="studio-stage">
          <div className="stage-header">
            <div>
              <h2>{selected.patch.name}</h2>
              <p className="patch-desc">{selected.patch.description}</p>
            </div>
          </div>
          <WaveformCanvas isPlaying={playingId !== null} />
        </section>

        <section className="takes" aria-label="Takes">
          {takes.map((take, idx) => (
            <TakeCard
              key={take.id}
              take={take}
              number={idx + 1}
              selected={take.id === selected.id}
              playing={take.id === playingId}
              onPlay={() => void play(take)}
              onStop={stop}
              onDownload={() => void downloadPatchAsWav(take.patch, `take ${idx + 1} ${take.label}`)}
            />
          ))}
        </section>

        <AdvancedMixer
          title={`Take ${selectedNumber}: ${selected.label}`}
          patch={selected.patch}
          onChange={(patch) =>
            setTakes((prev) => prev.map((t) => (t.id === selected.id ? { ...t, patch } : t)))
          }
        />
      </main>
    </div>
  );
}
