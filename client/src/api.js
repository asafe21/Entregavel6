let token = localStorage.getItem('token');
export const getUser = () => JSON.parse(localStorage.getItem('user') || 'null');
export function setSession(d) {
  token = d ? d.token : null;
  if (d) { localStorage.setItem('token', d.token); localStorage.setItem('user', JSON.stringify(d.usuario)); }
  else { localStorage.removeItem('token'); localStorage.removeItem('user'); }
}
export async function api(path, method = 'GET', body) {
  const r = await fetch('/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
    body: body && JSON.stringify(body),
  });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && token) { setSession(null); location.reload(); }
  if (!r.ok) throw new Error(d.erro || 'Algo deu errado. Tente novamente.');
  return d;
}
