import type { ReactNode } from 'react'
import type { EquipmentType } from '../core/scene'
import { dimensionsText, mountingText, portCountText } from './typeFacts'
import { TypeThumbnail } from './TypeThumbnail'

interface Props {
  type: EquipmentType
  simplified?: boolean
  /** True while this type is being placed. */
  active: boolean
  onOpen: () => void
  onPlace: () => void
  /** Extra line under the name (e.g. an error). */
  note?: ReactNode
}

/** Catalogue card: picture, name, key facts; a click opens the technical sheet. */
export function CatalogCard({ type, simplified, active, onOpen, onPlace, note }: Props) {
  return (
    <li className={active ? 'catalog-card active' : 'catalog-card'}>
      <button
        type="button"
        className="catalog-card-open"
        onClick={onOpen}
        aria-label={`${type.name}: tehnični podatki`}
      >
        <TypeThumbnail type={type} />
        {simplified && <span className="badge">poenostavljeno</span>}
        <strong className="catalog-card-name" title={type.name}>
          {type.name}
        </strong>
        <span className="catalog-card-facts">
          {dimensionsText(type)} · {mountingText(type)} · {portCountText(type.ports.length)}
        </span>
      </button>
      {note}
      <button
        type="button"
        className="catalog-card-place"
        aria-pressed={active}
        onClick={onPlace}
        aria-label={`Postavi ${type.name}`}
      >
        Postavi
      </button>
    </li>
  )
}
