import { useEditorStore } from '../stores/editorStore'
import { CatalogCard } from './CatalogCard'
import { groupByManufacturer, PUBLIC_PRODUCTS, type PublicProduct } from './public'
import { matchesQuery } from './typeFacts'

const GROUPS = groupByManufacturer(PUBLIC_PRODUCTS)

interface Props {
  query: string
  /** Opens the technical sheet of a product. */
  onOpen: (product: PublicProduct) => void
}

/** Products of the public catalogue (defined in code, read-only), grouped by manufacturer. */
export function PublicCatalogList({ query, onOpen }: Props) {
  const placingType = useEditorStore((s) => s.placingType)
  const tool = useEditorStore((s) => s.tool)
  const startPlacing = useEditorStore((s) => s.startPlacing)
  const groups = GROUPS.map((group) => ({
    ...group,
    products: group.products.filter((p) => matchesQuery(query, p.type, p.manufacturer)),
  })).filter((group) => group.products.length > 0)

  return (
    <section aria-label="Javni katalog">
      <h3>Javni katalog</h3>
      <p className="muted small">
        Izdelki proizvajalcev, na voljo vsem. Klik na kartico odpre tehnične podatke.
      </p>
      {groups.length === 0 && <p className="muted small">Ni zadetkov.</p>}
      {groups.map((group) => (
        <div key={group.manufacturer} className="catalog-group">
          <h4>
            {group.manufacturer} <span className="muted small">({group.products.length})</span>
          </h4>
          <ul className="catalog-grid">
            {group.products.map((product) => (
              <CatalogCard
                key={product.type.id}
                type={product.type}
                simplified={product.simplified}
                active={tool === 'equipment' && placingType?.id === product.type.id}
                onOpen={() => onOpen(product)}
                onPlace={() => startPlacing(product.type)}
              />
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}
