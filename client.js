window.__ModuleLoader__.load({
  id: '@local/dsh-user-agents',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'user-agents-status'

    /** Small ambient reading below the composer, fed by the Host projection. */
    function StatusCapsule(props) {
      const value = props.useProjection('userAgentsStatus')
      const enabled = value?.enabled !== false
      const label = enabled ? props.t('capsule.on') : props.t('capsule.off')
      const title = props.t('capsule.title')
      const color = enabled ? 'var(--dsw-alias-success-fg, #2e7d32)' : 'var(--dsw-alias-warning-fg, #b26a00)'
      return h('span', {
        title,
        'aria-label': `${title}: ${label}`,
        'data-user-agents': enabled ? 'on' : 'off',
        style: {
          display: 'inline-flex',
          alignItems: 'center',
          gap: '5px',
          padding: '2px 8px',
          borderRadius: 'var(--dsw-radius-sm, 8px)',
          border: '1px solid var(--dsw-alias-border-l2)',
          background: 'var(--dsw-alias-interactive-bg-hover)',
          color: 'var(--dsw-alias-label-secondary)',
          fontSize: '11px',
          lineHeight: '16px',
          whiteSpace: 'nowrap',
          pointerEvents: 'auto',
        },
      },
        h('svg', {
          viewBox: '0 0 16 16',
          width: 12,
          height: 12,
          'aria-hidden': true,
          style: { color },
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
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, {
          en: {
            'capsule.on': 'User AGENTS: on',
            'capsule.off': 'User AGENTS: off',
            'capsule.title': 'User-level AGENTS.md injection for this workspace. Change it with /user-agents on, off, or status.',
          },
          zh: {
            'capsule.on': '用户 AGENTS：开',
            'capsule.off': '用户 AGENTS：关',
            'capsule.title': '当前工作区是否注入用户级 AGENTS.md。使用 /user-agents on、off 或 status 切换与查看。',
          },
        }))
        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'user-agents-status',
          order: 2,
          locale: NS,
        }, StatusCapsule))
      },
    }
  },
})
