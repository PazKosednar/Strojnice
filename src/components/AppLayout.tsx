import { Outlet, useMatch } from 'react-router'
import { AppHeader } from './AppHeader'

/**
 * Layout for signed-in pages: header with sign-out + page content. The project editor has
 * its own bar (back to the projects, tools), so the header is left out there.
 */
export function AppLayout() {
  const inEditor = useMatch('/projekti/:id') !== null
  return (
    <>
      {!inEditor && <AppHeader />}
      <main className="app-main">
        <Outlet />
      </main>
    </>
  )
}
