/**
 * Tus personajes en el ranking elegido: [{ char, row, position }]. `row` trae los valores a mostrar y
 * `position` es el puesto, o null si no está en la lista.
 *
 * En Duelos, la base marca los tuyos (`is_mine`): los nombres se repiten entre cuentas, así que buscar
 * solo por nombre podría darte el puesto de otra persona. Un personaje sin duelos queda en 0.
 */
export const myRankingRows = (tag, ranking, myCharacters) => myCharacters.map((char) => {
  const isDuels = tag === 'duels'
  const index = ranking.findIndex((r) => r.player_name === char.player_name && (!isDuels || r.is_mine))
  return {
    char,
    row: isDuels ? (ranking[index] ?? {}) : char,
    position: index >= 0 ? index + 1 : null,
  }
})
