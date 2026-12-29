"""
Testa o app publicado em uma subpasta (como no GitHub Pages) e a atualização
de uma versão já aberta. Uso: npm run build && python3 tests/publicacao.py
"""
import functools, http.server, os, shutil, sys, tempfile, threading
from playwright.sync_api import sync_playwright

root = tempfile.mkdtemp()
site = os.path.join(root, 'meu-repositorio')
shutil.copytree('dist', site)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=root))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f'http://localhost:{server.server_port}/meu-repositorio/'
failed = []


def check(name, ok):
    print(('OK    ' if ok else 'FALHA ') + name)
    ok or failed.append(name)


with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={'width': 360, 'height': 740}, has_touch=True, is_mobile=True)
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url)
    page.locator('.canvas-wrap canvas').wait_for()
    page.evaluate('navigator.serviceWorker.ready.then(() => true)')
    page.reload()
    page.get_by_label('Nome do projeto').fill('Antes da atualização')
    page.wait_for_timeout(900)
    check('abre em subpasta', True)
    ctx.set_offline(True)
    page.reload()
    check('abre offline em subpasta', page.get_by_label('Nome do projeto').input_value() == 'Antes da atualização')
    ctx.set_offline(False)

    # Nova versão publicada: muda o service worker.
    with open(os.path.join(site, 'sw.js'), 'a') as f:
        f.write('\n// nova versao\n')
    page.evaluate('navigator.serviceWorker.getRegistration().then(r => r.update())')
    button = page.get_by_role('button', name='Mais opções').filter(has_text='Atualizar')
    button.wait_for(timeout=15000)
    check('avisa que há atualização sem recarregar sozinho', True)
    button.click()
    page.evaluate('window.__old = true')
    page.get_by_role('button', name='Atualizar agora').click()
    page.wait_for_function('!window.__old', timeout=15000)
    page.locator('.canvas-wrap canvas').wait_for()
    check('atualiza e mantém o projeto', page.get_by_label('Nome do projeto').input_value() == 'Antes da atualização')
    check('sem erros de página', not errors)
    browser.close()
server.shutdown()
sys.exit(1 if failed else 0)
