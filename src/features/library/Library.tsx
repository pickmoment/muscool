import { useRef, useState } from 'react';
import { ArrowRight, Download, FileMusic, FolderHeart, Plus, Trash2, Upload } from 'lucide-react';
import { analyzeProject } from '../../music/model';
import type { Project } from '../../music/model';
import { download } from '../../shared/files';
import { projectBars } from '../../music/arrangement';
import { Modal } from '../../shared/Modal';
export default function Library({
  projects,
  onOpen,
  onDelete,
  onImport,
  onNew,
}: {
  projects: Project[];
  onOpen: (p: Project) => void;
  onDelete: (id: string) => Promise<void>;
  onImport: (file: File) => Promise<void>;
  onNew: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [deleting, setDeleting] = useState<Project | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <div className="page-intro">
        <span className="eyebrow dark">MADE BY YOU</span>
        <h2>
          작은 시도들이 모여,
          <br />
          나만의 음악이 돼요.
        </h2>
        <p>마음에 들었던 순간을 보관하고, 언제든 이어서 만들어보세요.</p>
      </div>
      <div className="library-toolbar">
        <span>
          <b>{projects.length}</b>개의 음악 아이디어
        </span>
        <div>
          <input
            ref={input}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void onImport(file);
              e.target.value = '';
            }}
          />
          <button className="secondary-button" onClick={() => input.current?.click()}>
            <Upload size={16} /> 작품 가져오기
          </button>
          <button className="primary-button" onClick={onNew}>
            <Plus size={17} /> 새 음악
          </button>
        </div>
      </div>
      {projects.length ? (
        <div className="project-grid">
          {projects.map((project, i) => {
            const stats = analyzeProject(project);
            return (
              <article className="project-card card" key={project.id}>
                <button
                  className={`project-art project-art-${i % 3}`}
                  aria-label={`${project.name} 열기`}
                  onClick={() => onOpen(project)}
                >
                  <div className="project-wave" aria-hidden="true">
                    {Array.from({ length: 24 }, (_, s) => (
                      <span
                        key={s}
                        style={{
                          height: `${15 + (project.drums.kick[s] ? 35 : 0) + (project.drums.hat[s] ? 15 : 0) + (project.melody[s] ? 20 : 0) + (project.harmony.chords[Math.floor(s / 16)] ? 15 : 0)}px`,
                        }}
                      />
                    ))}
                  </div>
                  <span>
                    {project.bpm} BPM <span>·</span> {projectBars(project)} BARS
                  </span>
                </button>
                <div className="project-info">
                  <h3>{project.name}</h3>
                  <p>
                    {new Date(project.updatedAt).toLocaleDateString('ko-KR')} <span>·</span> 음표{' '}
                    {stats.notes}개
                    {project.arrangement && (
                      <>
                        <span>·</span> {project.arrangement.order.join('–')} 편곡
                      </>
                    )}
                    {project.harmony.chords.some(Boolean) && (
                      <>
                        <span>·</span> 코드 {project.harmony.chords.filter(Boolean).length}마디
                        {project.harmony.bass ? ' · 베이스' : ''}
                      </>
                    )}
                  </p>
                  <div>
                    <button className="text-button" onClick={() => onOpen(project)}>
                      이어서 만들기 <ArrowRight size={14} />
                    </button>
                    <span>
                      <button
                        className="icon-button"
                        aria-label={`${project.name} JSON 내보내기`}
                        onClick={() =>
                          download(
                            new Blob([JSON.stringify(project, null, 2)], {
                              type: 'application/json',
                            }),
                            `${project.name}.muscool.json`,
                          )
                        }
                      >
                        <Download size={16} />
                      </button>
                      <button
                        className="icon-button"
                        aria-label={`${project.name} 삭제`}
                        onClick={() => setDeleting(project)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="empty-library card">
          <span className="empty-icon">
            <FolderHeart size={40} strokeWidth={1.3} />
          </span>
          <h3>첫 번째 음악을 기다리고 있어요.</h3>
          <p>
            실험실에서 마음에 드는 소리를 만든 다음
            <br />
            ‘작품 저장’을 눌러 여기에 담아보세요.
          </p>
          <button className="primary-button" onClick={onNew}>
            첫 음악 만들기 <ArrowRight size={16} />
          </button>
        </div>
      )}
      <div className="local-notice">
        <FileMusic size={18} />
        <p>
          작품은 이 브라우저에 저장돼요. 다른 기기로 옮기거나 안전하게 보관하려면 JSON 파일로
          내보내세요.
        </p>
      </div>
      {deleting && (
        <Modal title="이 작품을 삭제할까요?" onClose={() => setDeleting(null)}>
          <p>‘{deleting.name}’을 음악 노트에서 삭제해요. 삭제한 작품은 되돌릴 수 없어요.</p>
          <div className="modal-actions">
            <button className="secondary-button" onClick={() => setDeleting(null)}>
              취소
            </button>
            <button
              className="danger-button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onDelete(deleting.id);
                  setDeleting(null);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? '삭제 중…' : '삭제하기'}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
