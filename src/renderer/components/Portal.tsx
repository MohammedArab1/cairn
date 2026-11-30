import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * Renders overlays at the document root. Fixed-position dialogs placed inside
 * the animated route wrapper would otherwise be positioned relative to it and
 * cover only the content column.
 */
export function Portal({ children }: { children: ReactNode }): React.JSX.Element {
  return createPortal(children, document.body)
}
