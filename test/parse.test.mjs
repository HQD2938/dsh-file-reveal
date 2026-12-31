// Path rules and delegated file actions in lib/client.js.
//
// The browser half is a hand-written DSH client module: it is not an ES module
// (the loader executes `window.__ModuleLoader__.load`), so the test reads the
// file as text, runs it in a VM with a stub loader, and reaches the exported
// `__test` seam. The event tests below supply a small DOM and Host stub.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const source = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')

let captured = null
const noop = () => {}
const sandbox = {
  console,
  URL,
  decodeURIComponent,
  Promise,
  Set,
  window: {
    navigator: { language: 'zh-CN' },
    localStorage: { getItem: () => null, setItem: noop },
    setTimeout: () => 0,
    clearTimeout: noop,
    getSelection: () => null,
    requestAnimationFrame: (callback) => callback(),
    __ModuleLoader__: {
      load(definition) {
        captured = definition
      },
    },
  },
}
vm.createContext(sandbox)
vm.runInContext(source, sandbox, { filename: 'lib/client.js' })

test('the client bundle registers one DSH client module', () => {
  assert.ok(captured, '__ModuleLoader__.load was called')
  assert.equal(captured.id, 'dsh-file-reveal')
  assert.equal(typeof captured.factory, 'function')
})

const reactStub = {
  createElement() {
    return null
  },
  useEffect: noop,
  useSyncExternalStore: noop,
}
const client = captured.factory((specifier) => {
  if (specifier === 'react') return reactStub
  throw new Error('unexpected require(): ' + specifier)
})

test('the plugin exports apply/inject and a JSON-safe test seam', () => {
  assert.equal(typeof client.apply, 'function')
  // The array was created in the VM realm, so copy it before deep comparison.
  assert.deepEqual(Array.from(client.inject), ['sessions', 'remote', 'slots'])
  assert.equal(typeof client.__test.parsePathToken, 'function')
})

const { parsePathToken, resolveToAbsolute, baseName, stripWrapping } = client.__test

test('absolute Windows paths are recognized and kept', () => {
  assert.equal(parsePathToken('D:\\workspace\\reports\\out.xlsx'), 'D:\\workspace\\reports\\out.xlsx')
  assert.equal(parsePathToken('D:/workspace/reports/out.xlsx'), 'D:/workspace/reports/out.xlsx')
  assert.equal(parsePathToken('C:\\Users\\me\\Desktop'), 'C:\\Users\\me\\Desktop')
  assert.equal(parsePathToken('\\\\server\\share\\folder\\file.txt'), '\\\\server\\share\\folder\\file.txt')
})

test('wrapping quotes, brackets and punctuation are stripped', () => {
  assert.equal(parsePathToken('<D:\\a b\\file.txt>'), 'D:\\a b\\file.txt')
  assert.equal(parsePathToken('`D:\\a\\file.txt`'), 'D:\\a\\file.txt')
  assert.equal(parsePathToken('“D:\\a\\file.txt”，'), 'D:\\a\\file.txt')
  assert.equal(parsePathToken('（D:\\a\\file.txt）'), 'D:\\a\\file.txt')
  assert.equal(stripWrapping('  D:\\a\\file.txt  '), 'D:\\a\\file.txt')
})

test('line anchors are dropped', () => {
  assert.equal(parsePathToken('lib/index.js:42'), 'lib/index.js')
  assert.equal(parsePathToken('lib/index.js:42-58'), 'lib/index.js')
  assert.equal(parsePathToken('D:\\a\\file.md#L24'), 'D:\\a\\file.md')
  assert.equal(parsePathToken('D:\\a\\file.md#L24-L30'), 'D:\\a\\file.md')
  assert.equal(parsePathToken('D:\\a\\file.md#L24–30'), 'D:\\a\\file.md')
})

test('file:// URLs become native paths', () => {
  assert.equal(parsePathToken('file:///D:/a/b.txt'), 'D:\\a\\b.txt')
  assert.equal(parsePathToken('file:///D:/a/%E6%96%87%E4%BB%B6.txt'), 'D:\\a\\文件.txt')
})

test('relative paths with a file extension or explicit prefix are accepted', () => {
  assert.equal(parsePathToken('docs/assets/diagram.png'), 'docs/assets/diagram.png')
  assert.equal(parsePathToken('packages\\demo\\src\\client.js'), 'packages\\demo\\src\\client.js')
  assert.equal(parsePathToken('./out.csv'), './out.csv')
  assert.equal(parsePathToken('../out.csv'), '../out.csv')
  assert.equal(parsePathToken('docs/assets/'), 'docs/assets/')
  // A one-separator relative token with no extension is ambiguous with prose,
  // so it stays inert; two separators are accepted as a directory mention.
  assert.equal(parsePathToken('docs/assets'), null)
  assert.equal(parsePathToken('workspace/docs/assets'), 'workspace/docs/assets')
})

test('non-path inline tokens are rejected', () => {
  assert.equal(parsePathToken('node --check'), null)
  assert.equal(parsePathToken('https://example.com/a/b.txt'), null)
  assert.equal(parsePathToken('mailto:someone@example.com'), null)
  assert.equal(parsePathToken('@deepseek-ai/dsh-client-store'), null)
  assert.equal(parsePathToken('ctx.remote.session'), null)
  assert.equal(parsePathToken('app.asar'), null)
  assert.equal(parsePathToken('README.md'), null)
  assert.equal(parsePathToken('a/b'), null)
  assert.equal(parsePathToken('src/*.js'), null)
  assert.equal(parsePathToken('~/notes.txt'), null)
  assert.equal(parsePathToken('--out/file.txt'), null)
  assert.equal(parsePathToken('dsh-resource://changes-review/1'), null)
  assert.equal(parsePathToken(''), null)
  assert.equal(parsePathToken('x'.repeat(400)), null)
})

test('relative tokens resolve against a Windows session cwd', () => {
  assert.equal(
    resolveToAbsolute('docs/assets/diagram.png', 'D:\\workspace'),
    'D:\\workspace\\docs\\assets\\diagram.png',
  )
  assert.equal(
    resolveToAbsolute('./packages/demo/out.xlsx', 'D:\\workspace\\'),
    'D:\\workspace\\packages\\demo\\out.xlsx',
  )
  assert.equal(
    resolveToAbsolute('../other/f.txt', 'D:\\workspace\\plugins\\demo'),
    'D:\\workspace\\plugins\\other\\f.txt',
  )
  assert.equal(resolveToAbsolute('docs/assets/x.png', 'D:/workspace'), 'D:\\workspace\\docs\\assets\\x.png')
})

test('relative tokens resolve against a POSIX session cwd', () => {
  assert.equal(resolveToAbsolute('./out.txt', '/home/user/project'), '/home/user/project/out.txt')
  assert.equal(resolveToAbsolute('../out.txt', '/home/user/project/sub'), '/home/user/project/out.txt')
})

test('absolute tokens resolve to themselves and unresolvable relatives return null', () => {
  assert.equal(resolveToAbsolute('D:\\a\\b.txt', 'D:\\cwd'), 'D:\\a\\b.txt')
  assert.equal(resolveToAbsolute('docs/assets/x.png', undefined), null)
  assert.equal(resolveToAbsolute('docs/assets/x.png', ''), null)
  assert.equal(resolveToAbsolute('', 'D:\\cwd'), null)
})

test('baseName reads the last segment', () => {
  assert.equal(baseName('D:\\a\\b\\账单匹配结果.xlsx'), '账单匹配结果.xlsx')
  assert.equal(baseName('/home/u/file.txt'), 'file.txt')
})

const { tokenFromHref, clickAction } = client.__test

test('POSIX file URLs retain the root, spaces, Unicode and escaped punctuation', () => {
  const url = 'file:///Users/example/%E6%B5%8B%E8%AF%95%20%231%3F%2520.jpg#L42'
  assert.equal(tokenFromHref(url), '/Users/example/测试 #1?%20.jpg')
  assert.equal(parsePathToken(url), '/Users/example/测试 #1?%20.jpg')
  assert.equal(tokenFromHref('file://localhost/tmp/test(2).pdf'), '/tmp/test(2).pdf')
  assert.equal(tokenFromHref('file:///tmp/%23L10'), '/tmp/#L10')
  assert.equal(tokenFromHref('file:///C:/a%20b/photo.jpg'), 'C:\\a b\\photo.jpg')
  assert.equal(tokenFromHref('notes/report%20final.md#L20'), 'notes/report final.md')
  assert.equal(tokenFromHref('README.md'), 'README.md')
  assert.equal(resolveToAbsolute('./notes.txt', '/'), '/notes.txt')
  assert.equal(resolveToAbsolute('notes.txt', 'C:/'), 'C:\\notes.txt')
})

test('malformed URLs, web links and file URLs to remote hosts stay native', () => {
  for (const url of [
    'https://example.org/image.jpg', 'mailto:help@example.org', 'data:,test', '//example.org/r.md',
    'file://server/share/picture.jpg', 'file:////server/share', 'file:///tmp/%00',
    'file:///tmp/%5chost', 'file:///tmp/%2Fname', 'file:///tmp/%xx', '/tmp/%ZZ', '#L10',
  ]) assert.equal(tokenFromHref(url), null, url)
})

test('Mac click opens documents only, Option reveals, and other platforms retain their gestures', () => {
  for (const name of ['plot.JPG', 'doc.md', 'demo.blend', 'scene.glb', 'index.html', 'x.json']) {
    assert.equal(clickAction(name, false, true), 'open')
    assert.equal(clickAction(name, true, true), 'reveal')
    assert.equal(clickAction(name, false, false), 'reveal')
    assert.equal(clickAction(name, true, false), 'open')
  }
  for (const name of ['thing.app', 'run.command', 'folder', 'a.pkg', 'file.jpg.sh']) {
    assert.equal(clickAction(name, false, true), 'reveal')
  }
})

// Mount the real delegated handlers with only the Host and DOM boundaries stubbed.
async function mount({ legacy = false, available = true } = {}) {
  const calls = []
  const listeners = new Map()
  const cleanups = []
  const element = () => ({
    setAttribute: noop, appendChild: noop, classList: { add: noop, remove: noop },
  })
  sandbox.document = sandbox.window.document = {
    head: element(), body: element(), createElement: element, querySelector: () => null,
    addEventListener: (key, fn) => listeners.set(key, fn),
    removeEventListener: (key, fn) => { if (listeners.get(key) === fn) listeners.delete(key) },
  }
  sandbox.window.navigator.platform = 'MacIntel'
  const open = (request) => {
    calls.push({ ...request })
    return { ok: true, value: { opened: true } }
  }
  const canOpen = () => ({ ok: true, value: available })
  const remote = legacy
    ? { session: { openWorkspacePath: open, canOpenWorkspacePath: canOpen } }
    : { desktopFiles: { open, canOpen } }
  const session = {
    workingDirectory: () => '/work/current',
    projections: { faceOf: () => ({ getSnapshot: () => session.host }) },
  }
  const ctx = {
    remote,
    sessions: { binding: () => ({ session }) },
    slots: { inject: noop },
    contextMenus: { open: (target) => calls.push({ menu: target.kind, ...target.value }) },
    inject([key], fn) {
      if (key === (legacy ? 'remote.session' : 'remote:desktopFiles') || key === 'contextMenus') fn(ctx)
    },
    effect(fn) { cleanups.push(fn()) },
  }
  const plugin = captured.factory(() => reactStub)
  plugin.apply(ctx)
  await Promise.resolve()
  function gesture(href, { fileButton = false, inComposer = false, ...options } = {}) {
    const selectors = [fileButton ? 'button' : 'a', 'code', '[data-conversation-region="chat"]', '[data-conversation-session]']
    const target = {
      textContent: '/unrelated/label.jpg',
      getAttribute: key => key === 'href' ? href : key === 'data-conversation-session' ? 'current-session' : null,
      closest: selector => selectors.includes(selector) || (inComposer && selector.includes('composer')) ? target : null,
    }
    if (fileButton) target[Symbol('dsh.markdownNodeMeta')] = { kind: 'link', url: href }
    let handled = false
    listeners.get(options.kind || 'click')({
      target, button: 0, clientX: 40, clientY: 50, isTrusted: true,
      preventDefault: () => { handled = true }, stopPropagation: noop, ...options,
    })
    return handled
  }
  return { calls, gesture, session, dispose() {
    cleanups.reverse().forEach(fn => fn())
    assert.equal(listeners.size, 0)
  } }
}

test('DSH 0.4 opens the original file URL, reveals it and passes its path to the native menu', async () => {
  const { calls, gesture, dispose } = await mount()
  const url = 'file:///Users/example/old%20photo.jpg'
  assert.ok(gesture(url))
  assert.ok(gesture(url, { altKey: true }))
  assert.ok(gesture(url, { kind: 'contextmenu' }))
  assert.ok(gesture('docs/README.md'))
  assert.deepEqual(calls, [
    { path: '/Users/example/old photo.jpg' },
    { path: '/Users/example/old photo.jpg', action: 'reveal' },
    { menu: 'file', path: '/Users/example/old photo.jpg', sessionId: 'current-session' },
    { path: '/work/current/docs/README.md' },
  ])
  dispose()
})

test('title-less DSH image buttons use the destination and retain their own context menu', async () => {
  const { calls, gesture, dispose } = await mount()
  const href = 'assets/photo%20one.jpg'
  assert.ok(gesture(href, { fileButton: true }))
  assert.equal(gesture(href, { fileButton: true, kind: 'contextmenu' }), false)
  assert.equal(gesture('https://example.org/photo.jpg', { fileButton: true }), false)
  assert.deepEqual(calls, [{ path: '/work/current/assets/photo one.jpg' }])
  dispose()
})

test('leave web links, the composer, modified clicks, remote sessions and unavailable Hosts alone', async () => {
  const { calls, gesture, session, dispose } = await mount()
  assert.equal(gesture('https://example.org/'), false)
  for (const options of [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { isTrusted: false }, { inComposer: true }]) {
    assert.equal(gesture('file:///tmp/a.png', options), false)
  }
  session.host = { id: 'other-machine' }
  assert.equal(gesture('file:///tmp/a.png'), false)
  assert.deepEqual(calls, [])
  dispose()
  const off = await mount({ available: false })
  assert.equal(off.gesture('file:///tmp/a.png'), false)
  off.dispose()
})

test('older DSH installations can still use the original Session Remote', async () => {
  const { calls, gesture, dispose } = await mount({ legacy: true })
  assert.ok(gesture('file:///tmp/report.pdf'))
  assert.deepEqual(calls, [{ path: '/tmp/report.pdf' }])
  dispose()
})
