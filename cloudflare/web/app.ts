import type { Batch, Translations } from '../src/protocol.ts';
import { exportXml, toPobCode } from './export.ts';

// Provided by the script tags in pages/base.html.
declare const $: any;
declare const ClipboardJS: any;

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const form = byId<HTMLFormElement>('form');
const account = byId<HTMLInputElement>('accountName');
const character = byId<HTMLInputElement>('character');
const submit = byId<HTMLInputElement>('fsubmit');
const output = byId('pobcode');
const errorBox = byId('errors');

const STATUS_MESSAGES: Record<string, string> = {
  500: 'Garena 伺服器錯誤',
  404: '角色名稱不正確',
  403: '帳號不正確或角色資訊未公開',
};

function showInstallPrompt() {
  const link = document.createElement('a');
  link.href = document.querySelector<HTMLLinkElement>('link[rel=chrome-webstore-item]')!.href;
  link.target = '_blank';
  link.textContent = '前往 Chrome 線上應用程式商店';
  output.replaceChildren('請先安裝 Chrome 擴充套件。', document.createElement('br'), link);
}

function showErrors(errors: string[]) {
  errorBox.hidden = errors.length === 0;
  byId('errorCount').textContent = String(errors.length);
  byId('errorList').replaceChildren(
    ...errors.map((text) => {
      const li = document.createElement('li');
      li.textContent = text;
      return li;
    }),
  );
}

async function send(batch: Batch): Promise<Translations> {
  const response = await fetch('/api/translate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(batch),
  });
  if (!response.ok) throw new Error(`翻譯伺服器錯誤 (${response.status})`);
  return response.json();
}

async function run() {
  output.textContent = '';
  showErrors([]);
  const message = { accountName: account.value, character: character.value };
  history.pushState({}, '', '?' + new URLSearchParams(message));
  if (!('chrome' in window)) {
    output.textContent = '請使用 Chrome 瀏覽器';
    return;
  }
  if (chrome.runtime === undefined) return showInstallPrompt();
  const reply: any = await new Promise((resolve) =>
    chrome.runtime.sendMessage(form.dataset.extensionId!, message, resolve),
  );
  if (reply === undefined) return showInstallPrompt();
  if (reply.error !== undefined) {
    output.textContent = '錯誤：' + (STATUS_MESSAGES[reply.status] ?? '未知錯誤');
    return;
  }
  const { xml, errors } = await exportXml(reply.items, reply['passive-skills'], send);
  output.textContent = await toPobCode(xml);
  showErrors(errors);
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  submit.disabled = true;
  submit.value = '處理中...';
  try {
    await run();
  } catch (error) {
    console.error(error);
    output.textContent = '錯誤：' + (error instanceof Error ? error.message : error);
  } finally {
    submit.disabled = false;
    submit.value = '送出';
  }
});

const query = new URLSearchParams(location.search);
account.value = query.get('accountName') ?? '';
character.value = query.get('character') ?? '';

const clipboard = new ClipboardJS('#copyButton');
clipboard.on('success', (e: any) => {
  $('#copyButton').popup('toggle');
  e.clearSelection();
});
clipboard.on('error', () => alert('無法自動複製，請使用滑鼠點三下 & Ctrl+C'));
$('.ui.accordion').accordion();
