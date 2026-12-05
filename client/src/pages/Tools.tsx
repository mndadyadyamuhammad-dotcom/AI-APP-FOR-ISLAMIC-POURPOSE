import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWorkspace } from '../context/WorkspaceContext';
import { WorkspaceLayout } from '../components/WorkspaceLayout';
import { AlertIcon } from '../components/Loader';
import {
  BrainIcon,
  FolderIcon,
  ImageIcon,
  MicIcon,
  PaperclipIcon,
  ShieldCheckIcon,
  SparklesIcon,
} from '../components/WorkspaceIcons';

export default function ToolsPage() {
  const { aiStatus, prefs } = useWorkspace();
  const navigate = useNavigate();
  const [speech, setSpeech] = useState(false);

  useEffect(() => {
    const scope = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
    setSpeech(Boolean(scope.SpeechRecognition || scope.webkitSpeechRecognition));
  }, []);

  const tools = [
    {
      id: 'chat',
      icon: <SparklesIcon size={20} />,
      title: 'AI chat and study help',
      status: aiStatus?.configured ? `Connected · ${aiStatus.provider}` : 'Waiting for an API key',
      ok: Boolean(aiStatus?.configured),
      body: 'Ask questions, get step-by-step mathematics and science explanations, and work through programming problems.',
      action: 'Open chat',
      to: '/chat',
    },
    {
      id: 'images',
      icon: <ImageIcon size={20} />,
      title: 'Image generation',
      status: aiStatus?.imageGeneration === false ? 'No image model on this key' : 'Available',
      ok: aiStatus?.imageGeneration !== false,
      body: 'Generate images from a written description. Results are stored privately in your library.',
      action: 'Generate an image',
      to: '/images',
    },
    {
      id: 'documents',
      icon: <PaperclipIcon size={20} />,
      title: 'Document and image analysis',
      status: 'Available in chat',
      ok: true,
      body: 'Attach a PDF, image, or code file to a message and the assistant reads it directly. Text files become context.',
      action: 'Attach in chat',
      to: '/chat',
    },
    {
      id: 'voice',
      icon: <MicIcon size={20} />,
      title: 'Voice input and spoken replies',
      status: speech ? 'Microphone supported in this browser' : 'Browser does not support speech recognition',
      ok: speech,
      body: 'Dictate messages with the microphone button and let answers be read aloud using the browser voice.',
      action: 'Try voice in chat',
      to: '/chat',
    },
    {
      id: 'projects',
      icon: <FolderIcon size={20} />,
      title: 'Projects and long-term work',
      status: 'Available',
      ok: true,
      body: 'Keep research, coding, or study work in a project with its own instructions and reference files.',
      action: 'Manage projects',
      to: '/projects',
    },
    {
      id: 'memory',
      icon: <BrainIcon size={20} />,
      title: 'Saved memory',
      status: prefs?.memoryEnabled ? 'Enabled for your account' : 'Currently disabled',
      ok: Boolean(prefs?.memoryEnabled),
      body: 'Save preferences and context you want the assistant to remember. You can review and delete every note.',
      action: 'Open memory',
      to: '/memory',
    },
    {
      id: 'islamic',
      icon: <ShieldCheckIcon size={20} />,
      title: 'Islamic knowledge safeguards',
      status: 'Always on',
      ok: true,
      body: 'Answers about the Qur’an and Sunnah require references, distinguish scholarly opinion from evidence, and never invent verses or hadith.',
      action: 'Ask a question',
      to: '/chat',
    },
  ];

  return (
    <WorkspaceLayout>
      <div className="page">
        <header className="page__head">
          <div>
            <h1>Tools and integrations</h1>
            <p>What is actually connected on this deployment right now — no placeholder features.</p>
          </div>
        </header>

        {!aiStatus?.configured ? (
          <div className="banner banner--warn" role="status">
            <AlertIcon size={18} />
            <div>
              <strong>The AI provider is not connected</strong>
              <p>
                Add <code>{aiStatus?.requiredKey || 'GOOGLE_API_KEY'}</code> to the app environment variables so chat, images
                and document analysis can answer.
              </p>
            </div>
          </div>
        ) : null}

        <div className="grid grid--2">
          {tools.map((tool) => (
            <article key={tool.id} className="card tool">
              <div className="tool__head">
                <span className="tool__icon">{tool.icon}</span>
                <div>
                  <h2>{tool.title}</h2>
                  <span className={`pill ${tool.ok ? 'pill--ok' : 'pill--warn'}`}>{tool.status}</span>
                </div>
              </div>
              <p>{tool.body}</p>
              <button type="button" className="chip-button" onClick={() => navigate(tool.to)}>
                {tool.action}
              </button>
            </article>
          ))}
        </div>
      </div>
    </WorkspaceLayout>
  );
}
