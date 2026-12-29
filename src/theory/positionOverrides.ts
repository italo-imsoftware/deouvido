/**
 * Sobreposições manuais de posições de acordes. Têm prioridade sobre o gerador.
 *
 * Para trocar a digitação de um acorde, edite a posição aqui. Para um acorde
 * que ainda não está na lista, acrescente uma linha.
 *
 * Notação: casas da 4ª para a 1ª corda; 0 = corda solta. Acima da casa 9, separe
 * com hífen: "10-9-8-10".
 *
 * Cada bloco vale para uma afinação, identificada pelo MIDI das cordas da 4ª
 * para a 1ª. A lista inicial é a da SPEC, seção 5.4.
 */
export const POSITION_OVERRIDES: Record<string, Record<string, string>> = {
  // Ré–Sol–Si–Ré (D4, G4, B4, D5)
  '62-67-71-74': {
    // Maiores
    G: '0000',
    C: '2012',
    D: '0234',
    A: '2222',
    E: '2102',
    F: '3213',
    // Menores
    Am: '2212',
    Em: '2002',
    Dm: '0233',
    Bm: '4434',
    'F#m': '4224',
    // Com sétima
    G7: '0003',
    D7: '0214',
    E7: '2100',
    A7: '2225',
    C7: '2312',
    B7: '1201',
  },
}
