import { useEffect, useMemo, useState } from 'react'
import { X, Link2, Copy, Trash2, Check } from 'lucide-react'
import { api, type DocumentShare, type DocumentShareLink, type SharePermission } from '@/services/api'
// Comments belong to the professor workflow, so "Comment" access is offered only when it is on.
import { professorFeaturesEnabled } from '@/lib/features'

const PERMISSION_LABELS: Record<SharePermission, string> = {
  view: 'View',
  comment: 'Comment',
  edit: 'Edit',
}

interface ShareModalProps {
  documentId: string
  onClose: () => void
}

/** Modal for managing document shares (owner only). */
export default function ShareModal({ documentId, onClose }: ShareModalProps): JSX.Element {
  const [shares, setShares] = useState<DocumentShare[]>([])
  const [email, setEmail] = useState<string>('')
  const [permission, setPermission] = useState<SharePermission>('view')
  const [loading, setLoading] = useState<boolean>(true)
  const [error, setError] = useState<string>('')
  const [busy, setBusy] = useState<boolean>(false)
  const [shareLink, setShareLink] = useState<DocumentShareLink | null>(null)
  const [linkPermission, setLinkPermission] = useState<SharePermission>('view')
  const [linkBusy, setLinkBusy] = useState<boolean>(false)
  const [copied, setCopied] = useState<boolean>(false)
  const [codeCopied, setCodeCopied] = useState<boolean>(false)
  const [linkExpiryOffset, setLinkExpiryOffset] = useState<string>('none')
  const [customExpiryDate, setCustomExpiryDate] = useState<string>(
    new Date(Date.now() + 86400000).toISOString().slice(0, 10),
  )

  /** Load both email shares and the copyable link for this document. */
  const loadAll = async (): Promise<void> => {
    const [list, link] = await Promise.all([
      api.documents.listShares(documentId),
      api.documents.getShareLink(documentId).catch(() => null),
    ])
    setShares(list)
    setShareLink(link)
    if (link?.share_token) {
      setLinkPermission(link.share_permission)
      if (!link.share_expires_at) {
        setLinkExpiryOffset('none')
      } else {
        const days = Math.round((new Date(link.share_expires_at).getTime() - Date.now()) / 86400000)
        const mapped = days === 1 ? '1' : days === 7 ? '7' : days === 30 ? '30' : 'custom'
        setLinkExpiryOffset(days <= 0 ? 'none' : mapped)
        if (mapped === 'custom') setCustomExpiryDate(link.share_expires_at.slice(0, 10))
      }
    }
  }

  useEffect(() => {
    setLoading(true)
    loadAll()
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load shares'))
      .finally(() => setLoading(false))
  }, [documentId])

  async function handleAddShare(): Promise<void> {
    const target = email.trim().toLowerCase()
    if (!target) return
    if (shares.some((s) => (s.collaborator_email ?? s.pending_email ?? '').toLowerCase() === target)) {
      setError('That email is already on this document')
      return
    }
    setBusy(true)
    setError('')
    try {
      const created = await api.documents.share(documentId, target, permission)
      setShares((prev) => [...prev, created])
      setEmail('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to share document')
    } finally {
      setBusy(false)
    }
  }

  async function handleUpdatePermission(shareId: string, next: SharePermission): Promise<void> {
    setError('')
    try {
      await api.documents.updateShare(documentId, shareId, next)
      setShares((prev) => prev.map((s) => (s.share_id === shareId ? { ...s, permission: next } : s)))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update permission')
    }
  }

  async function handleRemoveShare(shareId: string): Promise<void> {
    if (!window.confirm('Remove this collaborator?')) return
    setError('')
    try {
      await api.documents.removeShare(documentId, shareId)
      setShares((prev) => prev.filter((s) => s.share_id !== shareId))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove share')
    }
  }

  /** Generate or replace the copyable share link. */
  async function handleCreateLink(): Promise<void> {
    setLinkBusy(true)
    setError('')
    try {
      const link = await api.documents.createShareLink(documentId, linkPermission, buildExpiryIso())
      setShareLink(link)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create share link')
    } finally {
      setLinkBusy(false)
    }
  }

  /** Generate a new short code; an existing link stays as it is, and the old code stops working. */
  async function handleGenerateCode(): Promise<void> {
    setLinkBusy(true)
    setError('')
    try {
      const link = await api.documents.generateShareCode(documentId, linkPermission, buildExpiryIso())
      setShareLink(link)
      if (!link.share_code) setError('Share codes are not available yet. The share link was created instead.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate a share code')
    } finally {
      setLinkBusy(false)
    }
  }

  /** Disable the copyable share link. */
  async function handleRevokeLink(): Promise<void> {
    setLinkBusy(true)
    setError('')
    try {
      await api.documents.revokeShareLink(documentId)
      setShareLink({ share_token: null, share_permission: linkPermission, share_expires_at: null, share_code: null })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke share link')
    } finally {
      setLinkBusy(false)
    }
  }

  /** Persist permission/expiry changes without minting a new token. */
  async function persistLinkMeta(nextPermission: SharePermission, nextExpiresAt: string | null): Promise<void> {
    setLinkBusy(true)
    setError('')
    try {
      const link = await api.documents.updateShareLink(documentId, nextPermission, nextExpiresAt)
      setShareLink(link)
      setLinkPermission(link.share_permission)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update share link')
    } finally {
      setLinkBusy(false)
    }
  }

  /** Compute the expiry ISO string for the current picker state. */
  function buildExpiryIso(offset: string = linkExpiryOffset, date: string = customExpiryDate): string | null {
    if (offset === 'none') return null
    if (offset === 'custom') {
      if (!date) return null
      return new Date(`${date}T23:59:59`).toISOString()
    }
    const days = Number(offset)
    if (!Number.isFinite(days) || days <= 0) return null
    return new Date(Date.now() + days * 86400000).toISOString()
  }

  const expiryLabel = useMemo(() => {
    if (!shareLink?.share_expires_at) return null
    const at = new Date(shareLink.share_expires_at).getTime()
    if (at <= Date.now()) return 'expired'
    return new Date(at).toLocaleString()
  }, [shareLink?.share_expires_at])

  async function handlePermissionChange(next: SharePermission): Promise<void> {
    setLinkPermission(next)
    if (shareLink?.share_token) await persistLinkMeta(next, buildExpiryIso())
  }

  async function handleExpiryChange(next: string): Promise<void> {
    setLinkExpiryOffset(next)
    if (shareLink?.share_token) await persistLinkMeta(linkPermission, buildExpiryIso(next))
  }

  async function handleCustomDateChange(date: string): Promise<void> {
    setCustomExpiryDate(date)
    if (shareLink?.share_token) await persistLinkMeta(linkPermission, buildExpiryIso('custom', date))
  }

  /** Build the full share URL and copy it to the clipboard. */
  async function handleCopyLink(): Promise<void> {
    if (!shareLink?.share_token) return
    const url = `${window.location.origin}/document/${documentId}?share=${shareLink.share_token}`
    await navigator.clipboard.writeText(url)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1600)
  }

  /** The share code as people type it: K7M2-QX9P. */
  const displayCode = shareLink?.share_code ? `${shareLink.share_code.slice(0, 4)}-${shareLink.share_code.slice(4)}` : null

  /** Copy the short share code to the clipboard. */
  async function handleCopyCode(): Promise<void> {
    if (!displayCode) return
    await navigator.clipboard.writeText(displayCode)
    setCodeCopied(true)
    window.setTimeout(() => setCodeCopied(false), 1600)
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 300,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(0,0,0,0.4)',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        style={{
          width: 'min(440px, 92vw)',
          maxHeight: '80vh',
          overflowY: 'auto',
          backgroundColor: 'var(--card)',
          borderRadius: '0.875rem',
          padding: '1.25rem',
          boxShadow: 'var(--border-shadow) 0px 0px 0px 1px, rgba(0,0,0,0.2) 0px 12px 36px',
          fontFamily: 'inherit',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
          <h3 style={{ margin: 0, fontSize: '1.0625rem', fontWeight: 600, color: 'var(--foreground)' }}>
            Share document
          </h3>
          <button
            onClick={onClose}
            title="Close"
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--muted-foreground)' }}
          >
            <X style={{ width: '18px', height: '18px' }} />
          </button>
        </div>

        {error && (
          <div style={{ marginBottom: '0.75rem', padding: '0.5rem 0.75rem', borderRadius: '0.5rem', backgroundColor: 'color-mix(in srgb, var(--destructive) 10%, transparent)', color: 'var(--destructive)', fontSize: '0.8125rem' }}>
            {error}
          </div>
        )}

        {/* Copyable share link */}
        <div
          style={{
            marginBottom: '1rem',
            padding: '0.75rem',
            borderRadius: '0.625rem',
            backgroundColor: 'var(--secondary)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
            <Link2 style={{ width: '14px', height: '14px', color: 'var(--foreground)' }} />
            <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--foreground)' }}>
              Share via link
            </span>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <input
              type="text"
              readOnly
              value={shareLink?.share_token ? `${window.location.origin}/document/${documentId}?share=${shareLink.share_token}` : 'No link created yet'}
              onFocus={(e) => e.target.select()}
              style={{
                flex: 1,
                minWidth: 0,
                padding: '0.5rem 0.625rem',
                borderRadius: '0.5rem',
                border: 'none',
                boxShadow: '0 0 0 1px var(--border-shadow)',
                backgroundColor: 'var(--background)',
                color: 'var(--muted-foreground)',
                fontFamily: 'inherit',
                fontSize: '0.75rem',
              }}
            />
            {shareLink?.share_token ? (
              <>
                <button
                  onClick={() => { void handleCopyLink() }}
                  title="Copy link"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                    padding: '0.45rem 0.625rem',
                    borderRadius: '0.5rem',
                    border: 'none',
                    backgroundColor: 'var(--primary)',
                    color: 'var(--primary-foreground)',
                    fontSize: '0.75rem',
                    fontWeight: 500,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    flexShrink: 0,
                  }}
                >
                  {copied ? <Check style={{ width: '12px', height: '12px' }} /> : <Copy style={{ width: '12px', height: '12px' }} />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button
                  onClick={() => { void handleRevokeLink() }}
                  disabled={linkBusy}
                  title="Disable link"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '30px',
                    height: '30px',
                    borderRadius: '0.5rem',
                    border: 'none',
                    backgroundColor: 'transparent',
                    color: 'var(--muted-foreground)',
                    cursor: linkBusy ? 'not-allowed' : 'pointer',
                    fontFamily: 'inherit',
                    flexShrink: 0,
                  }}
                >
                  <Trash2 style={{ width: '14px', height: '14px' }} />
                </button>
              </>
            ) : (
              <button
                onClick={() => { void handleCreateLink() }}
                disabled={linkBusy}
                style={{
                  padding: '0.45rem 0.625rem',
                  borderRadius: '0.5rem',
                  border: 'none',
                  backgroundColor: 'var(--primary)',
                  color: 'var(--primary-foreground)',
                  fontSize: '0.75rem',
                  fontWeight: 500,
                  cursor: linkBusy ? 'not-allowed' : 'pointer',
                  opacity: linkBusy ? 0.6 : 1,
                  fontFamily: 'inherit',
                  flexShrink: 0,
                }}
              >
                Create link
              </button>
            )}
          </div>

          {/* Short code: the same access as the link, easy to read out or type */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.625rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--muted-foreground)' }}>
              {displayCode ? 'Or share this code:' : 'Or let people join with a short code:'}
            </span>
            {displayCode && (
              <>
                <code style={{ fontSize: '0.875rem', fontWeight: 700, letterSpacing: '0.08em', color: 'var(--foreground)' }}>{displayCode}</code>
                <button
                  type="button"
                  onClick={() => { void handleCopyCode() }}
                  title="Copy code"
                  aria-label="Copy share code"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', padding: '0.25rem 0.5rem', borderRadius: '0.375rem', border: 'none', boxShadow: '0 0 0 1px var(--border-shadow)', backgroundColor: 'var(--background)', color: 'var(--foreground)', fontSize: '0.6875rem', fontWeight: 500, cursor: 'pointer', fontFamily: 'inherit' }}
                >
                  {codeCopied ? <Check style={{ width: '11px', height: '11px' }} /> : <Copy style={{ width: '11px', height: '11px' }} />}
                  {codeCopied ? 'Copied' : 'Copy'}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => { void handleGenerateCode() }}
              disabled={linkBusy}
              title={displayCode ? 'Replace this code; the old one stops working' : 'Generate a short code others can enter to join'}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', padding: '0.25rem 0.5rem', borderRadius: '0.375rem', border: 'none', boxShadow: '0 0 0 1px var(--border-shadow)', backgroundColor: displayCode ? 'var(--background)' : 'var(--primary)', color: displayCode ? 'var(--foreground)' : 'var(--primary-foreground)', fontSize: '0.6875rem', fontWeight: 500, cursor: linkBusy ? 'not-allowed' : 'pointer', opacity: linkBusy ? 0.6 : 1, fontFamily: 'inherit' }}
            >
              {displayCode ? 'New code' : 'Generate code'}
            </button>
          </div>
          {!displayCode && (
            <p style={{ margin: '0.25rem 0 0', fontSize: '0.6875rem', color: 'var(--muted-foreground)' }}>
              People type the code under Shared with me → Enter code. It gives the same access as the link above.
            </p>
          )}

          {/* Persistent link settings — permission + expiry, applied without re-minting */}
          <div style={{ display: 'flex', gap: '0.375rem', alignItems: 'center', marginTop: '0.5rem', flexWrap: 'wrap' }}>
            <select
              value={linkPermission}
              onChange={(e) => { void handlePermissionChange(e.target.value as SharePermission) }}
              disabled={linkBusy}
              style={{
                padding: '0.375rem 0.25rem',
                borderRadius: '0.375rem',
                border: 'none',
                boxShadow: '0 0 0 1px var(--border-shadow)',
                backgroundColor: 'var(--background)',
                color: 'var(--foreground)',
                fontFamily: 'inherit',
                fontSize: '0.75rem',
              }}
            >
              <option value="view">{PERMISSION_LABELS.view}</option>
              {(professorFeaturesEnabled || linkPermission === 'comment') && <option value="comment">{PERMISSION_LABELS.comment}</option>}
              <option value="edit">{PERMISSION_LABELS.edit}</option>
            </select>
            <select
              value={linkExpiryOffset}
              onChange={(e) => { void handleExpiryChange(e.target.value) }}
              disabled={linkBusy}
              style={{
                padding: '0.375rem 0.25rem',
                borderRadius: '0.375rem',
                border: 'none',
                boxShadow: '0 0 0 1px var(--border-shadow)',
                backgroundColor: 'var(--background)',
                color: 'var(--foreground)',
                fontFamily: 'inherit',
                fontSize: '0.75rem',
              }}
            >
              <option value="none">No expiry</option>
              <option value="1">Expires in 1 day</option>
              <option value="7">Expires in 7 days</option>
              <option value="30">Expires in 30 days</option>
              <option value="custom">Custom date</option>
            </select>
            {linkExpiryOffset === 'custom' && (
              <input
                type="date"
                value={customExpiryDate}
                onChange={(e) => { void handleCustomDateChange(e.target.value) }}
                disabled={linkBusy}
                style={{
                  padding: '0.375rem 0.25rem',
                  borderRadius: '0.375rem',
                  border: 'none',
                  boxShadow: '0 0 0 1px var(--border-shadow)',
                  backgroundColor: 'var(--background)',
                  color: 'var(--foreground)',
                  fontFamily: 'inherit',
                  fontSize: '0.75rem',
                }}
              />
            )}
          </div>
          <div style={{ fontSize: '0.6875rem', color: 'var(--muted-foreground)', marginTop: '0.375rem' }}>
            Anyone with the link can open the document (requires login).
            {shareLink?.share_token && expiryLabel && (
              expiryLabel === 'expired'
                ? <span style={{ color: 'var(--destructive)' }}> This link has expired.</span>
                : <span> Expires {expiryLabel}.</span>
            )}
          </div>
        </div>

        {/* Add collaborator */}
        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Collaborator email"
            style={{
              flex: 1,
              minWidth: 0,
              padding: '0.5rem 0.625rem',
              borderRadius: '0.5rem',
              border: 'none',
              boxShadow: '0 0 0 1px var(--border-shadow)',
              backgroundColor: 'var(--background)',
              color: 'var(--foreground)',
              fontFamily: 'inherit',
              fontSize: '0.8125rem',
            }}
          />
          <select
            value={permission}
            onChange={(e) => setPermission(e.target.value as SharePermission)}
            style={{
              padding: '0.5rem 0.375rem',
              borderRadius: '0.5rem',
              border: 'none',
              boxShadow: '0 0 0 1px var(--border-shadow)',
              backgroundColor: 'var(--background)',
              color: 'var(--foreground)',
              fontFamily: 'inherit',
              fontSize: '0.8125rem',
            }}
          >
            <option value="view">View</option>
            {professorFeaturesEnabled && <option value="comment">Comment</option>}
            <option value="edit">Edit</option>
          </select>
          <button
            onClick={() => { void handleAddShare() }}
            disabled={busy || !email.trim()}
            style={{
              padding: '0.5rem 0.875rem',
              borderRadius: '0.5rem',
              border: 'none',
              backgroundColor: 'var(--primary)',
              color: 'var(--primary-foreground)',
              fontSize: '0.8125rem',
              fontWeight: 600,
              cursor: busy || !email.trim() ? 'not-allowed' : 'pointer',
              opacity: busy || !email.trim() ? 0.6 : 1,
              fontFamily: 'inherit',
            }}
          >
            Share
          </button>
        </div>

        {/* Existing shares */}
        {loading ? (
          <p style={{ fontSize: '0.8125rem', color: 'var(--muted-foreground)' }}>Loading…</p>
        ) : shares.length === 0 ? (
          <p style={{ fontSize: '0.8125rem', color: 'var(--muted-foreground)' }}>
            Nobody has access yet. Add an email above to share this document.
          </p>
        ) : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {shares.map((s) => (
              <li
                key={s.share_id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.5rem',
                  padding: '0.5rem 0.625rem',
                  borderRadius: '0.5rem',
                  backgroundColor: 'var(--secondary)',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.8125rem', fontWeight: 500, color: 'var(--foreground)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {s.collaborator_display_name && s.collaborator_email
                      ? `${s.collaborator_display_name} (${s.collaborator_email})`
                      : s.collaborator_email ?? s.pending_email ?? `User ${s.shared_with?.slice(0, 8)}`}
                  </div>
                  {s.pending_email && (
                    <div style={{ fontSize: '0.6875rem', color: 'var(--muted-foreground)' }}>
                      Pending — will activate once that email registers
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', flexShrink: 0 }}>
                  <select
                    value={s.permission}
                    onChange={(e) => { void handleUpdatePermission(s.share_id, e.target.value as SharePermission) }}
                    title="Change permission"
                    style={{
                      padding: '0.25rem 0.25rem',
                      borderRadius: '0.375rem',
                      border: 'none',
                      boxShadow: '0 0 0 1px var(--border-shadow)',
                      backgroundColor: 'var(--primary-light, var(--card))',
                      color: 'var(--foreground)',
                      fontFamily: 'inherit',
                      fontSize: '0.75rem',
                    }}
                  >
                    <option value="view">{PERMISSION_LABELS.view}</option>
                    {(professorFeaturesEnabled || s.permission === 'comment') && <option value="comment">{PERMISSION_LABELS.comment}</option>}
                    <option value="edit">{PERMISSION_LABELS.edit}</option>
                  </select>
                  <button
                    onClick={() => { void handleRemoveShare(s.share_id) }}
                    title="Remove access"
                    style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--muted-foreground)' }}
                  >
                    <X style={{ width: '16px', height: '16px' }} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}