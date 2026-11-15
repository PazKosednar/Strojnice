import { PUBLIC_PRODUCTS } from '../catalog/public'
import {
  removeEquipment,
  replaceEquipmentType,
  rotateEquipment,
  updateEquipment,
  type EquipmentPatch,
} from '../core/equipmentOps'
import { UNKNOWN_SYSTEM_COLOR } from '../core/equipmentTo3d'
import type { Equipment, SystemDef } from '../core/scene'
import { setPortDiameter } from '../core/pipeOps'
import { useEditorStore } from '../stores/editorStore'
import { duplicateSelected } from './equipmentActions'
import { NumberField } from './NumberField'
import { TextField } from './TextField'

interface Props {
  equipment: Equipment
  systems: readonly SystemDef[]
}

export function EquipmentProperties({ equipment, systems }: Props) {
  const apply = useEditorStore((s) => s.apply)
  const update = (patch: EquipmentPatch) => apply((s) => updateEquipment(s, equipment.id, patch))
  const { type } = equipment
  const { shape } = type
  const c = type.clearances
  // A placed item keeps its own copy of the type; offer the newer public version.
  const product = PUBLIC_PRODUCTS.find((p) => p.type.id === type.id)
  const outdated = product && JSON.stringify(product.type) !== JSON.stringify(type)
  const missing = type.ports.filter((p) => p.outerDiameter === undefined).length

  return (
    <>
      <h2>Naprava</h2>
      {product && outdated && (
        <div className="notice small" role="note">
          <p>
            V javnem katalogu je novejša različica tega tipa (npr. priključki). Postavljena naprava
            ima svojo kopijo in se sama ne spremeni.
          </p>
          <button
            type="button"
            onClick={() => apply((s) => replaceEquipmentType(s, equipment.id, product.type))}
          >
            Posodobi iz javnega kataloga
          </button>
        </div>
      )}
      <p className="selection-name">{type.name}</p>
      <TextField label="Oznaka" value={equipment.tag} onCommit={(tag) => update({ tag })} />
      <NumberField
        label="Višina od tal"
        value={equipment.elevation}
        onCommit={(elevation) => update({ elevation })}
        // A wall unit still at 0 mm: its mounting height is what the user enters next.
        autoFocus={type.mounting === 'wall' && equipment.elevation === 0}
      />
      <NumberField
        label="Rotacija"
        unit="°"
        value={equipment.rotation}
        onCommit={(rotation) => update({ rotation })}
      />
      <p className="actions">
        <button type="button" onClick={() => apply((s) => rotateEquipment(s, equipment.id, 90))}>
          Zasukaj 90°
        </button>
        <button type="button" onClick={() => duplicateSelected(equipment.id)}>
          Podvoji
        </button>
        <button
          type="button"
          className="danger"
          onClick={() => apply((s) => removeEquipment(s, equipment.id))}
        >
          Izbriši
        </button>
      </p>
      <p className="muted small">Položaj spremeniš z vlečenjem v tlorisu.</p>

      <h3>Priključki</h3>
      {type.ports.length === 0 ? (
        <p className="muted small">Tip nima priključkov.</p>
      ) : (
        <ul className="port-list">
          {type.ports.map((port) => {
            const system = systems.find((s) => s.id === port.systemId)
            return (
              <li key={port.id}>
                <span
                  className="swatch"
                  style={{ background: system?.color ?? UNKNOWN_SYSTEM_COLOR }}
                />
                <span className="port-name">
                  {port.name}
                  <span className="muted small">{system?.name ?? 'neznan sistem'}</span>
                </span>
                {port.outerDiameter !== undefined ? (
                  <span className="port-size">⌀ {port.outerDiameter} mm</span>
                ) : (
                  // The catalogue has no pipe size for this connection: it cannot be
                  // connected until the user enters one.
                  <NumberField
                    label={`Zunanji premer ${port.name}`}
                    value={null}
                    onCommit={(d) => apply((s) => setPortDiameter(s, equipment.id, port.id, d))}
                  />
                )}
              </li>
            )
          })}
        </ul>
      )}
      {missing > 0 && (
        <p className="notice small" role="note">
          {missing === 1 ? 'En priključek nima' : `${missing} priključkov nima`} premera cevi v
          katalogu. Vpiši zunanji premer, sicer ga ni mogoče povezati.
        </p>
      )}

      <details className="section">
        <summary>Tip naprave</summary>
        <dl className="facts">
          <dt>Montaža</dt>
          <dd>{type.mounting === 'wall' ? 'stenska' : 'talna'}</dd>
          <dt>Mere</dt>
          <dd>
            {shape.kind === 'box'
              ? `${shape.width} × ${shape.depth} × ${shape.height} mm`
              : `⌀ ${shape.diameter} × ${shape.height} mm`}
          </dd>
          {c && (
            <>
              <dt>Odmiki</dt>
              <dd>
                spredaj {c.front}, zadaj {c.back}, levo {c.left}, desno {c.right}, zgoraj {c.top} mm
              </dd>
            </>
          )}
        </dl>
        <p className="muted small">
          Mere so kopija tipa ob postavitvi. Spremeniš jih v katalogu in napravo postaviš znova.
        </p>
      </details>
    </>
  )
}
