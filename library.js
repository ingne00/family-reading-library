'use strict';

const status = document.getElementById('status');
const shelf = document.getElementById('shelf');
const reader = document.getElementById('reader');
const frame = document.getElementById('edition');
const books = document.getElementById('books');
const back = document.getElementById('back');
const help = document.getElementById('link-help');
const invitation = document.getElementById('invitation');
const copyLink = document.getElementById('copy-link');
const labels = { html: '그림과 낭독', pdf: 'PDF 받기' };
let previousButton;
const validKey = /^[A-Za-z0-9_-]{43}$/;

if (/KAKAOTALK/i.test(navigator.userAgent)) help.open = true;

async function decode(name, key) {
  const response = await fetch(name, { cache: 'no-cache' });
  if (!response.ok) throw Error('Library file unavailable');
  const view = new Uint8Array(await response.arrayBuffer());
  const parameters = { name: 'AES-GCM', iv: view.subarray(0, 12) };
  return crypto.subtle.decrypt(parameters, key, view.subarray(12));
}

async function openBook(book, format, key, button) {
  const linkAtOpen = location.hash;
  button.disabled = true;
  const startText = button.textContent;
  button.textContent = '불러오는 중…';
  status.textContent = '';
  try {
    const data = await decode(book[format], key);
    if (location.hash !== linkAtOpen) return;
    if (format === 'html') {
      previousButton = button;
      frame.srcdoc = new TextDecoder().decode(data);
      reader.hidden = false;
      shelf.hidden = true;
      back.focus();
    } else {
      const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = book.title + '.pdf';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    }
  } catch {
    status.textContent = '동화를 열 수 없어요. 연결을 확인한 뒤 다시 눌러 주세요.';
  } finally {
    button.textContent = startText;
    button.disabled = false;
  }
}

back.addEventListener('click', () => {
  frame.removeAttribute('srcdoc');
  reader.hidden = true;
  shelf.hidden = false;
  if (previousButton) previousButton.focus();
});

document.getElementById('open-link').addEventListener('click', () => {
  try {
    const link = new URL(invitation.value.trim());
    const here = location.pathname.replace(/index\.html$/, '');
    if (link.origin !== location.origin || link.pathname.replace(/index\.html$/, '') !== here ||
        !validKey.test(link.hash.slice(1))) throw Error('Incomplete invitation');
    history.replaceState(null, '', location.pathname + location.search + link.hash);
    invitation.value = '';
    unlock();
  } catch {
    status.textContent = '채팅 메시지에서 # 뒤까지 포함한 링크 전체를 복사해 주세요.';
  }
});

copyLink.addEventListener('click', async () => {
  const link = location.href;
  try {
    await navigator.clipboard.writeText(link);
    status.textContent = '전체 링크를 복사했어요.';
  } catch {
    invitation.value = link;
    invitation.focus();
    invitation.select();
  }
});

async function unlock() {
  const fragment = location.hash.slice(1);
  books.textContent = '';
  if (!reader.hidden) back.click();
  copyLink.hidden = true;
  if (!validKey.test(fragment)) {
    status.textContent = '가족용 열기 링크로 책장을 열 수 있어요.';
    return;
  }
  status.textContent = '책장을 여는 중…';
  try {
    if (!window.crypto || !window.crypto.subtle) throw Error('Secure browser required');
    const raw = Uint8Array.from(atob(fragment.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const key = await window.crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    const manifest = JSON.parse(new TextDecoder().decode(await decode('library.bin', key)));
    if (location.hash.slice(1) !== fragment) return;
    for (const book of manifest) {
      const article = document.createElement('article');
      const title = document.createElement('h2');
      title.textContent = book.title;
      article.append(title);
      for (const [format, label] of Object.entries(labels)) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.addEventListener('click', () => openBook(book, format, key, button));
        article.append(button);
      }
      books.append(article);
    }
    copyLink.hidden = false;
    status.textContent = `${manifest.length}권`;
  } catch {
    if (location.hash.slice(1) === fragment) {
      status.textContent = '책장을 열 수 없어요. 가족용 링크 전체를 붙여넣거나 다른 브라우저에서 열어 주세요.';
      help.open = true;
    }
  }
}

window.addEventListener('hashchange', unlock);
unlock();
