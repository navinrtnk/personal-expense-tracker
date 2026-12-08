import { useEffect, useRef } from 'react'

export function useModal(initialFocusRef, onClose, busy) {
  const modalRef = useRef(null)
  useEffect(() => {
    const previous = document.activeElement
    initialFocusRef.current?.focus()
    return () => previous?.focus()
  }, [initialFocusRef])

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape' && !busy) onClose()
      if (event.key !== 'Tab') return
      const controls = [
        ...modalRef.current.querySelectorAll(
          ':is(button, input, select):not(:disabled)',
        ),
      ]
      const first = controls[0]
      const last = controls.at(-1)
      if (!first) {
        event.preventDefault()
        return
      }
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose, busy])
  return modalRef
}
