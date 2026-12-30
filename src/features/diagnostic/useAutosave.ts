import { useCallback, useEffect, useRef, useState } from 'react'
import { errorText, send } from '@/features/journey/core'

/** Réponses du client enregistrées au fil de la saisie. Les envois se suivent : une réponse ancienne n'écrase jamais une plus récente. */
export function useAutosave<T>(initial: T, body: (value: T) => unknown) {
  const [value, setValue] = useState(initial)
  const [state, setState] = useState<'saved' | 'saving' | 'error'>('saved'), [error, setError] = useState('')
  const latest = useRef(value), timer = useRef(0), queue = useRef(Promise.resolve()), pending = useRef(false), toBody = useRef(body)
  toBody.current = body

  const flush = useCallback(() => {
    window.clearTimeout(timer.current)
    if (!pending.current) return queue.current
    pending.current = false
    queue.current = queue.current.then(async () => {
      try { await send('/me/diagnostic', 'PUT', { answers: toBody.current(latest.current) }); if (!pending.current) { setState('saved'); setError('') } }
      catch (cause) { pending.current = true; setState('error'); setError(errorText(cause)) }
    })
    return queue.current
  }, [])
  const change = useCallback((next: T, now = false) => {
    latest.current = next; pending.current = true
    setValue(next); setState('saving')
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => void flush(), now ? 0 : 700)
  }, [flush])
  useEffect(() => {
    const leave = () => { if (document.visibilityState === 'hidden') void flush() }
    const retry = () => void flush()
    document.addEventListener('visibilitychange', leave)
    window.addEventListener('online', retry)
    return () => { document.removeEventListener('visibilitychange', leave); window.removeEventListener('online', retry); void flush() }
  }, [flush])
  return { value, latest, change, flush, state, error }
}
