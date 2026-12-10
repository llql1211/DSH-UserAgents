/**
 * Workspace-level switch for user-level AGENTS.md injection.
 *
 * The shipped agent-instructions loader composes one durable baseline message
 * containing the user-global chain (~/.dsh/AGENTS.md and ~/.agents/AGENTS.md)
 * followed by the project chain. This plugin never touches DSH core: it uses
 * the public `agent/pre-step` waterfall to strip the user-global sections from
 * newly admitted instruction messages, and a slash command to flip a durable
 * per-workspace flag and rewrite already committed instruction messages.
 *
 * Persistence uses the Host storage domain (dsh-storage-domain) keyed by the
 * session's original project directory. A session projection publishes the
 * current workspace state to the Web client, which renders a capsule below the
 * composer.
 */

import { createHash, randomUUID } from 'node:crypto'

// Cordis activates a plugin only after these services are present. Without the
// declaration the services can still be initializing when apply() runs, so the
// projection was silently skipped and the Web capsule fell back to "on".
export const inject = ['sessionProjections', 'storageDomain']

const INSTRUCTIONS_SOURCE = 'agent-instructions'
const SWITCH_SOURCE = 'user-agents-switch'
const CLOSE_TAG = '</system-reminder>'

// Storage unit names must match /^[a-z][a-z0-9_]*$/; a hyphen makes the JSON
// backend reject the descriptor as `malformed-medium`, which used to be
// swallowed by openStore()'s catch and silently disable persistence.
const DOMAIN_NAME = 'user_agents_status'
const TABLE_NAME = 'workspaces'
const PROJECTION_KEY = 'userAgentsStatus'
const PROJECTION_VERSION = 1

const SECTION_HEADINGS = [
  /^Instructions from: (.+)$/,
  /^Additional instructions from: (.+)$/,
  /^Updated instructions from: (.+)$/,
  /^Instructions removed: (.+)$/,
]

const USER_GLOBAL_PATH = /^(?:~\/\.dsh|\$DSH_HOME|~\/\.agents|\$DSH_AGENTS_HOME)\/AGENTS\.md$/
const USER_GLOBAL_SCOPE = /^(?:user-global|agents-global)\u0000/

/** Minimal zod-compatible schema: the domain layer only calls `parse`. */
const recordSchema = {
  parse(value) {
    if (value === null || typeof value !== 'object' || typeof value.disabled !== 'boolean'
      || (value.path !== undefined && typeof value.path !== 'string')) {
      throw new TypeError('user-agents-status: workspace record must be { disabled: boolean, path?: string }')
    }
    return value
  },
}

/** Minimal schema for the session projection's state and wire view. */
const statusSchema = {
  parse(value) {
    if (value === null || typeof value !== 'object' || typeof value.enabled !== 'boolean') {
      throw new TypeError('user-agents-status: projection value must be { enabled: boolean }')
    }
    return value
  },
}

const domainSpec = {
  name: DOMAIN_NAME,
  version: 1,
  tables: { [TABLE_NAME]: { valueSchema: recordSchema } },
}

function isUserGlobalPath(value) {
  return USER_GLOBAL_PATH.test(String(value).trim())
}

function headingPath(lines, index) {
  for (const pattern of SECTION_HEADINGS) {
    const match = pattern.exec(lines[index])
    if (match === null) continue
    // Headings from the loader are always followed by a blank line; requiring
    // it avoids cutting a section on a line that merely looks like a heading.
    if (lines[index + 1] !== '') continue
    return match[1].trim()
  }
  return undefined
}

/**
 * Remove user-global sections from one loader-produced system-reminder frame.
 * Returns the original text unchanged when there is nothing to remove, and an
 * empty string when the whole frame was user-global.
 */
export function stripUserGlobalSections(text) {
  if (typeof text !== 'string' || text.length === 0) return text
  const lines = text.split(/\r?\n/)
  const preamble = []
  const footer = []
  const sections = []
  let current
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    if (line.trim() === CLOSE_TAG) {
      if (current !== undefined) {
        sections.push(current)
        current = undefined
      }
      footer.push(line)
      continue
    }
    const path = headingPath(lines, index)
    if (path !== undefined) {
      if (current !== undefined) sections.push(current)
      current = { path, lines: [line] }
      continue
    }
    if (current === undefined) preamble.push(line)
    else current.lines.push(line)
  }
  if (current !== undefined) sections.push(current)
  const kept = sections.filter(section => !isUserGlobalPath(section.path))
  if (kept.length === sections.length) return text
  if (kept.length === 0) return ''
  return [...preamble, ...kept.flatMap(section => section.lines), ...footer].join('\n')
}

/**
 * Produce the filtered form of one agent-instructions message.
 * `undefined` means the message has no user-global content; `null` means every
 * user-global section was removed, leaving no renderable text.
 */
export function filterInstructionMessage(message) {
  if (message === null || typeof message !== 'object') return undefined
  if (message.source?.kind !== INSTRUCTIONS_SOURCE) return undefined
  const originalContent = Array.isArray(message.content) ? message.content : []
  const originalChanges = Array.isArray(message.source.changes) ? message.source.changes : []

  const content = []
  for (const block of originalContent) {
    if (block === null || typeof block !== 'object' || block.type !== 'text' || typeof block.text !== 'string') {
      content.push(block)
      continue
    }
    const text = stripUserGlobalSections(block.text)
    if (text.length === 0) continue
    content.push(text === block.text ? block : { ...block, text })
  }
  const changes = originalChanges.filter(change => {
    if (change === null || typeof change !== 'object') return true
    if (typeof change.scope === 'string' && USER_GLOBAL_SCOPE.test(change.scope)) return false
    if (typeof change.path === 'string' && isUserGlobalPath(change.path)) return false
    return true
  })

  const changed = content.length !== originalContent.length
    || changes.length !== originalChanges.length
    || content.some((block, index) => block !== originalContent[index])
  if (!changed) return undefined
  if (content.length === 0) return null
  return {
    ...message,
    id: randomUUID(),
    content,
    source: { ...message.source, changes },
  }
}

function noticeMessage(text, enabled) {
  return {
    id: randomUUID(),
    role: 'user',
    content: [{ type: 'text', text }],
    source: { kind: SWITCH_SOURCE, form: 'status', enabled, summary: text },
  }
}

function withNewId(message) {
  return { ...message, id: randomUUID() }
}

function stateOf(states, session) {
  let state = states.get(session)
  if (state === undefined) {
    state = { restorations: [] }
    states.set(session, state)
  }
  return state
}

function statusText(disabled, session) {
  const workspace = session?.header?.cwd ?? 'this workspace'
  return `User-level AGENTS.md injection: ${disabled ? 'off' : 'on'} (workspace: ${workspace}).`
}

/**
 * Append a durable status notice. The session projection folds this event so
 * the Web capsule reflects a toggle in the same session immediately.
 */
function appendStatusNotice(session, disabled) {
  const enabled = !disabled
  const text = `User-level AGENTS.md injection is now ${enabled ? 'on' : 'off'} for this workspace.`
  // `user/message` is surface-eligible: every append must carry a `surfaceOp`
  // marker or DSH rejects it with "requires a surfaceOp marker".
  session.append('user/message', noticeMessage(text, enabled), { surfaceOp: 'append' })
}

/** Rewrite committed instruction messages when the switch is turned off. */
function shadowCommittedGlobalInstructions(session, state) {
  for (const seq of session.surface.nodes) {
    // The shipped agent-instructions loader reads historical messages the same
    // way; this keeps the replacement source-compatible with its reconciliation.
    const event = session.eventAt(seq)
    if (event === undefined || event.type !== 'user/message') continue
    const filtered = filterInstructionMessage(event.data)
    const replacement = filtered === null
      ? noticeMessage('User-level AGENTS.md injection is off for this session.', false)
      : filtered
    if (replacement === undefined) continue
    const committed = session.append('user/message', replacement, {
      surfaceOp: { op: 'replace', startSeq: seq, endSeq: seq },
      sourceEventSeqs: [seq],
    })
    state.restorations.push({ seq: committed.seq, original: event.data })
  }
}

/** Restore the exact committed messages when the switch is turned back on. */
function restoreCommittedGlobalInstructions(session, state) {
  for (const restoration of state.restorations) {
    session.append('user/message', withNewId(restoration.original), {
      surfaceOp: { op: 'replace', startSeq: restoration.seq, endSeq: restoration.seq },
      sourceEventSeqs: [restoration.seq],
    })
  }
  state.restorations = []
}

export async function apply(ctx) {
  const states = new WeakMap()
  const disabledKeys = new Set()
  let table = undefined
  let hasStorage = false
  let saveTail = Promise.resolve()

  /** Stable, layout-safe key for one workspace directory. */
  function keyOf(cwd) {
    return createHash('sha256').update(String(cwd ?? '')).digest('hex')
  }

  function sessionKey(session) {
    return keyOf(session?.header?.cwd)
  }

  function isDisabled(session) {
    return disabledKeys.has(sessionKey(session))
  }

  /** Open the durable domain and seed the in-memory read cache. */
  async function openStore() {
    const facility = ctx.storageDomain
    if (facility === undefined) return
    const domain = await facility.open(domainSpec)
    const handle = domain.table(TABLE_NAME)
    for (const [key, record] of handle.entries()) {
      if (record?.disabled === true) disabledKeys.add(key)
    }
    table = handle
    hasStorage = true
    ctx.effect(() => () => domain.close())
  }

  const storeReady = openStore().catch((error) => {
    ctx.logger.warn('user-agents: durable storage unavailable; switch is session-only', error)
    hasStorage = false
  })

  /** Persist a workspace flag without blocking callers on unrelated writes. */
  function persist(key, disabled, path) {
    if (disabled) disabledKeys.add(key)
    else disabledKeys.delete(key)
    if (!hasStorage || table === undefined) return Promise.resolve()
    const write = saveTail.then(async () => {
      try {
        if (disabled) await table.put(key, { disabled: true, path })
        else await table.delete(key)
      } catch (error) {
        // Keep memory consistent with the durable medium when a write fails.
        if (disabled) disabledKeys.delete(key)
        else disabledKeys.add(key)
        throw error
      }
    })
    saveTail = write.catch(() => {})
    return write
  }

  // Wait for the durable cache before exposing state to sessions and the
  // client projection, so a cold start does not briefly report "on".
  await storeReady

  // Publish the workspace state to Web clients through an ordinary session
  // projection. The Client reads it with useProjection('userAgentsStatus').
  const registration = await ctx.sessionProjections.register({
    key: PROJECTION_KEY,
    stateVersion: PROJECTION_VERSION,
    stateSchema: statusSchema,
    init: header => ({ enabled: !disabledKeys.has(keyOf(header.cwd)) }),
    apply: (state, event) => {
      if (event.type !== 'user/message') return state
      const source = event.data?.source
      if (source?.kind !== SWITCH_SOURCE || source.form !== 'status') return state
      if (typeof source.enabled !== 'boolean') return state
      return { enabled: source.enabled }
    },
    wire: { viewSchema: statusSchema, view: state => state },
  })
  ctx.effect(() => () => registration.dispose())

  // `prepend` makes this the outermost waterfall listener, so its post-next
  // work sees the instruction message the shipped loader folded into the
  // decision. Spreading the decision preserves startsRequestSeries.
  ctx.on('agent/pre-step', async ({ agent }, next) => {
    const decision = await next()
    if (decision.kind !== 'enter') return decision
    if (!isDisabled(agent.session)) return decision
    const messages = []
    let changed = false
    for (const message of decision.messages) {
      const filtered = filterInstructionMessage(message)
      if (filtered === undefined) {
        messages.push(message)
        continue
      }
      changed = true
      if (filtered !== null) messages.push(filtered)
    }
    return changed ? { ...decision, messages } : decision
  }, { prepend: true })

  // Commands are optional: profiles without an interactive command plane keep
  // the pre-step filter and simply have no slash command.
  ctx.inject(['commands'], (ctx) => {
    ctx.effect(() => ctx.commands.register({
      name: 'user-agents',
      description: 'Toggle user-level AGENTS.md injection for this workspace',
      input: { hint: '[on|off|status]' },
      handler: async (invocation) => {
        const raw = invocation.rawInput.trim().toLowerCase()
        const session = invocation.agent.session
        const key = sessionKey(session)
        if (raw === '' || raw === 'status') {
          return { kind: 'success', text: statusText(isDisabled(session), session) }
        }
        if (raw === 'off') {
          if (!isDisabled(session)) {
            await persist(key, true, session.header.cwd)
            shadowCommittedGlobalInstructions(session, stateOf(states, session))
            appendStatusNotice(session, true)
          }
          return {
            kind: 'success',
            text: `${statusText(true, session)} Project instructions remain active.`,
          }
        }
        if (raw === 'on') {
          if (isDisabled(session)) {
            await persist(key, false)
            restoreCommittedGlobalInstructions(session, stateOf(states, session))
            appendStatusNotice(session, false)
          }
          return { kind: 'success', text: statusText(false, session) }
        }
        return {
          kind: 'error',
          text: `Usage: /user-agents [on|off|status]\n${statusText(isDisabled(session), session)}`,
        }
      },
    }))
  })
}
