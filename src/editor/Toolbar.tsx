import { useState } from 'react'
import { Link } from 'react-router'
import { useAutoConnectStore } from '../stores/autoConnectStore'
import {
  selectScene,
  useEditorStore,
  type PipeLook,
  type Tool,
  type WallViewMode,
} from '../stores/editorStore'
import { startRoomPlan } from './autoConnectRuntime'
import { RectRoomForm } from './RectRoomForm'
import { SaveStatusIndicator } from './SaveStatusIndicator'
import { SpaceDraftForm } from './SpaceDraftForm'
import { TerminalDraftForm } from './TerminalDraftForm'

export type ViewMode = '2d' | 'both' | '3d'

/** Rarely used tools, in the "Več" menu. */
const MORE_TOOLS: { tool: Tool; label: string }[] = [
  { tool: 'door', label: 'Vrata' },
  { tool: 'window', label: 'Okno' },
  { tool: 'terminal', label: 'Izhod v steni' },
  { tool: 'obstacle', label: 'Ovira' },
  { tool: 'zone', label: 'Cona' },
]

const VIEWS: { mode: ViewMode; label: string }[] = [
  { mode: '2d', label: '2D' },
  { mode: 'both', label: '2D + 3D' },
  { mode: '3d', label: '3D' },
]

interface Props {
  projectName: string
  viewMode: ViewMode
  onViewMode: (mode: ViewMode) => void
}

/**
 * The main steps in one row, in the order of the work (room, equipment, pipes); everything
 * else in "Več".
 */
export function Toolbar({ projectName, viewMode, onViewMode }: Props) {
  const tool = useEditorStore((s) => s.tool)
  const hasWalls = useEditorStore((s) => selectScene(s).walls.length > 0)
  const setTool = useEditorStore((s) => s.setTool)
  const canUndo = useEditorStore((s) => s.history.past.length > 0)
  const canRedo = useEditorStore((s) => s.history.future.length > 0)
  const undo = useEditorStore((s) => s.undo)
  const redo = useEditorStore((s) => s.redo)
  const showClearances = useEditorStore((s) => s.showClearances)
  const setShowClearances = useEditorStore((s) => s.setShowClearances)
  const routing = useEditorStore((s) => s.routing)
  const rerouteAll = useEditorStore((s) => s.rerouteAll)
  const wallViewMode = useEditorStore((s) => s.wallViewMode)
  const setWallViewMode = useEditorStore((s) => s.setWallViewMode)
  const pipeLook = useEditorStore((s) => s.pipeLook)
  const setPipeLook = useEditorStore((s) => s.setPipeLook)
  const setPanelTab = useEditorStore((s) => s.setPanelTab)
  const [roomFormOpen, setRoomFormOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)

  const toolButton = (t: Tool, label: string) => (
    <button key={t} type="button" aria-pressed={tool === t} onClick={() => setTool(t)}>
      {label}
    </button>
  )

  return (
    <div className="toolbar-wrap">
      <div className="toolbar" role="toolbar" aria-label="Orodja">
        <Link to="/projekti" className="back-link" aria-label="Nazaj na projekte" title="Projekti">
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        </Link>
        <strong className="project-title">{projectName}</strong>
        <span className="tool-group" role="group" aria-label="Risanje">
          {toolButton('select', 'Izberi')}
          <button
            type="button"
            aria-expanded={roomFormOpen}
            onClick={() => setRoomFormOpen((open) => !open)}
            title="Pravokoten prostor po merah"
          >
            Prostor
          </button>
          {toolButton('wall', 'Stena')}
          <button
            type="button"
            aria-pressed={tool === 'equipment'}
            onClick={() => setPanelTab('catalog')}
            title="Odpre katalog; tam pri napravi klikni »Postavi«"
          >
            Naprava
          </button>
          {toolButton('pipe', 'Cev')}
          {toolButton('delete', 'Briši')}
          <span className="more">
            <button
              type="button"
              aria-expanded={moreOpen}
              aria-pressed={MORE_TOOLS.some((t) => t.tool === tool)}
              onClick={() => setMoreOpen((open) => !open)}
            >
              Več
            </button>
            {moreOpen && (
              <div className="more-menu" role="menu" aria-label="Več">
                {MORE_TOOLS.map((t) => (
                  <button
                    key={t.tool}
                    type="button"
                    role="menuitemradio"
                    aria-checked={tool === t.tool}
                    onClick={() => {
                      setTool(t.tool)
                      setMoreOpen(false)
                    }}
                  >
                    {t.label}
                  </button>
                ))}
                <hr />
                <label className="toggle">
                  <input
                    type="checkbox"
                    checked={showClearances}
                    onChange={(e) => setShowClearances(e.target.checked)}
                  />
                  Odmiki v tlorisu
                </label>
                <button
                  type="button"
                  onClick={() => {
                    rerouteAll()
                    setMoreOpen(false)
                  }}
                  disabled={routing.total > 0}
                  title="Ročnih cevi ne spremeni"
                >
                  Ponovno spelji samodejne cevi
                </button>
                <hr />
                <label className="menu-field">
                  Stene v 3D
                  <select
                    value={wallViewMode}
                    onChange={(e) => setWallViewMode(e.target.value as WallViewMode)}
                  >
                    <option value="hide">Skrij sprednje</option>
                    <option value="transparent">Prosojne sprednje</option>
                    <option value="all">Pokaži vse</option>
                  </select>
                </label>
                <label className="menu-field">
                  Cevi v 3D
                  <select
                    value={pipeLook}
                    onChange={(e) => setPipeLook(e.target.value as PipeLook)}
                  >
                    <option value="copper">Baker</option>
                    <option value="system">Barve sistemov</option>
                  </select>
                </label>
              </div>
            )}
          </span>
        </span>
        <button
          type="button"
          className="primary"
          onClick={() => void startRoomPlan()}
          disabled={!hasWalls}
          title="Razporedi naprave v prostoru, poveže vse priključke (prosti gredo na izhode v steni) in spelje cevi; rezultat potrdiš"
        >
          Samodejno načrtuj
        </button>
        <button
          type="button"
          onClick={() =>
            useAutoConnectStore.getState().open(selectScene(useEditorStore.getState()))
          }
          title="Predlaga, kateri prosti priključki se povežejo, in vse cevi spelje skupaj"
        >
          Samodejno poveži
        </button>
        {routing.total > 0 && (
          <span className="routing-status" role="status">
            Speljujem cevi {routing.done}/{routing.total} …
          </span>
        )}
        <span className="spacer" />
        <SaveStatusIndicator />
        <span className="tool-group" role="group" aria-label="Zgodovina">
          <button
            type="button"
            className="icon"
            onClick={undo}
            disabled={!canUndo}
            title="Razveljavi (Ctrl+Z)"
            aria-label="Razveljavi"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path
                d="M6 3 2.5 6.5 6 10M3 6.5h6.5a3.5 3.5 0 0 1 0 7H7"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              />
            </svg>
          </button>
          <button
            type="button"
            className="icon"
            onClick={redo}
            disabled={!canRedo}
            title="Uveljavi (Ctrl+Y)"
            aria-label="Uveljavi"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path
                d="M10 3l3.5 3.5L10 10M13 6.5H6.5a3.5 3.5 0 0 0 0 7H9"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              />
            </svg>
          </button>
        </span>
        <span className="tool-group" role="group" aria-label="Pogled">
          {VIEWS.map((v) => (
            <button
              key={v.mode}
              type="button"
              aria-pressed={viewMode === v.mode}
              onClick={() => onViewMode(v.mode)}
            >
              {v.label}
            </button>
          ))}
        </span>
      </div>
      {roomFormOpen && <RectRoomForm onDone={() => setRoomFormOpen(false)} />}
      {tool === 'terminal' && <TerminalDraftForm />}
      {(tool === 'obstacle' || tool === 'zone') && <SpaceDraftForm kind={tool} />}
    </div>
  )
}
