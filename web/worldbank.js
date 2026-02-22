const API = 'https://api.worldbank.org/v2';

const INDICATORS = {
  lifeExpectancy: 'SP.DYN.LE00.IN', // years
  mortalityUnder5: 'SH.DYN.MORT',   // per 1,000 live births
  healthSpendPerCapita: 'SH.XPD.CHEX.PC.CD', // current US$
  obesity18plus: 'SH.STA.OB18.ZS', // % of adults
  population: 'SP.POP.TOTL', // count
};

export const indicators = INDICATORS;

async function wbFetch(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`WorldBank error: ${res.status}`);
  return res.json();
}

export async function listCountries() {
  const url = `${API}/country?format=json&per_page=400`;
  const data = await wbFetch(url);
  // data[1] array
  return (data?.[1] || [])
    .filter(c => c.region?.value !== 'Aggregates')
    .map(c => ({ id: c.id, name: c.name, region: c.region?.value }));
}

export async function latestIndicator(countryId, indicatorId) {
  const url = `${API}/country/${countryId}/indicator/${indicatorId}?format=json&per_page=60`;
  const data = await wbFetch(url);
  const series = (data?.[1] || []).filter(d => d.value != null);
  if (!series.length) return { value: null, date: null };
  const latest = series[0];
  return { value: latest.value, date: latest.date, series };
}

export async function multiLatest(countryId) {
  const entries = await Promise.all([
    latestIndicator(countryId, INDICATORS.lifeExpectancy),
    latestIndicator(countryId, INDICATORS.mortalityUnder5),
    latestIndicator(countryId, INDICATORS.healthSpendPerCapita),
    latestIndicator(countryId, INDICATORS.obesity18plus),
    latestIndicator(countryId, INDICATORS.population),
  ]);
  return {
    lifeExpectancy: entries[0],
    mortalityUnder5: entries[1],
    healthSpendPerCapita: entries[2],
    obesity18plus: entries[3],
    population: entries[4],
  };
}

