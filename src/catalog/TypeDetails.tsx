import { lazy, Suspense, useEffect, useRef, type ReactNode } from 'react'
import { modelDimensions } from '../core/modelDimensions'
import type { EquipmentType, SystemDef } from '../core/scene'
import { TypePreview } from './TypePreview'
import { clearancesText, dimensionsText, mountingText, portRow, shapeText } from './typeFacts'

const TypePreview3D = lazy(() =>
  import('../view3d/TypePreview3D').then((m) => ({ default: m.TypePreview3D })),
)

interface Props {
  type: EquipmentType
  /** Manufacturer of a public product; empty for the user's own types. */
  manufacturer?: string
  simplified?: boolean
  systems: SystemDef[]
  /** Buttons of the sheet (place, copy, edit …). */
  actions: ReactNode
  onClose: () => void
}

/** Technical sheet of a catalogue type: 3D picture, views, dimensions, ports and model. */
export function TypeDetails({ type, manufacturer, simplified, systems, actions, onClose }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => closeRef.current?.focus(), [])
  // Escape closes the sheet even when the focus has moved outside it.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [onClose])
  const ports = type.ports.map((port) => portRow(port, systems))
  const clearances = clearancesText(type)
  const model = type.model
  const modelSize = model && modelDimensions(model.bounds, model.rotation)

  return (
    <div className="sheet-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={`Tehnični list: ${type.name}`}
        onKeyDown={(e) => {
          // Keep the editor shortcuts (Delete, Ctrl+Z …) away from the scene while it is open.
          e.stopPropagation()
        }}
      >
        <header className="sheet-header">
          <div>
            <p className="sheet-kicker">{manufacturer || 'Moj katalog'}</p>
            <h2>{type.name}</h2>
            <p className="sheet-badges">
              <span className="chip">{type.tagPrefix}-NN</span>
              <span className="chip">{mountingText(type)}</span>
              {model && <span className="chip">3D model</span>}
              {simplified && <span className="chip warn">poenostavljeno</span>}
            </p>
          </div>
          <button ref={closeRef} type="button" className="sheet-close" onClick={onClose}>
            Zapri
          </button>
        </header>

        <div className="sheet-body">
          <section className="sheet-visual" aria-label="Slika">
            <Suspense fallback={<div className="type-preview-3d loading">Nalagam 3D …</div>}>
              <TypePreview3D type={type} systems={systems} />
            </Suspense>
            <p className="muted small">
              Povleci za vrtenje, kolesce za povečavo. Puščice kažejo, kam gre cev iz priključka.
            </p>
            <TypePreview type={type} systems={systems} />
          </section>

          <section className="sheet-facts" aria-label="Tehnični podatki">
            {simplified && (
              <p className="sheet-note">
                Poenostavljen model: mere so približne. Pred uporabo preveri tehnični list
                proizvajalca.
              </p>
            )}
            <h3>Mere in montaža</h3>
            <dl className="facts">
              <dt>Oblika</dt>
              <dd>{shapeText(type)}</dd>
              <dt>Mere</dt>
              <dd>
                {dimensionsText(type)}
                <span className="muted small">
                  {type.shape.kind === 'box' ? ' (š × g × v)' : ' (premer × v)'}
                </span>
              </dd>
              <dt>Montaža</dt>
              <dd>{mountingText(type)}</dd>
              <dt>Oznake</dt>
              <dd>
                <code>{type.tagPrefix}-01</code>, <code>{type.tagPrefix}-02</code> …
              </dd>
              <dt>Servisni odmiki</dt>
              <dd>{clearances ?? <span className="muted">niso vneseni</span>}</dd>
            </dl>

            <h3>Priključki ({ports.length})</h3>
            {ports.length === 0 ? (
              <p className="muted small">Tip nima priključkov.</p>
            ) : (
              <div className="table-scroll">
                <table className="ports-sheet">
                  <thead>
                    <tr>
                      <th>Oznaka</th>
                      <th>Sistem</th>
                      <th>Priključek</th>
                      <th>Zun. ⌀</th>
                      <th>Smer</th>
                      <th title="Lokalne koordinate naprave: x desno, y nazaj, z od spodnjega roba">
                        x / y / z (mm)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {ports.map((row) => (
                      <tr key={row.id}>
                        <td>
                          <strong>{row.id}</strong>
                          <div className="muted small">{row.name}</div>
                          {row.connectionKey && (
                            <div className="small">ključ: {row.connectionKey}</div>
                          )}
                          {row.flow && <div className="small muted">{row.flow}</div>}
                        </td>
                        <td>
                          <span
                            className="swatch inline"
                            style={{ background: row.color ?? '#888' }}
                            aria-hidden
                          />
                          {row.system}
                        </td>
                        <td>{row.size}</td>
                        <td className={row.connectable ? undefined : 'muted'}>{row.diameter}</td>
                        <td>{row.direction}</td>
                        <td className="num">{row.position}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {ports.some((row) => !row.connectable) && (
              <p className="muted small">
                Priključka brez zunanjega premera ali brez sistema v projektu ni mogoče povezati s
                cevjo. Dopolniš ga v kopiji tipa v svojem katalogu.
              </p>
            )}

            {model && modelSize && (
              <>
                <h3>3D model</h3>
                <dl className="facts">
                  <dt>Datoteka</dt>
                  <dd>
                    <code>{model.fileName}</code>
                  </dd>
                  <dt>Mere modela</dt>
                  <dd>
                    {modelSize.width} × {modelSize.depth} × {modelSize.height} mm
                  </dd>
                  <dt>Zasuk</dt>
                  <dd>{model.rotation}°</dd>
                  {model.anchor && (
                    <>
                      <dt>Izhodišče</dt>
                      <dd>
                        x {model.anchor.x} / z {model.anchor.z} mm (os modela)
                      </dd>
                    </>
                  )}
                </dl>
                <p className="muted small">Model je samo slika: veljajo mere in priključki tipa.</p>
              </>
            )}
            <p className="muted small sheet-id">
              Id: <code>{type.id}</code>
            </p>
          </section>
        </div>

        <footer className="sheet-actions">{actions}</footer>
      </div>
    </div>
  )
}
