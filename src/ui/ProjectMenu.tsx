import { useEffect, useRef, useState } from 'preact/hooks';
import { listProjects } from '../store/storage.ts';
import { Dialog } from './Dialog.tsx';
import { saveToFile } from './save-file.ts';
import type { Session, SessionState } from './session.ts';

interface Question { text: string; yes: string; no: string; act: () => void }

const LEAVE = { yes: 'Leave it', no: 'Stay here' };

const day = (ms: number) => new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** Takes the focus, on the safe answer. That also scrolls it into view above a long list. */
function Ask({ question, onNo }: { question: Question; onNo: () => void }) {
  const no = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    no.current!.focus();
    return () => before?.focus();
  }, []);
  return (
    <div class="question" role="alertdialog" aria-label={question.text}>
      <p>{question.text}</p>
      <div class="tools">
        <button type="button" class="plain" onClick={question.act}>{question.yes}</button>
        <button type="button" class="plain" ref={no} onClick={onNo}>{question.no}</button>
      </div>
    </div>
  );
}

export function ProjectMenu({ session, state, onClose }: { session: Session; state: SessionState; onClose: () => void }) {
  const { project, saveFailed } = state;
  const [question, setQuestion] = useState<Question | null>(null);
  const [message, setMessage] = useState('');
  const others = listProjects().filter(p => p.id !== project.id);
  const isSaved = listProjects().some(p => p.id === project.id);

  const notSaved = `"${project.name}" is not saved. Leave it anyway?`;

  /** Does something that takes the open beat off the screen. Asks first when that beat would be lost. */
  const leave = (act: () => void) => {
    const go = () => {
      act();
      onClose();
    };
    if (saveFailed) setQuestion({ ...LEAVE, text: notSaved, act: go });
    else go();
  };

  const askDelete = (id: string, name: string) =>
    setQuestion({
      text: `Delete "${name}"? You can't get it back.`,
      yes: 'Delete',
      no: 'Keep it',
      act: () => {
        session.deleteProject(id);
        setQuestion(null);
      },
    });

  const openFile = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = ''; // so that picking the same file again works
    if (!file) return;
    const text = await file.text();
    const open = () => {
      const { ok, message: why } = session.openFile(text);
      setQuestion(null);
      if (ok) onClose();
      else setMessage(why ?? '');
    };
    if (saveFailed) setQuestion({ ...LEAVE, text: notSaved, act: open });
    else open();
  };

  return (
    <Dialog title="Projects" onClose={onClose}>
      {question && <Ask key={question.text} question={question} onNo={() => setQuestion(null)} />}
      <p role="status" class="message">{message}</p>

      <div class="field">
        <label for="name">Name of this beat</label>
        <input
          id="name" type="text" maxLength={60} value={project.name}
          onChange={e => {
            session.renameProject(e.currentTarget.value);
            e.currentTarget.value = session.state().project.name;
          }}
        />
      </div>
      <div class="tools">
        <button type="button" class="plain" onClick={() => saveToFile(project)}>Save to file</button>
        <button type="button" class="plain" onClick={() => session.copyProject()}>Make a copy</button>
        {isSaved && <button type="button" class="plain" onClick={() => askDelete(project.id, project.name)}>Delete</button>}
      </div>

      <div class="tools">
        <button type="button" class="plain" onClick={() => leave(() => session.newProject())}>New beat</button>
        <label class="plain file">
          Open file
          <input type="file" accept=".json,application/json" onChange={e => openFile(e.currentTarget)} />
        </label>
      </div>

      {others.length > 0 && (
        <ul class="list">
          {others.map(p => (
            <li key={p.id}>
              <span><b>{p.name}</b> {day(p.savedAt)}</span>
              <button type="button" class="plain" aria-label={`Open ${p.name}`} onClick={() => leave(() => session.openProject(p.id))}>Open</button>
              <button type="button" class="plain" aria-label={`Delete ${p.name}`} onClick={() => askDelete(p.id, p.name)}>Delete</button>
            </li>
          ))}
        </ul>
      )}
      <p class="hint">Beats are kept in this browser, on this device. Browsers sometimes clear that, so save the ones you want to keep to a file.</p>
    </Dialog>
  );
}
