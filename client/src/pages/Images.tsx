import { useState } from 'react';
import { api } from '../lib/api';
import { useWorkspace } from '../context/WorkspaceContext';
import { WorkspaceLayout } from '../components/WorkspaceLayout';
import { AlertIcon, Spinner } from '../components/Loader';
import { ImageIcon } from '../components/WorkspaceIcons';

const IDEAS = [
  'A serene mosque courtyard at sunrise, watercolour, blue and gold palette',
  'A student studying under a lantern with books and a telescope, digital art',
  'An abstract geometric pattern inspired by Andalusian tilework, deep blue and gold',
];

export default function ImagesPage() {
  const { aiStatus } = useWorkspace();
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ url: string; prompt: string } | null>(null);

  const available = aiStatus?.imageGeneration !== false;

  const generate = async () => {
    if (!prompt.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await api.generateImage(prompt.trim());
      setResult({ url: response.image.url, prompt: response.image.prompt });
    } catch (generateError) {
      setError(
        generateError instanceof Error
          ? generateError.message
          : 'Image generation failed. The provider may not enable image models for this key.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <WorkspaceLayout>
      <div className="page">
        <header className="page__head">
          <div>
            <h1>AI Image Generation</h1>
            <p>Describe an image and the configured provider generates it. Results are saved to your library.</p>
          </div>
        </header>

        {!available ? (
          <div className="banner banner--warn" role="status">
            <AlertIcon size={18} />
            <div>
              <strong>Image generation is not enabled</strong>
              <p>
                The server reports that the configured provider has no image model available for this key. Chat, documents and
                voice still work.
              </p>
            </div>
          </div>
        ) : null}

        <section className="card">
          <label className="field">
            <span>Prompt</span>
            <textarea
              rows={3}
              maxLength={1000}
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder="Describe the image you want to create…"
            />
          </label>
          <div className="row">
            <button type="button" className="button button--primary" onClick={() => void generate()} disabled={busy || !prompt.trim()}>
              {busy ? <Spinner size={16} /> : <ImageIcon size={16} />}
              {busy ? 'Generating…' : 'Generate image'}
            </button>
            <div className="chips">
              {IDEAS.map((idea) => (
                <button key={idea} type="button" className="chip" onClick={() => setPrompt(idea)}>
                  {idea.slice(0, 42)}…
                </button>
              ))}
            </div>
          </div>
        </section>

        {error ? (
          <div className="banner banner--error" role="alert">
            <AlertIcon size={18} />
            <p>{error}</p>
          </div>
        ) : null}

        {result ? (
          <section className="card">
            <h2>Result</h2>
            <figure className="gallery__item gallery__item--single">
              <img src={result.url} alt={result.prompt} />
              <figcaption>
                <span>{result.prompt}</span>
                <a className="chip-button" href={result.url} download>
                  Download
                </a>
              </figcaption>
            </figure>
          </section>
        ) : null}
      </div>
    </WorkspaceLayout>
  );
}
