import { useRef } from 'react';
import { Bot, X } from 'lucide-react';
import agentsTemplate from '../../docs/AGENTS.md?raw';
import skillTemplate from '../../docs/SKILL.md?raw';
import { CopyButton } from './CopyButton';

const MCP_CONFIG = JSON.stringify(
  {
    mcpServers: {
      foleyforge: {
        command: 'node',
        args: ['/path/to/foleyforge/mcp/server.ts'],
        env: { GEMINI_API_KEY: 'your key' },
      },
    },
  },
  null,
  2
);

const withHost = (text: string) => text.replace(/https:\/\/YOUR-FOLEYFORGE-HOST/g, window.location.origin);

export function AgentSetup() {
  const dialog = useRef<HTMLDialogElement | null>(null);
  const curl = withHost(
    `curl -X POST https://YOUR-FOLEYFORGE-HOST/api/sfx \\
  -H "Content-Type: application/json" \\
  -d '{"prompt": "heavy wooden door slam", "format": "wav"}' \\
  -o door_slam.wav`
  );

  return (
    <>
      <button type="button" className="btn btn-ghost" onClick={() => dialog.current?.showModal()}>
        <Bot size={15} /> Connect Agent
      </button>
      <dialog
        ref={dialog}
        className="agent-dialog"
        aria-labelledby="agent-title"
        // A click on the element itself, not its contents, is a click on the backdrop.
        onClick={(e) => e.target === dialog.current && dialog.current.close()}
      >
        <div className="agent-body">
          <div className="agent-head">
            <h2 id="agent-title">Connect an AI agent</h2>
            <button type="button" className="icon-btn" aria-label="Close" onClick={() => dialog.current?.close()}>
              <X size={16} />
            </button>
          </div>

          <h3>MCP server</h3>
          <p>
            Writes .wav files straight into your project. Clone the repository, run <code>npm install</code>, then
            add this to your agent's MCP settings. Needs Node 22.18 or newer.
          </p>
          <pre>{MCP_CONFIG}</pre>
          <CopyButton label="Copy MCP config" getText={() => MCP_CONFIG} />

          <h3>HTTP API</h3>
          <p>One request in, one sound out. No key needed.</p>
          <pre>{curl}</pre>
          <CopyButton label="Copy request" getText={() => curl} />

          <h3>Teach your agent</h3>
          <p>
            Put one of these files in your project, or point the agent at <a href="/llms.txt">llms.txt</a>.
          </p>
          <div className="agent-copies">
            <CopyButton label="Copy SKILL.md" getText={() => withHost(skillTemplate)} />
            <CopyButton label="Copy AGENTS.md" getText={() => withHost(agentsTemplate)} />
          </div>
        </div>
      </dialog>
    </>
  );
}
