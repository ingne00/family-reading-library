'use strict';

const status = document.getElementById('status');
const shelf = document.getElementById('shelf');
const reader = document.getElementById('reader');
const frame = document.getElementById('edition');
const books = document.getElementById('books');
const back = document.getElementById('back');
const labels = { html: '그림과 낭독', pdf: 'PDF 받기' };
let currentBookUrl;
let previousButton;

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
    const type = format === 'html' ? 'text/html;charset=utf-8' : 'application/pdf';
    const url = URL.createObjectURL(new Blob([data], { type }));
    if (format === 'html') {
      if (currentBookUrl) URL.revokeObjectURL(currentBookUrl);
      currentBookUrl = url;
      previousButton = button;
      frame.src = url;
      reader.hidden = false;
      shelf.hidden = true;
      back.focus();
    } else {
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
  frame.removeAttribute('src');
  URL.revokeObjectURL(currentBookUrl);
  currentBookUrl = undefined;
  reader.hidden = true;
  shelf.hidden = false;
  previousButton?.focus();
});

async function unlock() {
  const fragment = location.hash.slice(1);
  books.replaceChildren();
  if (!reader.hidden) back.click();
  if (!/^[A-Za-z0-9_-]{43}$/.test(fragment)) {
    status.textContent = '가족용 열기 링크로 책장을 열 수 있어요.';
    return;
  }
  status.textContent = '책장을 여는 중…';
  try {
    const raw = Uint8Array.from(atob(fragment.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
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
    status.textContent = `${manifest.length}권`;
  } catch {
    if (location.hash.slice(1) === fragment) {
      status.textContent = '책장을 열 수 없어요. 가족용 링크 전체를 주소창에 붙여넣어 주세요.';
    }
  }
}

window.addEventListener('hashchange', unlock);
unlock();
