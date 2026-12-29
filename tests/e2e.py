"""
Testes no navegador (Chromium): mouse no computador e toque em tela de celular.
Uso: npm run build && npm run preview (porta 4173) e depois: npm run test:e2e
Requer: pip install playwright pillow && playwright install chromium
"""
import io, json, os, re, sys, tempfile, zipfile
from PIL import Image
from playwright.sync_api import sync_playwright

URL = os.environ.get('APP_URL', 'http://localhost:4173/')
SHOTS = os.environ.get('SHOTS', tempfile.mkdtemp())
results, errors = [], []


def check(name, ok, info=''):
    results.append((name, ok))
    print(('OK    ' if ok else 'FALHA ') + name + ('' if ok else f'  {info}'))


class App:
    def __init__(self, page):
        self.p = page

    def btn(self, name):
        return self.p.get_by_role('button', name=name, exact=True).first

    def tool(self, name):
        self.p.get_by_role('navigation', name='Ferramentas').get_by_role('button', name=name, exact=True).click()

    def panel(self, name):
        tabs = self.p.get_by_role('navigation', name='Painéis')
        if tabs.is_visible():
            tabs.get_by_role('button', name=name).click()

    def xy(self, x, y):
        """Centro do pixel (x, y) do sprite em coordenadas de tela."""
        self.p.wait_for_timeout(40)
        c = self.p.locator('.canvas-wrap canvas')
        v = json.loads(c.get_attribute('data-view'))
        b = c.bounding_box()
        return b['x'] + v['x'] + (x + .5) * v['scale'], b['y'] + v['y'] + (y + .5) * v['scale']

    def drag(self, a, b):
        self.p.mouse.move(*self.xy(*a))
        self.p.mouse.down()
        self.p.mouse.move(*self.xy(*b), steps=8)
        self.p.mouse.up()

    def click(self, x, y):
        self.p.mouse.click(*self.xy(x, y))

    def color(self, hexa):
        self.panel('Cores')
        f = self.p.get_by_label('Hexadecimal')
        f.fill(hexa)
        f.press('Enter')
        self.panel('Cores')

    def export(self, label='Imagem composta'):
        self.btn('Importar ou exportar').click()
        with self.p.expect_download() as d:
            self.p.get_by_role('dialog').get_by_role('button', name=label).click()
        data = open(d.value.path(), 'rb').read()
        return data

    def image(self, label='Imagem composta'):
        return Image.open(io.BytesIO(self.export(label))).convert('RGBA')

    def count(self):
        return sum(1 for p in self.image().get_flattened_data() if p[3])

    def saved(self):
        self.p.wait_for_timeout(700)
        self.p.get_by_role('status').filter(has_text='Salvo').wait_for()


def watch(page):
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    page.on('dialog', lambda d: d.accept())


def desktop(browser):
    ctx = browser.new_context(viewport={'width': 1280, 'height': 800}, accept_downloads=True)
    page = ctx.new_page(); watch(page)
    page.goto(URL); page.locator('.canvas-wrap canvas').wait_for()
    a = App(page)
    RED, BLUE = (255, 0, 0, 255), (0, 0, 255, 255)

    img = a.image()
    check('projeto padrão 48x64 transparente', img.size == (48, 64) and img.getbbox() is None, img.size)

    a.color('#FF0000')
    a.click(0, 0); a.click(47, 63)
    img = a.image()
    check('lápis: pixel exato nos cantos', img.getpixel((0, 0)) == RED and img.getpixel((47, 63)) == RED and a.count() == 2)

    a.btn('Desfazer').click(); check('desfazer', a.count() == 1)
    a.btn('Refazer').click(); check('refazer', a.count() == 2)
    page.keyboard.press('Control+z'); page.keyboard.press('Control+y')
    check('atalhos Ctrl+Z / Ctrl+Y', a.count() == 2)

    a.tool('Borracha'); a.click(0, 0); check('borracha', a.count() == 1)
    a.btn('Limpar camada').click(); check('limpar camada', a.count() == 0)
    a.btn('Desfazer').click(); check('desfazer a limpeza', a.count() == 1)
    a.btn('Limpar camada').click()

    a.tool('Linha'); a.drag((2, 2), (12, 2))
    img = a.image()
    check('linha', a.count() == 11 and img.getpixel((2, 2)) == RED and img.getpixel((12, 2)) == RED, a.count())
    a.btn('Limpar camada').click()

    a.tool('Retângulo'); a.drag((5, 5), (14, 12))
    check('retângulo (contorno)', a.count() == 2 * 10 + 2 * 6, a.count())
    a.tool('Balde'); a.color('#0000FF'); a.click(8, 8)
    img = a.image()
    check('balde preenche só o interior', img.getpixel((8, 8)) == BLUE and img.getpixel((5, 5)) == RED and img.getpixel((0, 0))[3] == 0 and a.count() == 80, a.count())
    a.btn('Limpar camada').click()

    a.tool('Preenchido'); a.drag((10, 10), (13, 14))
    check('retângulo preenchido', a.count() == 20, a.count())

    a.color('#000000'); a.tool('Conta-gotas'); a.click(11, 11)
    a.panel('Cores')
    page.wait_for_timeout(150)
    check('conta-gotas', page.get_by_label('Hexadecimal').input_value() == '#0000FF', page.get_by_label('Hexadecimal').input_value())

    a.tool('Seleção'); a.drag((10, 10), (11, 11))
    a.tool('Mover'); a.drag((10, 10), (30, 30))
    img = a.image()
    check('mover seleção', img.getpixel((30, 30)) == BLUE and img.getpixel((31, 31)) == BLUE and img.getpixel((10, 10))[3] == 0 and a.count() == 20, a.count())
    a.btn('Mover 1px right').click()
    img = a.image()
    check('mover 1px pela seta', img.getpixel((32, 30)) == BLUE and img.getpixel((30, 30))[3] == 0)
    a.btn('Desfazer').click(); a.btn('Desfazer').click()
    img = a.image()
    check('desfazer o movimento', img.getpixel((10, 10)) == BLUE and img.getpixel((30, 30))[3] == 0)

    a.tool('Seleção'); a.drag((0, 0), (3, 3))
    a.tool('Lápis'); a.color('#FF0000'); a.drag((0, 1), (9, 1))
    check('desenho limitado à seleção', a.count() == 24, a.count())
    page.keyboard.press('Escape'); a.btn('Limpar camada').click()

    # Transparência
    a.color('#FF000080'); a.tool('Lápis'); a.click(1, 1)
    check('alfa 128 preservado na exportação', a.image().getpixel((1, 1)) == (255, 0, 0, 128), a.image().getpixel((1, 1)))
    a.color('#C8640A03'); a.click(2, 2)
    check('alfa muito baixo sem alterar RGB', a.image().getpixel((2, 2)) == (200, 100, 10, 3), a.image().getpixel((2, 2)))
    a.btn('Limpar camada').click()

    # Camadas
    a.color('#FF0000'); a.click(4, 4)
    a.btn('Nova').click(); a.color('#0000FF'); a.click(4, 4); a.click(6, 6)
    check('camada de cima cobre a de baixo', a.image().getpixel((4, 4)) == BLUE)
    active = a.image('Camada ativa')
    check('exportar camada individual', sum(1 for p in active.get_flattened_data() if p[3]) == 2 and active.size == (48, 64))
    a.btn('Ocultar Camada 2').click(); check('ocultar camada', a.image().getpixel((4, 4)) == RED)
    a.click(20, 20)
    a.btn('Mostrar Camada 2').click(); check('camada oculta não recebe desenho', a.count() == 2)
    a.btn('Descer camada').click(); check('reordenar camadas', a.image().getpixel((4, 4)) == RED)
    a.btn('Subir camada').click()
    s = page.get_by_label('Opacidade da camada'); s.focus(); s.press('Home')
    for _ in range(5): s.press('PageUp')
    px = a.image().getpixel((6, 6))
    check('opacidade da camada', px[:3] == (0, 0, 255) and 0 < px[3] < 255, px)
    a.btn('Bloquear Camada 2').click(); a.click(20, 20); a.btn('Limpar camada').click()
    check('camada bloqueada não muda', a.count() == 2)
    check('excluir desabilitado se bloqueada', a.btn('Excluir camada').is_disabled())
    a.btn('Desbloquear Camada 2').click()
    n = page.get_by_label('Nome da camada'); n.fill('Chapéu'); n.press('Enter')
    check('renomear camada', a.btn('Chapéu' ) is not None and page.locator('.layer-name', has_text='Chapéu').count() == 1)
    a.btn('Duplicar').click(); check('duplicar camada', page.locator('.layers li').count() == 3)
    z = zipfile.ZipFile(io.BytesIO(a.export('Todas as camadas (.zip)')))
    check('exportar todas as camadas (.zip)', len(z.namelist()) == 3 and all(Image.open(io.BytesIO(z.read(f))).size == (48, 64) for f in z.namelist()), z.namelist())
    a.btn('Excluir camada').click(); check('excluir camada', page.locator('.layers li').count() == 2)

    # Salvamento e recuperação
    name = page.get_by_label('Nome do projeto'); name.fill('Peão teste'); name.blur()
    before = a.export()
    a.saved(); page.reload(); page.locator('.canvas-wrap canvas').wait_for()
    check('recupera após recarregar', page.get_by_label('Nome do projeto').input_value() == 'Peão teste' and a.export() == before and page.locator('.layers li').count() == 2)
    a.tool('Lápis'); a.color('#00FF00'); a.click(40, 40)
    px = a.image().getpixel((40, 40)); before = a.export(); a.saved(); page.close()
    page = ctx.new_page(); watch(page); page.goto(URL); page.locator('.canvas-wrap canvas').wait_for(); a = App(page)
    check('recupera após fechar e reabrir', px[:3] == (0, 255, 0) and 0 < px[3] < 255 and a.export() == before, (px, a.image().getpixel((40, 40))))

    # Grade e zoom
    g = page.get_by_role('button', name='Mostrar ou esconder grade'); g.click()
    check('esconder grade', g.get_attribute('aria-pressed') == 'false'); g.click()
    zoom = lambda: int(page.get_by_label('Zoom', exact=True).inner_text().rstrip('%'))
    z0 = zoom(); a.btn('Aumentar zoom').click(); z1 = zoom(); a.btn('Diminuir zoom').click(); z2 = zoom()
    check('zoom + e -', z1 > z0 and z2 < z1, (z0, z1, z2))
    for _ in range(12): a.btn('Aumentar zoom').click()
    check('zoom alto (>= 6000%)', zoom() >= 6000, zoom())
    a.btn('Ajustar à tela').click()

    # Novo, abrir, excluir
    a.btn('Novo projeto').click()
    d = page.get_by_role('dialog')
    d.get_by_label('Nome do novo projeto').fill('Pequeno'); d.get_by_label('Largura').fill('17'); d.get_by_label('Altura').fill('9')
    d.get_by_role('button', name='Criar').click()
    check('projeto com tamanho personalizado', a.image().size == (17, 9))
    a.btn('Abrir projeto').click()
    d = page.get_by_role('dialog'); d.locator('.project', has_text='Peão teste').click()
    check('abrir projeto salvo', a.image().size == (48, 64))
    a.btn('Abrir projeto').click(); d = page.get_by_role('dialog')
    d.get_by_role('button', name='Excluir Pequeno').click()
    page.get_by_role('alertdialog').get_by_role('button', name='Excluir').click(); page.wait_for_timeout(300)
    d.get_by_role('button', name='Fechar').click(); a.btn('Abrir projeto').click()
    check('excluir projeto', page.locator('.project', has_text='Pequeno').count() == 0); page.keyboard.press('Escape')

    # Importação: PNG gerado por outra biblioteca (RGBA e paletizado com tRNS)
    src = Image.new('RGBA', (20, 30), (0, 0, 0, 0))
    src.putpixel((0, 0), (12, 34, 56, 7)); src.putpixel((19, 29), (200, 150, 100, 255))
    for label, img in [('RGBA', src), ('indexado', src.convert('P'))]:
        buf = io.BytesIO(); img.save(buf, 'PNG')
        a.btn('Importar ou exportar').click()
        page.get_by_test_id('png-file').set_input_files({'name': f'imp_{label}.png', 'mimeType': 'image/png', 'buffer': buf.getvalue()})
        page.get_by_role('dialog').get_by_role('button', name='Novo projeto').click()
        out = a.image()
        check(f'importar PNG {label}: dimensões e alfa', out.size == (20, 30) and out.tobytes() == Image.open(io.BytesIO(buf.getvalue())).convert('RGBA').tobytes())
    a.btn('Importar ou exportar').click()
    page.get_by_test_id('png-file').set_input_files({'name': 'camada.png', 'mimeType': 'image/png', 'buffer': buf.getvalue()})
    page.get_by_role('dialog').get_by_role('button', name='Nova camada').click()
    check('importar PNG como camada', page.locator('.layers li').count() == 2)

    # Paletas
    a.color('#123456'); page.get_by_role('button', name='Adicionar cor').click()
    page.get_by_label('Nome da nova paleta').fill('Minha'); page.locator('.row', has=page.get_by_label('Nome da nova paleta')).get_by_role('button', name='Salvar').click()
    page.wait_for_timeout(300); a.saved(); page.reload(); page.locator('.canvas-wrap canvas').wait_for()
    page.get_by_label('Paletas salvas').select_option(label='Minha')
    page.get_by_role('button', name='Carregar').click()
    check('salvar e carregar paleta', page.get_by_role('button', name='Cor #123456').count() >= 1)
    page.screenshot(path=f'{SHOTS}/desktop.png')
    ctx.close()


def mobile(browser):
    ctx = browser.new_context(viewport={'width': 360, 'height': 740}, device_scale_factor=3, has_touch=True, is_mobile=True, accept_downloads=True)
    page = ctx.new_page(); watch(page)
    page.goto(URL); page.locator('.canvas-wrap canvas').wait_for()
    a = App(page)
    cdp = ctx.new_cdp_session(page)

    def touch(kind, *pts):
        cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(pts)]})

    page.screenshot(path=f'{SHOTS}/mobile.png')
    page.touchscreen.tap(*a.xy(10, 10))
    check('toque: ponto único', a.count() == 1, a.count())
    touch('touchStart', a.xy(5, 20))
    for x in range(6, 26): touch('touchMove', a.xy(x, 20))
    touch('touchEnd')
    check('toque: arrastar desenha traço contínuo', a.count() == 22, a.count())

    zoom = lambda: int(page.get_by_label('Zoom', exact=True).inner_text().rstrip('%'))
    z0, n0 = zoom(), a.count()
    b = page.locator('.canvas-wrap canvas').bounding_box()
    cx, cy = b['x'] + b['width'] / 2, b['y'] + b['height'] / 2
    touch('touchStart', (cx - 30, cy))
    touch('touchStart', (cx - 30, cy), (cx + 30, cy))
    for d in range(35, 101, 5): touch('touchMove', (cx - d, cy), (cx + d, cy))
    touch('touchEnd')
    check('toque: pinça amplia sem riscar', zoom() > z0 and a.count() == n0, (z0, zoom(), n0, a.count()))
    a.btn('Ajustar à tela').click()

    h0 = page.locator('main').bounding_box()['height']
    a.panel('Camadas')
    h1 = page.locator('main').bounding_box()['height']
    page.screenshot(path=f'{SHOTS}/mobile_camadas.png')
    a.panel('Camadas')
    h2 = page.locator('main').bounding_box()['height']
    check('celular: painel abre e recolhe', h1 < h0 and h2 == h0, (h0, h1, h2))
    a.panel('Cores'); page.screenshot(path=f'{SHOTS}/mobile_cores.png'); a.panel('Cores')
    overflow = page.evaluate('document.documentElement.scrollWidth - window.innerWidth')
    check('celular: sem rolagem horizontal na página', overflow <= 0, overflow)
    small = page.evaluate("""[...document.querySelectorAll('button')].filter(b => b.offsetParent).filter(b => {const r=b.getBoundingClientRect(); return r.right > innerWidth + 1 && !b.closest('.toolbar')}).map(b => b.ariaLabel)""")
    check('celular: botões dentro da tela', not small, small)

    page.set_viewport_size({'width': 740, 'height': 360}); page.wait_for_timeout(300)
    a.btn('Ajustar à tela').click(); page.screenshot(path=f'{SHOTS}/paisagem.png')
    check('celular deitado: área de desenho utilizável', page.locator('main').bounding_box()['height'] > 120, page.locator('main').bounding_box())

    # PWA e uso offline
    page.set_viewport_size({'width': 360, 'height': 740})
    page.evaluate('navigator.serviceWorker.ready.then(() => true)'); page.reload(); page.wait_for_timeout(800)
    ctx.set_offline(True); page.reload(); page.locator('.canvas-wrap canvas').wait_for()
    check('PWA: abre offline e mantém o desenho', a.count() == n0)
    man = page.evaluate("fetch(document.querySelector('link[rel=manifest]').href).then(r => r.json())")
    check('PWA: manifesto em tela cheia com ícones', man['display'] == 'fullscreen' and len(man['icons']) == 3)
    ctx.close()


def phones(browser):
    for w, h in [(320, 568), (360, 640), (412, 915)]:
        ctx = browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, has_touch=True, is_mobile=True, accept_downloads=True)
        page = ctx.new_page(); watch(page)
        page.goto(URL); page.locator('.canvas-wrap canvas').wait_for(); a = App(page)
        page.screenshot(path=f'{SHOTS}/tela_{w}x{h}.png')
        bad = page.evaluate("""[...document.querySelectorAll('button')].filter(b => b.offsetParent).filter(b => {
            const r = b.getBoundingClientRect();
            return r.width < 40 || r.height < 40 || r.left < -.5 || r.right > innerWidth + .5 || r.bottom > innerHeight + .5 || r.top < -.5 })
            .map(b => (b.ariaLabel || b.textContent) + ' ' + Math.round(b.getBoundingClientRect().width))""")
        check(f'{w}x{h}: todos os botões visíveis e com 40px ou mais', not bad, bad)
        ch = page.locator('main').bounding_box()['height']
        check(f'{w}x{h}: área de desenho com 200px de altura ou mais', ch >= 200, ch)
        ctx.close()


def android(browser):
    ctx = browser.new_context(viewport={'width': 360, 'height': 740}, has_touch=True, is_mobile=True, accept_downloads=True)
    page = ctx.new_page(); watch(page)
    page.goto(URL); page.locator('.canvas-wrap canvas').wait_for(); a = App(page)
    a.panel('Camadas'); page.wait_for_timeout(200); page.go_back(); page.wait_for_timeout(200)
    check('Voltar fecha o painel', page.locator('.panel.open').count() == 0 and page.url == URL)
    a.btn('Mais opções').click(); page.wait_for_timeout(200); page.go_back(); page.wait_for_timeout(200)
    check('Voltar fecha a janela', page.get_by_role('dialog').count() == 0 and page.url == URL)

    page.touchscreen.tap(*a.xy(3, 3))
    a.btn('Mais opções').click()
    with page.expect_download() as d:
        a.btn('Baixar cópia do projeto').click()
    copy = open(d.value.path(), 'rb').read()
    a.btn('Limpar camada').click()
    a.btn('Mais opções').click()
    page.get_by_test_id('backup-file').set_input_files({'name': 'c.zip', 'mimeType': 'application/zip', 'buffer': copy})
    page.wait_for_timeout(300)
    check('cópia de segurança: baixar e reabrir', a.count() == 1)

    a.btn('Mais opções').click()
    page.evaluate("""() => { const e = new Event('beforeinstallprompt', {cancelable: true});
        e.prompt = async () => { window.__prompted = true }; e.userChoice = Promise.resolve({outcome: 'accepted'}); dispatchEvent(e) }""")
    a.btn('Instalar aplicativo').click()
    check('botão Instalar chama o pedido do navegador (evento simulado)', page.evaluate('window.__prompted === true'))
    a.btn('Tela cheia (ligar ou desligar)').click(); page.wait_for_timeout(300)
    check('tela cheia liga', page.evaluate('!!document.fullscreenElement'))
    a.btn('Tela cheia (ligar ou desligar)').click(); page.wait_for_timeout(300)
    check('tela cheia desliga', page.evaluate('!document.fullscreenElement'))
    page.wait_for_function("document.querySelector('[data-testid=app-status]').textContent.includes('pronto para usar offline')")
    check('indica que está pronto para offline', True)
    cdp = ctx.new_cdp_session(page)
    man = cdp.send('Page.getAppManifest')
    check('Chrome lê o manifesto sem erros', not man['errors'], man['errors'])
    inst = cdp.send('Page.getInstallabilityErrors')['installabilityErrors']
    check('Chrome não aponta erros de instalação', all(e['errorId'] == 'in-incognito' for e in inst), inst)
    ctx.close()


def animation(browser):
    ctx = browser.new_context(viewport={'width': 360, 'height': 740}, has_touch=True, is_mobile=True, accept_downloads=True)
    page = ctx.new_page(); watch(page)
    page.goto(URL); page.locator('.canvas-wrap canvas').wait_for(); a = App(page)
    cv = page.locator('.canvas-wrap canvas')
    count_label = lambda: page.get_by_label('Quadro atual').inner_text()
    RED, BLUE = (255, 0, 0, 255), (0, 0, 255, 255)
    px = lambda x, y: a.image().getpixel((x, y))

    a.color('#FF0000'); page.touchscreen.tap(*a.xy(5, 5))
    a.panel('Animação')
    a.btn('Novo quadro').click()
    check('novo quadro vazio', count_label() == '2/2' and a.count() == 0, (count_label(), a.count()))
    a.panel('Animação'); a.color('#0000FF'); page.touchscreen.tap(*a.xy(10, 10)); a.panel('Animação')
    a.btn('Quadro 1').click(); check('quadro 1 mantém o próprio desenho', px(5, 5) == RED and a.count() == 1)
    a.btn('Quadro 2').click(); check('quadro 2 mantém o próprio desenho', px(10, 10) == BLUE and a.count() == 1)
    a.btn('Duplicar quadro').click(); check('duplicar quadro', count_label() == '3/3' and px(10, 10) == BLUE)
    a.btn('Mover quadro para antes').click(); check('reordenar quadro', count_label() == '2/3')
    a.btn('Excluir quadro').click(); check('excluir quadro', count_label() == '2/2')
    a.btn('Desfazer').click(); check('desfazer exclusão de quadro', count_label() == '2/3', count_label())
    a.btn('Refazer').click(); check('refazer exclusão', count_label() == '2/2', count_label())

    # Onion skin: aparece na tela, não no PNG
    a.btn('Quadro 2').click()
    a.btn('Onion skin').click()
    def screen_pixel(x, y):
        page.locator('.toast').wait_for(state='detached')
        page.wait_for_timeout(120)
        sx, sy = a.xy(x, y)
        im = Image.open(io.BytesIO(page.screenshot())).convert('RGB')
        return im.getpixel((int(sx), int(sy)))
    on = screen_pixel(5, 5)
    check('onion skin mostra o quadro anterior em vermelho', on[0] > on[1] + 40 and on[0] > on[2] + 40, on)
    check('onion skin não entra na exportação', a.count() == 1)
    a.btn('Onion skin').click()
    off = screen_pixel(5, 5)
    check('onion skin desligado', abs(off[0] - off[1]) < 10, off)

    # Reprodução
    page.get_by_label('Quadros por segundo').select_option('10')
    a.btn('Reproduzir').click()
    seen = set()
    for _ in range(20):
        page.wait_for_timeout(37); seen.add(cv.get_attribute('data-frame'))
    check('reproduz em loop', seen == {'0', '1'} and a.btn('Pausar').count() == 1, seen)
    page.touchscreen.tap(*a.xy(20, 20)); page.wait_for_timeout(100)
    check('tocar na imagem pausa sem desenhar', a.btn('Reproduzir').count() == 1 and a.count() == 1)
    a.btn('Quadro 1').click(); a.btn('Repetir em loop').click(); a.btn('Reproduzir').click(); page.wait_for_timeout(500)
    check('sem loop, para no fim', a.btn('Reproduzir').count() == 1 and cv.get_attribute('data-frame') == '0')
    # Ritmo: 8 quadros a 8 FPS sem loop devem levar cerca de 1 s
    for _ in range(6): a.btn('Novo quadro').click()
    a.btn('Quadro 1').click(); page.get_by_label('Quadros por segundo').select_option('8')
    a.btn('Reproduzir').click()
    ms = page.evaluate("""() => new Promise(done => { const t = performance.now(); const id = setInterval(() => {
        if (document.querySelector('[aria-label="Reproduzir"]')) { clearInterval(id); done(performance.now() - t) } }, 10) })""")
    check('FPS controla a velocidade (8 quadros a 8 FPS ≈ 1 s)', 850 < ms < 1300, ms)

    # Persistência
    a.saved(); page.reload(); page.locator('.canvas-wrap canvas').wait_for(); a.panel('Animação')
    check('recupera quadros, FPS e loop', count_label().endswith('/8') and page.get_by_label('Quadros por segundo').input_value() == '8'
          and a.btn('Repetir em loop').get_attribute('aria-pressed') == 'false', count_label())

    # Spritesheet gerado por outra biblioteca: 4 células 48x64 (2x2), uma vazia
    sheet = Image.new('RGBA', (96, 128), (0, 0, 0, 0))
    colors = [(10, 0, 0, 255), (20, 0, 0, 128), (30, 0, 0, 255)]
    for (x, y), c in zip([(0, 0), (48, 0), (0, 64)], colors): sheet.putpixel((x + 2, y + 3), c)
    buf = io.BytesIO(); sheet.save(buf, 'PNG')
    f = {'name': 'folha.png', 'mimeType': 'image/png', 'buffer': buf.getvalue()}
    a.btn('Importar spritesheet…').click()
    page.get_by_test_id('sheet-file').set_input_files(f)
    d = page.get_by_role('dialog')
    d.get_by_role('status').wait_for()
    check('spritesheet: divisão automática 48x64', d.get_by_label('Célula L').input_value() == '48' and d.get_by_label('Célula A').input_value() == '64'
          and '3 quadro(s)' in d.get_by_role('status').inner_text(), d.get_by_role('status').inner_text())
    page.screenshot(path=f'{SHOTS}/spritesheet.png')
    d.get_by_role('button', name='Criar novo projeto').click()
    check('spritesheet: novo projeto com 3 quadros', count_label() == '1/3', count_label())
    got = []
    for i in (1, 2, 3):
        a.btn(f'Quadro {i}').click(); got.append(px(2, 3))
    check('spritesheet: pixels e alfa exatos em ordem', got == colors, got)
    a.btn('Importar spritesheet…').click()
    page.get_by_test_id('sheet-file').set_input_files(f)
    page.get_by_role('dialog').get_by_role('button', name='Adicionar ao projeto atual').click()
    check('spritesheet: adicionar ao projeto atual', count_label() == '4/6', count_label())

    # Cópia de segurança com animação
    a.btn('Mais opções').click()
    with page.expect_download() as dl:
        a.btn('Baixar cópia do projeto').click()
    copy = open(dl.value.path(), 'rb').read()
    a.btn('Mais opções').click()
    page.get_by_test_id('backup-file').set_input_files({'name': 'c.zip', 'mimeType': 'application/zip', 'buffer': copy})
    page.wait_for_timeout(400)
    check('cópia de segurança guarda os quadros', count_label() == '4/6', count_label())
    page.screenshot(path=f'{SHOTS}/anim.png')

    for w, h in [(320, 568), (360, 640)]:
        page.set_viewport_size({'width': w, 'height': h}); page.wait_for_timeout(200)
        a.btn('Ajustar à tela').click()
        page.locator('.panel-anim .panel-body').evaluate('e => e.scrollTop = 0'); page.wait_for_timeout(2800)
        page.screenshot(path=f'{SHOTS}/anim_{w}.png')
        ch = page.locator('main').bounding_box()['height']
        check(f'{w}x{h} com timeline aberta: sobra área de desenho (>=120px)', ch >= 120, ch)
        over = page.evaluate("[...document.querySelectorAll('.tabs button, .anim-row > *')].filter(e => e.getBoundingClientRect().right > innerWidth + .5 || e.scrollWidth > e.clientWidth + 1).map(e => e.textContent || e.ariaLabel)")
        check(f'{w}x{h}: controles de animação cabem na largura', not over, over)
    ctx.close()


def migration(browser):
    ctx = browser.new_context(viewport={'width': 360, 'height': 740}, accept_downloads=True)
    page = ctx.new_page(); watch(page)
    page.goto(URL); page.locator('.canvas-wrap canvas').wait_for(); page.wait_for_timeout(900)
    # Grava um projeto no formato da versão 1.1 (sem quadros)
    page.evaluate("""() => new Promise((ok, fail) => { const r = indexedDB.open('spriteforge');
      r.onsuccess = () => { const data = new Uint8ClampedArray(48*64*4); data.set([255,0,0,255], 0);
        const tx = r.result.transaction(['projects','settings'], 'readwrite');
        tx.objectStore('projects').put({version:1, id:'antigo', name:'Projeto antigo', width:48, height:64, activeLayerId:'c',
          layers:[{id:'c', name:'Camada 1', visible:true, locked:false, opacity:1, data}], palette:['#000000'],
          grid:{visible:true,w:1,h:1,color:'#808080'}, createdAt:1, updatedAt:2});
        tx.objectStore('settings').put('antigo', 'lastProject'); tx.oncomplete = () => ok(); tx.onerror = fail } })""")
    page.reload(); page.locator('.canvas-wrap canvas').wait_for(); a = App(page)
    check('projeto da versão 1.1 abre com o desenho', page.get_by_label('Nome do projeto').input_value() == 'Projeto antigo' and a.image().getpixel((0, 0)) == (255, 0, 0, 255))
    ctx.close()


def directions(browser):
    ctx = browser.new_context(viewport={'width': 360, 'height': 740}, has_touch=True, is_mobile=True, accept_downloads=True)
    page = ctx.new_page(); watch(page)
    page.goto(URL); page.locator('.canvas-wrap canvas').wait_for(); a = App(page)
    RED, BLUE, NONE = (255, 0, 0, 255), (0, 0, 255, 255), (0, 0, 0, 0)
    px = lambda x, y: a.image().getpixel((x, y))
    d = lambda name: a.btn(f'Direção {name}')
    S, N, L, O = 'Sul (frente)', 'Norte (costas)', 'Leste (direita)', 'Oeste (esquerda)'
    quadro = lambda: page.get_by_label('Quadro atual').inner_text()
    dialog = page.get_by_role('dialog')

    a.color('#FF0000'); page.touchscreen.tap(*a.xy(5, 5))
    a.panel('Animação')
    check('começa na direção Sul', d(S).get_attribute('aria-pressed') == 'true')
    d(L).click()
    check('direção nova começa vazia', a.count() == 0 and quadro() == '1/1', quadro())
    a.panel('Animação'); a.color('#0000FF'); page.touchscreen.tap(*a.xy(2, 10)); a.panel('Animação')
    a.btn('Duplicar quadro').click()
    d(S).click(); check('Sul mantém o próprio desenho', px(5, 5) == RED and a.count() == 1 and quadro() == '1/1')
    d(L).click(); check('Leste mantém os próprios quadros', px(2, 10) == BLUE and quadro() == '1/2', quadro())

    d(O).click()
    a.btn('Organizar animações').click()
    check('Oeste sugere copiar Leste espelhado', dialog.get_by_label('Copiar de').input_value() == 'L' and dialog.get_by_label('Espelhar na horizontal').is_checked())
    dialog.get_by_role('button', name='Copiar quadros').click()
    check('cópia espelhada', px(45, 10) == BLUE and px(2, 10) == NONE and quadro() == '1/2', quadro())
    a.btn('Desfazer').click(); check('desfazer a cópia', a.count() == 0 and quadro() == '1/1')
    a.btn('Refazer').click(); check('refazer a cópia', px(45, 10) == BLUE)

    a.btn('Organizar animações').click()
    dialog.get_by_role('button', name='Nova animação').click()
    name = dialog.get_by_label('Nome da animação 2'); name.fill('andar'); name.press('Enter')
    check('renomear animação', page.get_by_label('Nome da animação 2').input_value() == 'andar')
    dialog.get_by_role('button', name='Fechar', exact=True).click()
    select = page.get_by_label('Animação', exact=True).first
    select = page.locator('select[aria-label="Animação"]')
    check('nova animação fica selecionada e vazia', select.input_value() == '1' and a.count() == 0)
    page.get_by_label('Quadros por segundo').select_option('12')
    select.select_option('0')
    check('FPS é por animação', page.get_by_label('Quadros por segundo').input_value() == '8')
    select.select_option('1')
    check('FPS da segunda animação', page.get_by_label('Quadros por segundo').input_value() == '12')
    select.select_option('0')

    with page.expect_download() as dl:
        a.btn('Importar ou exportar').click()
        dialog.get_by_role('button', name='Imagem composta').click()
    fname = dl.value.suggested_filename
    check('nome do PNG indica animação e direção', 'Anima' in fname and '_O' in fname, fname)

    # Prévia simultânea
    d(S).click()
    a.btn('Ver 4 direções').click()
    tiles = dialog.locator('.previews button')
    check('prévia mostra as quatro direções', tiles.count() == 4)
    seen = [set() for _ in range(4)]
    for _ in range(12):
        page.wait_for_timeout(60)
        for i in range(4): seen[i].add(tiles.nth(i).get_attribute('data-frame'))
    check('direções animam ao mesmo tempo', seen == [{'0'}, {'0'}, {'0', '1'}, {'0', '1'}], seen)
    alpha = lambda i: tiles.nth(i).locator('canvas').evaluate(
        "c => c.getContext('2d').getImageData(0,0,c.width,c.height).data.filter((v,i)=>i%4==3&&v).length")
    check('prévia desenha S, L e O e deixa N vazia', [alpha(i) for i in range(4)] == [0, 1, 1, 1], [alpha(i) for i in range(4)])
    page.screenshot(path=f'{SHOTS}/previa.png')
    dialog.get_by_role('button', name='Editar Leste (direita)').click()
    check('tocar na prévia abre a direção', d(L).get_attribute('aria-pressed') == 'true' and dialog.count() == 0)

    a.saved(); page.reload(); page.locator('.canvas-wrap canvas').wait_for(); a.panel('Animação')
    check('recupera animação, direção e desenho', d(L).get_attribute('aria-pressed') == 'true' and px(2, 10) == BLUE
          and page.locator('select[aria-label="Animação"] option').count() == 2)

    a.btn('Mais opções').click()
    with page.expect_download() as dl:
        a.btn('Baixar cópia do projeto').click()
    copy = open(dl.value.path(), 'rb').read()
    a.btn('Mais opções').click()
    page.get_by_test_id('backup-file').set_input_files({'name': 'c.zip', 'mimeType': 'application/zip', 'buffer': copy})
    page.wait_for_timeout(500)
    ok = d(L).get_attribute('aria-pressed') == 'true' and px(2, 10) == BLUE
    d(O).click(); ok = ok and px(45, 10) == BLUE
    d(S).click(); ok = ok and px(5, 5) == RED
    check('cópia de segurança guarda animações e direções', ok and page.locator('select[aria-label="Animação"] option').count() == 2)

    a.btn('Organizar animações').click()
    dialog.get_by_role('button', name='Duplicar Animação 1').click()
    check('duplicar animação', page.locator('select[aria-label="Animação"] option').count() == 3)
    dialog.get_by_role('button', name='Excluir andar').click()
    page.get_by_role('button', name='Cancelar').wait_for()
    page.screenshot(path=f'{SHOTS}/excluir.png')
    page.get_by_role('alertdialog').get_by_role('button', name='Excluir').click()
    check('excluir animação', page.locator('select[aria-label="Animação"] option').count() == 2)
    dialog.get_by_role('button', name='Copiar quadros').click()
    swap = page.get_by_role('alertdialog')
    check('substituir uma direção pede confirmação com o botão certo', swap.get_by_role('button', name='Substituir').count() == 1)
    swap.get_by_role('button', name='Cancelar').click()
    dialog.get_by_role('button', name='Fechar', exact=True).click()

    for w, h in [(320, 568), (360, 640), (360, 740), (412, 915), (740, 360), (1280, 800)]:
        page.set_viewport_size({'width': w, 'height': h}); page.wait_for_timeout(250)
        a.btn('Ajustar à tela').click()
        page.locator('.panel-anim .panel-body').evaluate('e => e.scrollTop = 0'); page.wait_for_timeout(200)
        over = page.evaluate("[...document.querySelectorAll('.anim-row > *')].filter(e => e.getBoundingClientRect().right > innerWidth + .5 || e.scrollWidth > e.clientWidth + 1).map(e => e.textContent || e.ariaLabel)")
        check(f'{w}x{h}: direções e controles cabem na largura', not over, over)
        page.screenshot(path=f'{SHOTS}/dir_{w}x{h}.png')
    ctx.close()


def character(browser):
    ctx = browser.new_context(viewport={'width': 360, 'height': 740}, has_touch=True, is_mobile=True, accept_downloads=True)
    page = ctx.new_page(); watch(page)
    page.goto(URL); page.locator('.canvas-wrap canvas').wait_for(); a = App(page)
    dialog = page.get_by_role('dialog')
    a.btn('Novo projeto').click(); a.btn('Novo personagem do protagonista').click()
    a.panel('Roupas')
    look = lambda: a.image()
    group = lambda g: page.get_by_role('group', name=g, exact=True)
    chip = lambda g, n: group(g).get_by_role('button', name=re.compile('^' + re.escape(n) + r'\s*(exemplo)?$', re.I))
    worn = lambda g, n: chip(g, n).get_attribute('aria-pressed') == 'true'
    see = lambda d: a.btn(f'Ver {d}').click()
    DIRS = ['Norte (costas)', 'Sul (frente)', 'Leste (direita)', 'Oeste (esquerda)']
    def four():
        out = []
        for d in DIRS:
            see(d); out.append(look())
        see('Sul (frente)')
        return out

    base = four()
    check('personagem aparece nas quatro direções', all(i.size == (48, 64) and i.getbbox() for i in base) and len({i.tobytes() for i in base}) == 4)
    check('peças são marcadas como exemplo', group('Chapéus').locator('em').count() == 5)

    def shot(nome):
        see_dir = []
        for im in four(): see_dir.append(im)
        sheet = Image.new('RGBA', (48 * 4, 64), (120, 150, 100, 255))
        for i, im in enumerate(see_dir): sheet.alpha_composite(im, (i * 48, 0))
        sheet.resize((48 * 24, 64 * 6), Image.NEAREST).save(f'{SHOTS}/combo_{nome}.png')
        return see_dir
    shot('1_campeiro')

    chip('Chapéus', 'Boné').click()
    check('trocar chapéu tira o anterior', worn('Chapéus', 'Boné') and not worn('Chapéus', 'Chapéu gaúcho'))
    now = look()
    check('troca aparece no PNG em tempo real', now.tobytes() != base[1].tobytes())
    a.btn('Desfazer troca').click()
    check('desfazer troca de roupa', worn('Chapéus', 'Chapéu gaúcho') and look().tobytes() == base[1].tobytes())

    chip('Mochilas', 'Mochila').click()
    see('Norte (costas)'); with_pack = look().tobytes(); see('Sul (frente)')
    chip('Casacos e ponchos', 'Poncho gaúcho').click()
    see('Norte (costas)'); poncho = look().tobytes()
    page.get_by_label('Mostrar mochila mesmo com poncho').check()
    check('poncho esconde a mochila', look().tobytes() != poncho)
    page.get_by_label('Mostrar mochila mesmo com poncho').uncheck(); see('Sul (frente)')
    chip('Aventais', 'Avental de trabalho').click()
    check('poncho bloqueia o avental', not worn('Aventais', 'Avental de trabalho') and 'Poncho' in page.get_by_role('alert').inner_text())
    chip('Casacos e ponchos', 'Colete de trabalho').click()
    chip('Aventais', 'Avental de trabalho').click()
    check('avental com colete de trabalho', worn('Aventais', 'Avental de trabalho') and worn('Casacos e ponchos', 'Colete de trabalho'))
    shot('2_avental')
    chip('Casacos e ponchos', 'Casaco de lã').click()
    check('avental recusa outro casaco', not worn('Casacos e ponchos', 'Casaco de lã'))

    for season, label in [('winter', 'inverno'), ('summer', 'verao'), ('spring', 'primavera'), ('autumn', 'outono')]:
        page.get_by_label('Estação').select_option(season)
        a.btn('Vestir sugestão').click(); page.wait_for_timeout(100)
        shot(f'3_{label}')
    page.get_by_label('Estação').select_option('winter'); a.btn('Vestir sugestão').click()
    check('sugestão de inverno', worn('Casacos e ponchos', 'Poncho gaúcho') and worn('Chapéus', 'Touca de lã') and worn('Luvas', 'Luvas de inverno'))
    winter = [i.tobytes() for i in four()]
    page.get_by_label('Nome da combinação').fill('Inverno'); a.btn('Salvar').last if False else page.locator('.panel-wardrobe').get_by_role('button', name='Salvar', exact=True).click()
    a.btn('Tirar tudo').click()
    check('tirar tudo deixa vazio', a.count() == 0)
    a.btn('Inverno').click()
    check('combinação salva volta idêntica', [i.tobytes() for i in four()] == winter)
    page.get_by_label('Temperatura').fill('20')
    check('temperatura indica estações', 'Outono' in page.locator('.panel-wardrobe [role=status]').inner_text() and 'Primavera' in page.locator('.panel-wardrobe [role=status]').inner_text())

    # Duplicar e editar uma peça com o dedo, vendo o resultado na hora
    chip('Camisas', 'Camisa leve').click()
    a.btn('Tirar tudo').click(); chip('Camisas', 'Camisa leve').click()
    original = look().tobytes()
    a.btn('Duplicar peça').click()
    check('cópia da peça é vestida no lugar', worn('Camisas', 'Camisa leve (exemplo) cópia') if group('Camisas').get_by_role('button', name=re.compile('cópia')).count() == 0 else group('Camisas').get_by_role('button', name=re.compile('cópia')).get_attribute('aria-pressed') == 'true')
    a.panel('Roupas'); a.color('#00FF00'); a.btn('Ajustar à tela').click(); page.touchscreen.tap(*a.xy(2, 2)); a.panel('Roupas')
    check('editar a cópia atualiza o personagem', look().getpixel((2, 2)) == (0, 255, 0, 255))
    chip('Camisas', 'Camisa leve').click()
    check('a peça original não mudou', look().tobytes() == original)

    # Máscara de cabelo
    chip('Cabelos', 'Cabelo longo').click(); hair = look()
    chip('Chapéus', 'Chapéu de palha').click(); before = look()
    a.btn('Máscara de cabelo').click()
    a.panel('Roupas'); a.tool('Preenchido'); a.drag((0, 26), (47, 63)); a.tool('Lápis'); a.panel('Roupas')
    after = look()
    check('máscara esconde o cabelo sem entrar no desenho', after.tobytes() != before.tobytes() and after.getpixel((17, 30))[3] == 0 and before.getpixel((17, 30))[3] == 255,
          (before.getpixel((17, 30)), after.getpixel((17, 30))))

    # Nova categoria
    a.btn('Nova categoria…').click()
    dialog.get_by_label('Nome da categoria').fill('Capas'); dialog.get_by_role('button', name='Criar categoria').click()
    a.btn('Nova peça em Capas').click()
    check('nova categoria e nova peça', group('Capas').locator('.chip[aria-pressed=true]').count() == 1)

    # Exportar / importar peça
    chip('Chapéus', 'Chapéu de palha').click()
    with page.expect_download() as dl: a.btn('Exportar peça').click()
    piece = open(dl.value.path(), 'rb').read()
    n = group('Chapéus').locator('.chip').count()
    page.get_by_test_id('piece-file').set_input_files({'name': 'p.zip', 'mimeType': 'application/zip', 'buffer': piece})
    page.wait_for_timeout(400)
    check('importar peça exportada', group('Chapéus').locator('.chip').count() == n + 1)

    # Salvar, recarregar, cópia de segurança
    state = [i.tobytes() for i in four()]
    a.saved(); page.reload(); page.locator('.canvas-wrap canvas').wait_for(); a.panel('Roupas')
    check('recupera personagem, peças e combinações', [i.tobytes() for i in four()] == state and a.btn('Inverno').count() == 1 and group('Capas').count() == 1)
    a.btn('Mais opções').click()
    with page.expect_download() as dl: a.btn('Baixar cópia do projeto').click()
    copy = open(dl.value.path(), 'rb').read()
    a.btn('Mais opções').click()
    page.get_by_test_id('backup-file').set_input_files({'name': 'c.zip', 'mimeType': 'application/zip', 'buffer': copy})
    page.wait_for_timeout(800)
    check('cópia de segurança recupera o personagem', [i.tobytes() for i in four()] == state and a.btn('Inverno').count() == 1)

    stats = page.evaluate("""() => new Promise(ok => { const r = indexedDB.open('spriteforge'); r.onsuccess = () => {
        const tx = r.result.transaction('cels'); const q = tx.objectStore('cels').getAll();
        q.onsuccess = () => ok([q.result.length, q.result.reduce((n, b) => n + b.length, 0)]) } })""")
    check('armazenamento compacto (dois personagens < 200 KB)', stats[1] < 200_000, stats)
    print('      imagens gravadas, bytes:', stats)

    # Animação continua funcionando com roupas
    a.panel('Animação')
    page.locator('select[aria-label="Animação"]').select_option('1')
    check('andar tem 6 quadros', page.get_by_label('Quadro atual').inner_text() == '1/6')
    a.btn('Ver 4 direções').click(); page.wait_for_timeout(300)
    page.screenshot(path=f'{SHOTS}/previa_personagem.png'); dialog.get_by_role('button', name='Fechar', exact=True).click()

    for w, h in [(320, 568), (360, 640), (360, 740), (412, 915), (740, 360), (1280, 800)]:
        page.set_viewport_size({'width': w, 'height': h}); page.wait_for_timeout(200)
        if w < 900 and not page.locator('.panel-wardrobe.open').count(): a.panel('Roupas')
        a.btn('Ajustar à tela').click(); page.wait_for_timeout(200)
        page.screenshot(path=f'{SHOTS}/roupas_{w}x{h}.png')
        over = page.evaluate("[...document.querySelectorAll('.tabs button, .panel-wardrobe button')].filter(e => e.offsetParent && (e.getBoundingClientRect().right > innerWidth + .5 || e.scrollWidth > e.clientWidth + 1)).map(e => e.textContent || e.ariaLabel)")
        ch = page.locator('main').bounding_box()['height']
        check(f'{w}x{h}: guarda-roupa cabe e sobra desenho', not over and ch >= 110, (over, ch))
    ctx.close()


def legacy(browser):
    """Projeto da versão 1.3 (banco versão 1, inteiro num registro) abre e passa ao formato novo."""
    ctx = browser.new_context(viewport={'width': 360, 'height': 740}, accept_downloads=True)
    page = ctx.new_page(); watch(page)
    page.goto(URL + 'manifest.webmanifest')
    page.evaluate("""() => new Promise((ok, fail) => { const r = indexedDB.open('spriteforge', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('projects', {keyPath:'id'}); r.result.createObjectStore('palettes', {keyPath:'id'}); r.result.createObjectStore('settings'); };
      r.onsuccess = () => { const data = new Uint8ClampedArray(48*64*4); data.set([255,0,0,255], 0);
        const tx = r.result.transaction(['projects','settings'], 'readwrite');
        const e = {N:[],S:[],L:[],O:[]};
        tx.objectStore('projects').put({version:3, id:'v13', name:'Projeto 1.3', width:48, height:64, activeLayerId:'c', anim:0, dir:'S',
          anims:[{id:'a', name:'Animação 1', fps:8, loop:true, clips:e}], frames:[{id:'f', cels:{}}], frame:0, fps:8, loop:true,
          layers:[{id:'c', name:'Camada 1', visible:true, locked:false, opacity:1, data}], palette:['#000000'],
          grid:{visible:true,w:1,h:1,color:'#808080'}, createdAt:1, updatedAt:2});
        tx.objectStore('settings').put('v13', 'lastProject'); tx.oncomplete = () => { r.result.close(); ok() }; tx.onerror = fail } })""")
    page.goto(URL); page.locator('.canvas-wrap canvas').wait_for(); a = App(page)
    red = (255, 0, 0, 255)
    check('projeto da 1.3 abre após a atualização do banco', page.get_by_label('Nome do projeto').input_value() == 'Projeto 1.3' and a.image().getpixel((0, 0)) == red)
    a.btn('Salvar').click(); page.wait_for_timeout(600); page.reload(); page.locator('.canvas-wrap canvas').wait_for()
    check('e reabre depois de gravado no formato novo', a.image().getpixel((0, 0)) == red)
    ctx.close()


with sync_playwright() as p:
    browser = p.chromium.launch()
    for suite in (desktop, mobile, phones, android, animation, directions, migration, character, legacy):
        try:
            suite(browser)
        except Exception as e:
            check(f'execução da suíte {suite.__name__}', False, str(e)[:600])
    browser.close()

check('sem erros no console', not errors, errors[:5])
failed = [n for n, ok in results if not ok]
print(f'\n{len(results) - len(failed)}/{len(results)} passaram. Capturas em {SHOTS}')
sys.exit(1 if failed else 0)
