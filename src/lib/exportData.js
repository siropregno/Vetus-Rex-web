import { supabase } from './supabase'
import logger from '../utils/logger'

/** Baja un archivo con todo lo que devuelve export_my_data (migración 0023 del juego) sobre la cuenta. */
export const downloadMyData = async (now = new Date()) => {
  try {
    const { data, error } = await supabase.rpc('export_my_data')
    if (error) throw error
    if (!data) throw new Error('No data')
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    const link = Object.assign(document.createElement('a'), { href: url, download: `vetus-rex-${now.toLocaleDateString('sv-SE')}.json` })
    link.click()
    // La descarga ya empezó, pero algunos navegadores leen la dirección un instante después.
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    return { error: null }
  } catch (error) {
    logger.error('Error exporting data:', error)
    return { error }
  }
}
