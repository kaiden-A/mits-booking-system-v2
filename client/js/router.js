export function getRoute() {
  const value = window.location.hash.replace(/^#/, '') || '/dashboard';
  const [path, queryString] = value.split('?');
  return {
    path: path || '/dashboard',
    query: new URLSearchParams(queryString || '')
  };
}

export function navigate(path) {
  if (window.location.hash === `#${path}`) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    return;
  }
  window.location.hash = path;
}
