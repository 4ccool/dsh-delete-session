/**
 * @4ccool/dsh-delete-session — Client half.
 *
 * Adds a red "删除会话 / Delete session" action to the session context menu,
 * directly below the built-in "归档会话 / Archive session" action (both render
 * in the menu's footer; this contribution orders after it). The glyph reuses
 * the host's "删除工作区 / Delete workspace" icon key `workspace.delete` and
 * the `danger` presentation of the same action. Clicking it opens a small
 * confirmation dialog; confirming calls the Host half over the /api channel
 * and reports the outcome as a toast.
 */

window.__ModuleLoader__.load({
  id: '@4ccool/dsh-delete-session',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    // --- minimal external store for the pending confirmation -----------------

    function createStore(initial) {
      let value = initial
      const listeners = new Set()
      return {
        get: () => value,
        set: (next) => {
          value = next
          for (const listener of [...listeners]) listener()
        },
        subscribe: (listener) => {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
      }
    }

    const confirmStore = createStore(null)

    function useConfirmState() {
      const [state, setState] = React.useState(confirmStore.get())
      React.useEffect(() => confirmStore.subscribe(() => { setState(confirmStore.get()) }), [])
      return state
    }

    // --- Host call -----------------------------------------------------------

    async function requestDelete(sessionId) {
      const response = await fetch('/api/dsh-delete-session', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId }),
      })
      let body = null
      try {
        body = await response.json()
      } catch {
        // non-JSON answer below
      }
      if (!response.ok || body === null || body.ok !== true) {
        const code = body !== null && typeof body.code === 'string' ? body.code : 'unknown'
        throw new Error(code)
      }
      return body
    }

    // --- confirmation dialog -------------------------------------------------

    const overlay = {
      position: 'fixed', inset: 0, zIndex: 1200,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'rgba(0, 0, 0, 0.4)', padding: 24,
    }
    const dialog = {
      width: 360, maxWidth: '100%',
      background: 'var(--dsw-alias-bg-overlay, #fff)',
      color: 'var(--dsw-alias-label-primary, #1a1a1a)',
      border: '1px solid var(--dsw-alias-border-l1, #e4e4e4)',
      borderRadius: 12, boxShadow: '0 12px 40px rgba(0, 0, 0, 0.24)',
      padding: 20, boxSizing: 'border-box',
    }
    const titleStyle = { margin: 0, fontSize: 16, fontWeight: 600 }
    const bodyStyle = {
      margin: '10px 0 20px', fontSize: 13.5, lineHeight: 1.55,
      color: 'var(--dsw-alias-label-secondary, #555)',
    }
    const rowStyle = { display: 'flex', justifyContent: 'flex-end', gap: 8 }
    const buttonBase = {
      appearance: 'none', border: 0, borderRadius: 8, cursor: 'pointer',
      fontSize: 13.5, padding: '7px 14px', fontWeight: 500, fontFamily: 'inherit',
    }
    const cancelStyle = {
      ...buttonBase,
      background: 'transparent',
      color: 'var(--dsw-alias-label-primary, #1a1a1a)',
      border: '1px solid var(--dsw-alias-border-l2, #ccc)',
    }
    const dangerStyle = {
      ...buttonBase,
      background: 'var(--dsw-alias-state-error-primary, #e5484d)', color: '#fff',
    }
    const disabledStyle = { opacity: 0.55, cursor: 'default' }

    function ConfirmDialog({ t, notify }) {
      const confirm = useConfirmState()
      const cancelRef = React.useRef(null)

      React.useEffect(() => {
        if (confirm === null) return undefined
        const onKey = (event) => {
          if (event.key === 'Escape' && confirmStore.get()?.busy !== true) confirmStore.set(null)
        }
        window.addEventListener('keydown', onKey)
        cancelRef.current?.focus()
        return () => { window.removeEventListener('keydown', onKey) }
      }, [confirm])

      if (confirm === null) return null
      const busy = confirm.busy === true

      const close = () => { if (!busy) confirmStore.set(null) }

      const doDelete = async () => {
        if (busy) return
        confirmStore.set({ ...confirm, busy: true })
        try {
          await requestDelete(confirm.sessionId)
          confirmStore.set(null)
          notify(t('notice.deleted'), true)
        } catch (error) {
          confirmStore.set(null)
          const code = error instanceof Error ? error.message : 'unknown'
          notify(t(code === 'active' ? 'error.active' : 'error.unknown'), false)
        }
      }

      return h('div', { style: overlay, role: 'presentation', onMouseDown: close },
        h('div', {
          style: dialog, role: 'dialog', 'aria-modal': true, 'aria-label': t('dialog.title'),
          onMouseDown: (event) => { event.stopPropagation() },
        },
          h('h2', { style: titleStyle }, t('dialog.title')),
          h('p', { style: bodyStyle }, t('dialog.body')),
          h('div', { style: rowStyle },
            h('button', {
              type: 'button', ref: cancelRef, style: busy ? { ...cancelStyle, ...disabledStyle } : cancelStyle,
              onClick: close, disabled: busy,
            }, t('dialog.cancel')),
            h('button', {
              type: 'button', style: busy ? { ...dangerStyle, ...disabledStyle } : dangerStyle,
              onClick: doDelete, disabled: busy,
            }, t('dialog.confirm')),
          ),
        ))
    }

    // --- plugin body ---------------------------------------------------------

    return {
      inject: ['contextMenus', 'locale', 'slots'],
      apply(ctx) {
        ctx.locale.register('dsh-delete-session', {
          en: {
            'menu.deleteSession': 'Delete session',
            'dialog.title': 'Delete session',
            'dialog.body': 'This session and all of its records will be permanently deleted. This cannot be undone.',
            'dialog.cancel': 'Cancel',
            'dialog.confirm': 'Delete',
            'notice.deleted': 'Session deleted permanently',
            'error.active': 'This session is still running. Stop its work before deleting it.',
            'error.unknown': 'Failed to delete the session. Please try again.',
          },
          zh: {
            'menu.deleteSession': '删除会话',
            'dialog.title': '删除会话',
            'dialog.body': '该会话及其全部记录将被永久删除，此操作无法撤销。',
            'dialog.cancel': '取消',
            'dialog.confirm': '删除',
            'notice.deleted': '会话已永久删除',
            'error.active': '该会话正在运行任务，请先停止后再删除。',
            'error.unknown': '删除失败，请稍后重试。',
          },
        })
        const t = ctx.locale.bind('dsh-delete-session')
        const notify = (text, success) => { ctx.contextMenus.notify(text, success) }

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay', id: 'dsh-delete-session-confirm', order: 900,
        }, () => h(ConfirmDialog, { t, notify })))

        ctx.effect(() => ctx.contextMenus.register({
          id: 'session.delete',
          target: 'session',
          order: 700,
          observe: () => [ctx.locale],
          resolve: ({ sessionId }) => [{
            id: 'delete',
            label: t('menu.deleteSession'),
            icon: { key: 'workspace.delete' },
            danger: true,
            separatorBefore: true,
            afterContent: true,
            run: () => { confirmStore.set({ sessionId, busy: false }) },
          }],
        }), 'dsh-delete-session: session menu action')
      },
    }
  },
})
