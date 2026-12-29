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
 * para a 1ª. A lista partiu da SPEC, seção 5.4; G, G7, D e A7 foram trocados
 * pelas digitações que o usuário usa (formas fechadas, sem corda solta).
 */
export const POSITION_OVERRIDES: Record<string, Record<string, string>> = {
  // Ré–Sol–Si–Ré (D4, G4, B4, D5)
  '62-67-71-74': {
    // Maiores
    G: '5435',
    C: '2012',
    D: '4234',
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
    G7: '3435',
    D7: '0214',
    E7: '2100',
    A7: '5657',
    C7: '2312',
    B7: '1201',
  },
}
