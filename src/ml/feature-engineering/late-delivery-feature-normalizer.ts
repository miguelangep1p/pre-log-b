const ORDER_REGION_CANONICAL_VALUES = new Set([
  'Canada',
  'Caribbean',
  'Central Africa',
  'Central America',
  'Central Asia',
  'East Africa',
  'East of USA',
  'Eastern Asia',
  'Eastern Europe',
  'North Africa',
  'Northern Europe',
  'Oceania',
  'South America',
  'South Asia',
  'Southeast Asia',
  'Southern Africa',
  'Southern Europe',
  'West Africa',
  'West Asia',
  'Western Europe',
]);

const MARKET_CANONICAL_VALUES = new Set([
  'Africa',
  'Europe',
  'LATAM',
  'Pacific Asia',
  'USCA',
]);

const SHIPPING_MODE_CANONICAL_VALUES = new Set([
  'First Class',
  'Same Day',
  'Second Class',
  'Standard Class',
]);

const ORDER_REGION_ALIASES: Record<string, string> = {
  africa: 'North Africa',
  canada: 'Canada',
  caribbean: 'Caribbean',
  'central africa': 'Central Africa',
  'central america': 'Central America',
  'central asia': 'Central Asia',
  'east africa': 'East Africa',
  'east of usa': 'East of USA',
  'east usa': 'East of USA',
  'eastern asia': 'Eastern Asia',
  'eastern europe': 'Eastern Europe',
  europe: 'Western Europe',
  latam: 'South America',
  'north africa': 'North Africa',
  'northern europe': 'Northern Europe',
  oceania: 'Oceania',
  'pacific asia': 'Southeast Asia',
  'south america': 'South America',
  'south asia': 'South Asia',
  'southeast asia': 'Southeast Asia',
  'southern africa': 'Southern Africa',
  'southern europe': 'Southern Europe',
  usca: 'East of USA',
  'west africa': 'West Africa',
  'west asia': 'West Asia',
  'west of usa': 'East of USA',
  'west usa': 'East of USA',
  'western europe': 'Western Europe',
};

const MARKET_ALIASES: Record<string, string> = {
  africa: 'Africa',
  'central africa': 'Africa',
  'east africa': 'Africa',
  'north africa': 'Africa',
  'southern africa': 'Africa',
  'west africa': 'Africa',
  europe: 'Europe',
  'eastern europe': 'Europe',
  'northern europe': 'Europe',
  'southern europe': 'Europe',
  'western europe': 'Europe',
  latam: 'LATAM',
  caribbean: 'LATAM',
  'central america': 'LATAM',
  'south america': 'LATAM',
  'pacific asia': 'Pacific Asia',
  'central asia': 'Pacific Asia',
  'eastern asia': 'Pacific Asia',
  oceania: 'Pacific Asia',
  'south asia': 'Pacific Asia',
  'southeast asia': 'Pacific Asia',
  'west asia': 'Pacific Asia',
  usca: 'USCA',
  canada: 'USCA',
  'east of usa': 'USCA',
  'west of usa': 'USCA',
};

const SHIPPING_MODE_ALIASES: Record<string, string> = {
  first: 'First Class',
  'first class': 'First Class',
  same: 'Same Day',
  'same day': 'Same Day',
  second: 'Second Class',
  'second class': 'Second Class',
  standard: 'Standard Class',
  'standard class': 'Standard Class',
};

const DEFAULT_ORDER_REGION_BY_MARKET: Record<string, string> = {
  Africa: 'North Africa',
  Europe: 'Western Europe',
  LATAM: 'South America',
  'Pacific Asia': 'Southeast Asia',
  USCA: 'East of USA',
};

function normalizeKey(value: string | null | undefined): string {
  return (value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');
}

export function normalizeLateDeliveryMarket(value: string): string {
  const trimmed = value.trim();
  if (MARKET_CANONICAL_VALUES.has(trimmed)) {
    return trimmed;
  }

  const normalized = normalizeKey(value);
  return MARKET_ALIASES[normalized] ?? trimmed;
}

export function normalizeLateDeliveryOrderRegion(
  orderRegion: string,
  market?: string | null,
): string {
  const trimmed = orderRegion.trim();
  if (ORDER_REGION_CANONICAL_VALUES.has(trimmed)) {
    return trimmed;
  }

  const normalized = normalizeKey(orderRegion);
  if (ORDER_REGION_ALIASES[normalized]) {
    return ORDER_REGION_ALIASES[normalized];
  }

  const normalizedMarket = market ? normalizeLateDeliveryMarket(market) : null;
  if (normalizedMarket && DEFAULT_ORDER_REGION_BY_MARKET[normalizedMarket]) {
    return DEFAULT_ORDER_REGION_BY_MARKET[normalizedMarket];
  }

  return 'East of USA';
}

export function normalizeLateDeliveryShippingMode(value: string): string {
  const trimmed = value.trim();
  if (SHIPPING_MODE_CANONICAL_VALUES.has(trimmed)) {
    return trimmed;
  }

  const normalized = normalizeKey(value);
  return SHIPPING_MODE_ALIASES[normalized] ?? 'Standard Class';
}
