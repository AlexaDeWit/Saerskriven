import { expect, test, type Page } from '@playwright/test';
import {
  chooseFile, openFallback, panelField, selectNode, showDetails, storefront, twoDiagramsFile,
} from './studio.fixtures.js';

async function typeAndUndo(page: Page, selector: string, name: string) {
  const f = page.locator(selector);
  await f.click();
  await page.keyboard.type('abc def');
  const typed = await f.inputValue();
  const seen: string[] = [];
  for (let i = 0; i < 4; i += 1) {
    await page.keyboard.press('Control+z');
    await page.waitForTimeout(100);
    seen.push(await f.inputValue());
  }
  const exec = await page.evaluate(() => document.execCommand('undo'));
  await page.waitForTimeout(100);
  console.log('PROBE', name, JSON.stringify({ typed, seen, exec, after: await f.inputValue(), version: page.context().browser()?.version() }));
}

test('probe plain fields', async ({ page }) => {
  await page.setContent(`<textarea id="plain"></textarea><input id="input">
  <textarea id="def"></textarea><textarea id="same"></textarea>
  <script>
  const d=document.getElementById('def'); d.addEventListener('input',()=>{d.defaultValue=d.value});
  const s=document.getElementById('same'); s.addEventListener('input',()=>{s.value=s.value});
  </script>`);
  await typeAndUndo(page, '#plain', 'plain');
  await typeAndUndo(page, '#input', 'input');
  await typeAndUndo(page, '#def', 'default');
  await typeAndUndo(page, '#same', 'same');
});

test('probe studio', async ({ page }) => {
  await openFallback(page);
  await chooseFile(page, twoDiagramsFile);
  await selectNode(page, storefront.webShop);
  await showDetails(page);
  const field = panelField(page, 'textbox', 'Description of Web shop');
  await page.evaluate(() => {
    for (const kind of ['keydown', 'beforeinput', 'input', 'focusout'])
      document.addEventListener(kind, (event) => {
        setTimeout(() => console.log('EV', kind, (event as KeyboardEvent).key ?? (event as InputEvent).inputType, event.defaultPrevented), 0);
      }, true);
  });
  page.on('console', (m) => console.log('PROBE page', m.text()));
  await field.click();
  await page.keyboard.type('ab');
  for (let i = 0; i < 3; i += 1) {
    await page.keyboard.press('Control+z');
    await page.waitForTimeout(200);
    console.log('PROBE studio', JSON.stringify(await field.inputValue()));
  }
  expect(true).toBe(true);
});
