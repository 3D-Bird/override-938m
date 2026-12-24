import {unlock} from './unlock.js';
import {files} from './release.js?v=82f0063893e7f921';

const pass = document.getElementById('password');
const toggle = document.getElementById('toggle');
const submit = document.getElementById('enter');
const message = document.getElementById('message');
let bundle;
function resetMessage() {
  message.textContent = 'Refresh the page or select the lock to sign out.';
  message.classList.remove('error');
  pass.removeAttribute('aria-invalid');
}
pass.addEventListener('input', resetMessage);
resetMessage();
submit.disabled = false;
toggle.addEventListener('click', () => {
  const show = pass.type === 'password';
  pass.type = show ? 'text' : 'password';
  toggle.textContent = show ? 'Hide' : 'Show';
  toggle.setAttribute('aria-label', toggle.textContent + ' password');
});

async function download() {
  const chunks = await Promise.all(files.map(async file => {
    const response = await fetch(new URL(file, import.meta.url));
    if (!response.ok) throw new Error('Download failed');
    return response.arrayBuffer();
  }));
  return new Blob(chunks).arrayBuffer();
}

document.getElementById('gate').addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled) return;
  if (!crypto.subtle || !window.DecompressionStream) {
    message.textContent = 'Open this link in an up-to-date browser over HTTPS.';
    return;
  }
  if (!pass.value.trim()) {
    pass.value = '';
    pass.reportValidity();
    return;
  }
  resetMessage();
  submit.disabled = pass.disabled = toggle.disabled = true;
  // Mask the field again even if the player chose Show before submitting.
  pass.type = 'password';
  toggle.textContent = 'Show';
  toggle.setAttribute('aria-label', 'Show password');
  submit.textContent = 'Opening simulator…';
  message.textContent = bundle ? 'Checking password…' : 'Loading encrypted simulator…';
  try {
    bundle ??= await download();
    message.textContent = 'Checking password…';
    const simulator = await unlock(pass.value.trim(), bundle);
    pass.value = '';
    bundle = null;
    // Only render after AES-GCM has authenticated the complete original file.
    document.open();
    document.write(simulator);
    document.close();
    const lock = document.createElement('button');
    lock.type = 'button';
    lock.className = 'tool';
    lock.title = 'Lock simulator';
    lock.setAttribute('aria-label', lock.title);
    lock.innerHTML = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="10" width="16" height="12" rx="3"/><path d="M7 10V7a5 5 0 0 1 10 0v3M12 15v2"/></svg>';
    lock.addEventListener('click', () => {
      document.documentElement.hidden = true;
      location.reload();
    });
    document.querySelector('#home header .right').append(lock);
    // Do not restore an unlocked simulator via the browser's back/forward cache.
    window.addEventListener('pagehide', () => { document.documentElement.hidden = true; });
    window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
  } catch (error) {
    submit.disabled = pass.disabled = toggle.disabled = false;
    submit.textContent = 'Open simulator';
    message.classList.add('error');
    if (error.name === 'OperationError') {
      pass.value = '';
      pass.setAttribute('aria-invalid', 'true');
    } else bundle = null;
    message.textContent = error.name === 'OperationError'
      ? 'Incorrect password. Check the team password and try again.'
      : 'The simulator could not load. Check your connection and refresh.';
    pass.focus();
    pass.select();
  }
});
