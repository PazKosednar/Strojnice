import { useEffect, useState } from 'react'
import type { EquipmentType } from '../core/scene'
import { newId } from '../editor/newId'
import { useCatalogStore } from '../stores/catalogStore'
import { selectScene, useEditorStore } from '../stores/editorStore'
import { CatalogCard } from './CatalogCard'
import { EquipmentTypeForm } from './EquipmentTypeForm'
import type { PublicProduct } from './public'
import { PublicCatalogList } from './PublicCatalogList'
import { TypeDetails } from './TypeDetails'
import { matchesQuery } from './typeFacts'
import { EQUIPMENT_TEMPLATES } from './templates'
import { draftFromTemplate, draftFromType, type TypeDraft } from './typeDraft'

type Mode =
  { kind: 'list' } | { kind: 'templates' } | { kind: 'form'; title: string; draft: TypeDraft }

/** Open technical sheet: a public product or one of the user's types. */
type Sheet = { kind: 'public'; product: PublicProduct } | { kind: 'own'; type: EquipmentType }

/** The user's equipment catalogue: list, create from a template, edit, duplicate, delete, place. */
export function CatalogPanel() {
  const status = useCatalogStore((s) => s.status)
  const types = useCatalogStore((s) => s.types)
  const invalid = useCatalogStore((s) => s.invalid)
  const error = useCatalogStore((s) => s.error)
  const load = useCatalogStore((s) => s.load)
  const save = useCatalogStore((s) => s.save)
  const remove = useCatalogStore((s) => s.remove)
  const systems = useEditorStore((s) => selectScene(s).settings.systems)
  const placingType = useEditorStore((s) => s.placingType)
  const tool = useEditorStore((s) => s.tool)
  const startPlacing = useEditorStore((s) => s.startPlacing)
  const [mode, setMode] = useState<Mode>({ kind: 'list' })
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const [query, setQuery] = useState('')
  const ownTypes = types.filter((type) => matchesQuery(query, type))

  useEffect(() => {
    if (status === 'idle') void load()
  }, [status, load])

  const confirmRemove = (id: string, name: string) => {
    if (window.confirm(`Izbrišem tip »${name}« iz kataloga? Že postavljene naprave ostanejo.`)) {
      void remove(id)
    }
  }

  const duplicate = (type: EquipmentType) => {
    const copy = draftFromType(type)
    setMode({
      kind: 'form',
      title: 'Nov tip (kopija)',
      draft: {
        ...copy,
        id: newId(),
        name: `${type.name} (kopija)`,
        ports: copy.ports.map((p) => ({ ...p, id: newId() })),
      },
    })
  }

  const place = (type: EquipmentType) => {
    setSheet(null)
    startPlacing(type)
  }

  const edit = (type: EquipmentType) =>
    setMode({ kind: 'form', title: `Uredi tip: ${type.name}`, draft: draftFromType(type) })

  return (
    <div className="catalog">
      <h2>Katalog naprav</h2>
      <input
        type="search"
        className="catalog-search"
        placeholder="Išči: ime, proizvajalec, oznaka …"
        aria-label="Išči po katalogu"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <PublicCatalogList
        query={query}
        onOpen={(product) => setSheet({ kind: 'public', product })}
      />

      <h3>Moj katalog</h3>
      <p className="muted small">
        Tvoji tipi naprav, na voljo v vseh projektih. Sprememba tipa ne spremeni že postavljenih
        naprav.
      </p>
      <button type="button" onClick={() => setMode({ kind: 'templates' })}>
        Nov tip
      </button>

      {mode.kind === 'templates' && (
        <div className="template-list" role="group" aria-label="Predloga">
          <p className="small">
            Izberi predlogo (oblika, predpona, montaža in vloge priključkov; mere in položaje
            priključkov vneseš iz dokumentacije):
          </p>
          {EQUIPMENT_TEMPLATES.map((template) => (
            <button
              key={template.key}
              type="button"
              onClick={() =>
                setMode({
                  kind: 'form',
                  title: `Nov tip: ${template.label}`,
                  draft: draftFromTemplate(template, newId()),
                })
              }
            >
              {template.label}
            </button>
          ))}
          <button type="button" onClick={() => setMode({ kind: 'list' })}>
            Prekliči
          </button>
        </div>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {status === 'failed' && (
        <button type="button" onClick={() => void load()}>
          Poskusi znova
        </button>
      )}
      {status === 'loading' && <p>Nalaganje …</p>}
      {status === 'ready' && types.length === 0 && (
        <p className="muted">
          Tvoj katalog je prazen. Ustvari tip z gumbom »Nov tip« ali kopiraj izdelek iz javnega
          kataloga.
        </p>
      )}

      {status === 'ready' && types.length > 0 && ownTypes.length === 0 && (
        <p className="muted small">Ni zadetkov.</p>
      )}
      <ul className="catalog-grid">
        {ownTypes.map((type) => (
          <CatalogCard
            key={type.id}
            type={type}
            active={tool === 'equipment' && placingType?.id === type.id}
            onOpen={() => setSheet({ kind: 'own', type })}
            onPlace={() => startPlacing(type)}
          />
        ))}
      </ul>
      {invalid.length > 0 && (
        <ul className="catalog-list">
          {invalid.map((entry) => (
            <li key={entry.id}>
              <strong>{entry.name}</strong>
              <span className="error small">Zapisa ni mogoče prebrati ({entry.error}).</span>
              <span className="row">
                <button type="button" onClick={() => confirmRemove(entry.id, entry.name)}>
                  Izbriši
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      {sheet?.kind === 'public' && (
        <TypeDetails
          type={sheet.product.type}
          manufacturer={sheet.product.manufacturer}
          simplified={sheet.product.simplified}
          systems={systems}
          onClose={() => setSheet(null)}
          actions={
            <>
              <button type="button" className="primary" onClick={() => place(sheet.product.type)}>
                Postavi v prostor
              </button>
              <button
                type="button"
                onClick={() => {
                  setSheet(null)
                  duplicate(sheet.product.type)
                }}
              >
                Kopiraj v moj katalog
              </button>
            </>
          }
        />
      )}
      {sheet?.kind === 'own' && (
        <TypeDetails
          type={sheet.type}
          systems={systems}
          onClose={() => setSheet(null)}
          actions={
            <>
              <button type="button" className="primary" onClick={() => place(sheet.type)}>
                Postavi v prostor
              </button>
              <button
                type="button"
                onClick={() => {
                  setSheet(null)
                  edit(sheet.type)
                }}
              >
                Uredi
              </button>
              <button
                type="button"
                onClick={() => {
                  setSheet(null)
                  duplicate(sheet.type)
                }}
              >
                Podvoji
              </button>
              <button
                type="button"
                className="danger"
                onClick={() => {
                  setSheet(null)
                  confirmRemove(sheet.type.id, sheet.type.name)
                }}
              >
                Izbriši
              </button>
            </>
          }
        />
      )}

      {mode.kind === 'form' && (
        <EquipmentTypeForm
          key={mode.draft.id}
          title={mode.title}
          initial={mode.draft}
          systems={systems}
          onCancel={() => setMode({ kind: 'list' })}
          onSave={async (type) => {
            const saved = await save(type)
            if (saved) setMode({ kind: 'list' })
            return saved
          }}
        />
      )}
    </div>
  )
}
