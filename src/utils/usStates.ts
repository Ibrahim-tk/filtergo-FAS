const NAMES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut',
  DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois',
  IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland',
  MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana',
  NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York',
  NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania',
  RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah',
  VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
};

/** The state in a territory like "Dallas–Fort Worth, TX", spelled out ("Texas"); empty when there is none. */
export function territoryState(territory: string): string {
  const idx = territory.lastIndexOf(',');
  if (idx === -1) return '';
  const code = territory.slice(idx + 1).trim();
  return NAMES[code.toUpperCase()] ?? code;
}

/** Flag image for a territory's state ("Dallas–Fort Worth, TX" → Texas flag), or the US flag when there's no state. */
export function territoryFlagUrl(territory: string): string {
  const idx = territory.lastIndexOf(',');
  const code = idx === -1 ? '' : territory.slice(idx + 1).trim().toUpperCase();
  return NAMES[code] ? `https://flagcdn.com/us-${code.toLowerCase()}.svg` : 'https://flagcdn.com/us.svg';
}
