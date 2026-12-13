// One person = one count. The same person can be saved more than once: in two campaigns, found by Apollo and
// also named in a prompt, or added again with an email after first being added by name. They are the same person
// when the email matches, or the LinkedIn profile matches, or the full name at the same company matches.

const norm = (s: any) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

/** Every key that identifies this person (most specific first). Empty when nothing identifies them. */
export function personKeys(p: any): string[] {
  const keys: string[] = [];
  const email = norm(p?.email || p?.to_email);
  if (email.includes('@')) keys.push('e:' + email);
  const li = norm(p?.professional_profile_url || p?.linkedin_url).replace(/^https?:\/\/([a-z]{2,3}\.)?(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  if (li.includes('linkedin.com/in/')) keys.push('l:' + li);
  const name = norm(p?.full_name || [p?.first_name, p?.last_name].filter(Boolean).join(' ')).replace(/[^a-z0-9 ]/g, '');
  const company = norm(p?.company_name || p?.company || p?.company_domain).replace(/[^a-z0-9 ]/g, '');
  if (name && company) keys.push('n:' + name + '|' + company);
  return keys;
}

/** The list with each person once (the first record wins). People nothing identifies are each kept. */
export function uniquePeople<T>(list: T[]): T[] {
  const seen = new Set<string>(); const out: T[] = [];
  for (const p of list) {
    const keys = personKeys(p);
    if (keys.length && keys.some(k => seen.has(k))) { keys.forEach(k => seen.add(k)); continue; }
    keys.forEach(k => seen.add(k)); out.push(p);
  }
  return out;
}

/** The saved record that is the same person as `p`, if any. */
export function findSamePerson<T>(list: T[], p: any): T | undefined {
  const keys = new Set(personKeys(p)); if (!keys.size) return undefined;
  return list.find(x => personKeys(x).some(k => keys.has(k)));
}
