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
     */
    function StatusCapsule(props) {
      const remote = props.remote
      const [busy, setBusy] = React.useState(false)
      const [hover, setHover] = React.useState(false)
      const [failed, setFailed] = React.useState(false)
      const value = props.useProjection('userAgentsStatus')
      const enabled = value?.enabled !== false
      const label = enabled ? props.t('capsule.on') : props.t('capsule.off')
      const color = enabled ? 'var(--dsw-alias-success-fg, #2e7d32)' : 'var(--dsw-alias-warning-fg, #b26a00)'
      const title = props.t('capsule.title')
      const hint = failed ? ` ${props.t('capsule.failed')}` : ''
      const canToggle = typeof remote?.commands?.execute === 'function' && Boolean(props.sessionId)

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

      // Resting state has no border or background; on hover the whole button
      // lights up as one rounded block, matching the composer statistics pills.
      return h('span', {
        style: {
          display: 'inline-flex',
          minWidth: 0,
          fontSize: 'calc(var(--dsh-content-font-size-secondary, 13px) - 1px)',
          lineHeight: 'calc(20px + var(--dsh-content-font-delta-secondary, 0px))',
        },
      }, h('button', {
        type: 'button',
        title: title + hint,
        'aria-label': `${title}: ${label}`,
        'data-user-agents': enabled ? 'on' : 'off',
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
        h('svg', {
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
        ),
        h('span', null, label),
      ))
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
