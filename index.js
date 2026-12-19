/**
 * dsh-delete-session — Host half.
 *
 * Exposes one owner-only Fetch route on the shared /api channel that
 * permanently deletes a session: its durable log artifact, its workspace
 * membership, and its pin. The session is archived first so the shipped
 * archived-session gate blocks any live instance from starting new turns
 * during and after the removal; it stays in the archive set afterwards so an
 * open tab of that session behaves exactly like an archived one instead of
 * writing into a deleted log. Running work refuses the deletion.
 */

import { rm } from 'node:fs/promises'
import { basename, dirname } from 'node:path'

/** Services the deletion needs; the plugin stays inactive without them. */
export const inject = ['connection', 'workspaceRegistry', 'sessionPersistence']

const ROUTE = '/api/dsh-delete-session'

/**
 * Encode one string as the single safe path segment the JSONL session
 * backend uses for a session directory. Copied from
 * `@deepseek-ai/dsh-session-persistence-jsonl/src/format.ts` (`encodeSegment`);
 * used here only to verify that a reported artifact path really belongs to
 * the session being deleted.
 */
function encodeSegment(raw) {
  if (raw.length === 0) throw new Error('cannot encode an empty path segment')
  if (raw === '.') return '~002E'
  if (raw === '..') return '~002E~002E'
  let out = ''
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i)
    const ch = String.fromCharCode(code)
    if (ch !== '~' && /^[A-Za-z0-9._-]$/.test(ch)) out += ch
    else out += '~' + code.toString(16).toUpperCase().padStart(4, '0')
  }
  return out
}

function failure(code, message) {
  const error = new Error(message)
  error.code = code
  return error
}

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

/**
 * Permanently delete one session.
 * @param ctx - Host context.
 * @param sessionId - Session to delete.
 * @returns outcome with whether a durable artifact was removed.
 */
async function deleteSession(ctx, sessionId) {
  // 1. Refuse while anything still runs for the session. Checked explicitly
  //    because the registry's archive short-circuits for already-archived ids.
  const activity = await ctx.waterfall(
    'workspace/session-activity', { sessionId }, () => Promise.resolve([]),
  )
  if (activity.length > 0) throw failure('active', `session "${sessionId}" is active`)

  // 2. Archive first: validates existence, and the archived-session gate blocks
  //    new turns for any live instance from here on. The id stays archived.
  try {
    await ctx.workspaceRegistry.archiveSession(sessionId)
  } catch (error) {
    if (error?.name === 'WorkspaceActiveSessionError') {
      throw failure('active', `session "${sessionId}" became active during deletion`)
    }
    if (error?.name === 'WorkspaceUnknownSessionError') {
      // Live store and persistence hold no such session; only membership
      // cleanup below remains.
    } else {
      throw error
    }
  }

  // 3. Remove the durable artifact while the gate holds.
  const snapshot = await ctx.sessionPersistence.stat(sessionId)
  const location = snapshot?.location
  if (location !== undefined) {
    if (location.kind !== 'jsonl') {
      throw failure('storage-unknown', `unrecognized session storage kind "${location.kind}"`)
    }
    const sessionDir = dirname(location.path)
    if (basename(sessionDir) !== encodeSegment(sessionId)) {
      throw failure('storage-unknown', `storage path does not match session "${sessionId}"`)
    }
    await rm(sessionDir, { recursive: true, force: true })
  }

  // 4. Drop workspace membership and the pin. The archive marker is kept so the
  //    shipped gate keeps blocking an open tab of the deleted session.
  for (const workspace of ctx.workspaceRegistry.list()) {
    if (workspace.sessionIds.includes(sessionId)) await workspace.detachSession(sessionId)
  }
  await ctx.workspaceRegistry.unpinSession(sessionId)

  // 5. Tell the Clients to drop the row now. This DSH version keeps Agents
  //    resident for the whole process, so a session that was live stays in the
  //    Host registry until restart; this forwarded event removes its sidebar
  //    row immediately (a reconnect may re-list it until the app restarts).
  ctx.emit('api-session/removed', sessionId)

  return { sessionId, removed: location !== undefined }
}

/**
 * @param ctx - Host context.
 * @returns disposer removing the route registration.
 */
export function apply(ctx) {
  const dispose = ctx.connection.fetch.register({
    path: ROUTE,
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      let payload = null
      try {
        payload = await request.json()
      } catch {
        return json(400, { ok: false, code: 'bad-request' })
      }
      const sessionId = payload?.sessionId
      if (typeof sessionId !== 'string' || sessionId.length === 0) {
        return json(400, { ok: false, code: 'bad-request' })
      }
      try {
        const outcome = await deleteSession(ctx, sessionId)
        return json(200, { ok: true, ...outcome })
      } catch (error) {
        ctx.logger?.warn(
          `dsh-delete-session: failed to delete session "${sessionId}": ${String(error?.stack ?? error)}`,
        )
        const code = typeof error?.code === 'string' ? error.code : 'unknown'
        return json(500, { ok: false, code })
      }
    },
  })
  return ctx.effect(() => dispose, 'dsh-delete-session: api route')
}
