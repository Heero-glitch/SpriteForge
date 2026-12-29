import { useEffect, useRef, useState } from 'react';
import { exportProject, importProject } from '../core/backup';
import type { Project } from '../core/types';
import { safeName, saveFile } from '../platform/files';
import { install, isInstalled, toggleFullscreen, update, usePwa } from '../platform/pwa';
import { Modal } from './dialogs';

interface Props {
  project: Project;
  openProject: (p: Project) => void;
  beforeUpdate: () => Promise<void>;
  notify: (m: string) => void;
  onClose: () => void;
}

export function AppMenu({ project, openProject, beforeUpdate, notify, onClose }: Props) {
  const pwa = usePwa();
  const input = useRef<HTMLInputElement>(null);
  const [persisted, setPersisted] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { navigator.storage?.persisted?.().then(setPersisted).catch(() => {}); }, []);

  return (
    <Modal title="Aplicativo" onClose={onClose}>
      {pwa.updateReady && (
        <button className="primary" onClick={async () => { await beforeUpdate(); await update(); }}>Atualizar agora</button>
      )}

      {!window.spriteforgeSave && <>
      <h3>Instalar no celular</h3>
      {isInstalled() ? <p>O app já está instalado.</p>
        : pwa.canInstall ? <button className="primary" onClick={install}>Instalar aplicativo</button>
        : <p className="muted">No Chrome do Android, toque em ⋮ e em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</p>}
      <button onClick={async () => { if (!(await toggleFullscreen())) notify('Tela cheia não disponível aqui.'); }}>Tela cheia (ligar ou desligar)</button>
      </>}

      <h3>Cópia de segurança</h3>
      <button onClick={async () => {
        try {
          await saveFile(`${safeName(project.name)}_projeto.zip`, exportProject(project), 'application/zip');
          notify('Cópia do projeto exportada.');
          onClose();
        } catch (e) {
          if (!/cancel/i.test(String(e))) setError('Não foi possível exportar: ' + (e as Error).message);
        }
      }}>Baixar cópia do projeto</button>
      <button onClick={() => input.current!.click()}>Abrir uma cópia…</button>
      <input ref={input} hidden type="file" accept=".zip,application/zip" data-testid="backup-file"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          try {
            openProject(importProject(new Uint8Array(await file.arrayBuffer())));
            notify('Cópia aberta como novo projeto.');
          } catch (err) {
            setError((err as Error).message);
          }
        }} />
      {error && <p className="error" role="alert">{error}</p>}
      <p className="muted">Os projetos ficam só neste aparelho. Baixe uma cópia dos importantes.</p>

      <h3>Gestos</h3>
      <p className="muted">1 dedo desenha. 2 dedos ampliam (pinça) e movem a tela. O botão Voltar do Android fecha painéis e janelas.</p>

      <p className="muted" data-testid="app-status">
        Versão {__APP_VERSION__} · {pwa.offlineReady ? 'pronto para usar offline' : 'offline ainda não disponível'}
        {persisted && ' · armazenamento protegido'}
      </p>
    </Modal>
  );
}
