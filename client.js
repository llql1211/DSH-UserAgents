window.__ModuleLoader__.load({
  id: '@local/dsh-user-agents',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'user-agents-status'

    /**
     * Ambient reading below the composer: no border or background at rest, but
     * with a status-colored icon and the same secondary type scale and rounded
     * hover block as the composer statistics pills. Clicking runs the same
     * `/user-agents` command, so the Host stays the single source of truth for
     * the durable flag and the projection that feeds this reading.
     *
     * The dock is a flex row shared with the composer statistics, so when the
     * window narrows we collapse to the status icon alone. The decision always
     * uses the full "icon + text" width as the required width, even while
     * collapsed: measuring the shrunken width instead would make the capsule
     * grow and shrink forever at the boundary. In compact mode only the icon
     * remains in the layout, so the row actually reclaims the text's space.
     */
    function StatusCapsule(props) {
      const remote = props.remote
      const [busy, setBusy] = React.useState(false)
      const [hover, setHover] = React.useState(false)
      const [failed, setFailed] = React.useState(false)
      const [compact, setCompact] = React.useState(false)
      const rootRef = React.useRef(null)
      const labelRef = React.useRef(null)
      const value = props.useProjection('userAgentsStatus')
      const enabled = value?.enabled !== false
      const label = enabled ? props.t('capsule.on') : props.t('capsule.off')
      const color = enabled ? 'var(--dsw-alias-success-fg, #2e7d32)' : 'var(--dsw-alias-warning-fg, #b26a00)'
      const hint = failed ? ` ${props.t('capsule.failed')}` : ''
      const baseTitle = props.t('capsule.title')
      // The native tooltip keeps the full label when the text is hidden.
      const title = baseTitle + (compact ? ` (${label})` : '') + hint
      const canToggle = typeof remote?.commands?.execute === 'function' && Boolean(props.sessionId)

      // Decide compact mode from the room to the right of this capsule. The
      // measurement temporarily restores the full label, so the required width
      // is always "icon + text" regardless of the current compact state.
      React.useLayoutEffect(() => {
        const root = rootRef.current
        const labelSpan = labelRef.current
        const button = root?.firstElementChild
        if (root === null || labelSpan === null || button === undefined) return
        if (typeof ResizeObserver === 'undefined') return

        // The dock is the host-owned flex row holding this slot and the
        // statistics pill. Locate it generically so the measurement keeps
        // working if the slot renderer inserts wrapper elements.
        const dock = root.closest('[data-composer-dock]')
        if (dock === null) {
          setCompact(false)
          return
        }
        let seat = root
        while (seat.parentElement !== null && seat.parentElement !== dock) seat = seat.parentElement
        if (seat.parentElement !== dock) {
          setCompact(false)
          return
        }

        const remeasure = () => {
          const previous = labelSpan.style.display
          let fullWidth = 0
          let left = 0
          let roomRight = 0
          try {
            // Force the full content for the measurement only; the browser
            // reflows synchronously on the first getBoundingClientRect call.
            labelSpan.style.display = ''
            const buttonRect = button.getBoundingClientRect()
            // `max-width: 100%` can clamp the button to the shrunken flex
            // track; scrollWidth still reports the full text width.
            fullWidth = Math.max(buttonRect.width, button.scrollWidth)
            left = buttonRect.left
            roomRight = dock.getBoundingClientRect().right
            for (const child of dock.children) {
              if (child === seat) continue
              const rect = child.getBoundingClientRect()
              if (rect.left >= left) roomRight = Math.min(roomRight, rect.left)
            }
          } finally {
            labelSpan.style.display = previous
          }
          if (fullWidth === 0) return
          // A few pixels of slack avoid flipping at the exact boundary.
          setCompact(fullWidth > roomRight - left - 8)
        }

        // Watch the row, our own seat and every sibling. Flex siblings can
        // change width without the dock itself changing width; new siblings
        // (for example the context meter arriving with its projection) are
        // picked up by the mutation observer.
        const observer = new ResizeObserver(remeasure)
        const watched = new WeakSet()
        const watch = element => {
          if (watched.has(element)) return
          watched.add(element)
          observer.observe(element)
        }
        watch(dock)
        watch(seat)
        for (const child of dock.children) watch(child)
        const mutations = new MutationObserver(() => {
          for (const child of dock.children) watch(child)
          remeasure()
        })
        mutations.observe(dock, { childList: true })

        remeasure()
        return () => {
          observer.disconnect()
          mutations.disconnect()
        }
      }, [label])

      async function toggle() {
        if (busy || !canToggle) return
        setBusy(true)
        setFailed(false)
        try {
          const line = `/user-agents ${enabled ? 'off' : 'on'}`
          const result = await remote.commands.execute(props.sessionId, line, [])
          if (!result?.ok || result.value?.result?.kind !== 'success') setFailed(true)
        } catch (error) {
          setFailed(true)
        } finally {
          setBusy(false)
        }
      }

      function icon() {
        return h('svg', {
          viewBox: '0 0 16 16',
          width: 14,
          height: 14,
          'aria-hidden': true,
          style: { color, flex: 'none' },
        },
          h('path', {
            d: 'M3.5 2.5h6l3 3v8h-9z',
            fill: 'none',
            stroke: 'currentColor',
            strokeWidth: 1.2,
            strokeLinejoin: 'round',
          }),
          enabled
            ? h('path', { d: 'M5.5 9.3l2 2 3.4-4', fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round' })
            : h('path', { d: 'M6 8.5h4', fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' }),
        )
      }

      // Resting state has no border or background; on hover the whole button
      // lights up as one rounded block, matching the composer statistics pills.
      return h('span', {
        ref: rootRef,
        style: {
          position: 'relative',
          display: 'inline-flex',
          minWidth: 0,
          maxWidth: '100%',
          fontSize: 'calc(var(--dsh-content-font-size-secondary, 13px) - 1px)',
          lineHeight: 'calc(20px + var(--dsh-content-font-delta-secondary, 0px))',
        },
      },
        h('button', {
          type: 'button',
          title,
          'aria-label': `${baseTitle}: ${label}`,
          'data-user-agents': enabled ? 'on' : 'off',
          'data-compact': compact ? 'true' : 'false',
          disabled: !canToggle || busy,
          onClick: toggle,
          onMouseEnter: () => setHover(true),
          onMouseLeave: () => setHover(false),
          style: {
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            boxSizing: 'border-box',
            maxWidth: '100%',
            margin: 0,
            padding: '1px 8px',
            border: 'none',
            borderRadius: 'var(--dsw-radius-sm)',
            background: hover && canToggle ? 'var(--dsw-alias-interactive-bg-hover)' : 'transparent',
            color: hover && canToggle ? 'var(--dsw-alias-label-secondary)' : 'var(--dsw-alias-label-tertiary)',
            font: 'inherit',
            fontVariantNumeric: 'tabular-nums',
            lineHeight: 'inherit',
            whiteSpace: 'nowrap',
            cursor: canToggle ? 'pointer' : 'default',
            pointerEvents: 'auto',
            opacity: busy ? 0.6 : 1,
          },
        },
          icon(),
          h('span', { ref: labelRef, style: { display: compact ? 'none' : undefined } }, label),
        ),
      )
    }

    return {
      inject: ['slots', 'locale', 'remote', 'remote.commands'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, {
          en: {
            'capsule.on': 'User AGENTS: on',
            'capsule.off': 'User AGENTS: off',
            'capsule.title': 'Click to toggle user-level AGENTS.md injection for this workspace.',
            'capsule.failed': 'Toggle failed; use /user-agents on or off to retry.',
          },
          zh: {
            'capsule.on': '用户 AGENTS：开',
            'capsule.off': '用户 AGENTS：关',
            'capsule.title': '点击切换当前工作区的用户级 AGENTS.md 注入。',
            'capsule.failed': '切换失败，请使用 /user-agents on 或 off 重试。',
          },
        }))
        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'user-agents-status',
          order: 2,
          locale: NS,
        }, props => h(StatusCapsule, { ...props, remote: ctx.remote })))
      },
    }
  },
})
