import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { GeneratedImage, UploadRecord } from '../lib/types';
import { WorkspaceLayout } from '../components/WorkspaceLayout';
import { AlertIcon, Spinner } from '../components/Loader';
import { DownloadIcon, ImageIcon, PaperclipIcon, TrashIcon } from '../components/WorkspaceIcons';

export default function LibraryPage() {
  const [uploads, setUploads] = useState<UploadRecord[]>([]);
  const [images, setImages] = useState<GeneratedImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      const response = await api.library();
      setUploads(response.uploads);
      setImages(response.images);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Your library could not load.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const removeUpload = async (id: string) => {
    try {
      await api.deleteUpload(id);
      setUploads((current) => current.filter((item) => item.id !== id));
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'The file could not be deleted.');
    }
  };

  const removeImage = async (id: string) => {
    try {
      await api.deleteImage(id);
      setImages((current) => current.filter((item) => item.id !== id));
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'The image could not be deleted.');
    }
  };

  return (
    <WorkspaceLayout>
      <div className="page">
        <header className="page__head">
          <div>
            <h1>Library</h1>
            <p>Files you uploaded and images generated in this account.</p>
          </div>
        </header>

        {error ? (
          <div className="banner banner--error" role="alert">
            <AlertIcon size={18} />
            <p>{error}</p>
          </div>
        ) : null}

        {loading ? (
          <div className="page__loading">
            <Spinner />
          </div>
        ) : (
          <div className="stack">
            <section className="card">
              <h2>
                <PaperclipIcon size={18} /> Uploaded files
              </h2>
              {uploads.length === 0 ? (
                <p className="muted">No uploads yet. Attach an image or document in a chat to store it here.</p>
              ) : (
                <ul className="list list--compact">
                  {uploads.map((upload) => (
                    <li key={upload.id} className="list__item">
                      <span>
                        <strong>{upload.name}</strong>
                        <small>
                          {upload.kind} · {Math.max(1, Math.round(upload.size / 1024))} KB ·{' '}
                          {new Date(upload.createdAt).toLocaleDateString()}
                        </small>
                      </span>
                      <span className="list__actions">
                        <a className="icon-button" href={upload.url} target="_blank" rel="noreferrer" aria-label="Download file">
                          <DownloadIcon size={15} />
                        </a>
                        <button type="button" className="icon-button" onClick={() => void removeUpload(upload.id)} aria-label="Delete file">
                          <TrashIcon size={15} />
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="card">
              <h2>
                <ImageIcon size={18} /> Generated images
              </h2>
              {images.length === 0 ? (
                <p className="muted">
                  No generated images yet. Use <a href="/images">AI Image Generation</a> to create one.
                </p>
              ) : (
                <div className="gallery">
                  {images.map((image) => (
                    <figure key={image.id} className="gallery__item">
                      <img src={image.url} alt={image.prompt} loading="lazy" />
                      <figcaption>
                        <span>{image.prompt}</span>
                        <span className="list__actions">
                          <a className="icon-button" href={image.url} download aria-label="Download image">
                            <DownloadIcon size={15} />
                          </a>
                          <button type="button" className="icon-button" onClick={() => void removeImage(image.id)} aria-label="Delete image">
                            <TrashIcon size={15} />
                          </button>
                        </span>
                      </figcaption>
                    </figure>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </WorkspaceLayout>
  );
}
