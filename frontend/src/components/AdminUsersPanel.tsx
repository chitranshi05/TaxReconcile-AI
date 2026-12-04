import { useEffect, useState } from 'react'
import { listManagedUsers, updateUserActivation, type ManagedUser } from '../services/auth'

interface AdminUsersPanelProps {
  currentUserId: string
}

export function AdminUsersPanel({ currentUserId }: AdminUsersPanelProps) {
  const [users, setUsers] = useState<ManagedUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [updatingId, setUpdatingId] = useState<string | null>(null)

  function loadUsers() {
    setLoading(true)
    setError('')
    listManagedUsers()
      .then((res) => setUsers(res))
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Unable to load user directory.')
      })
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadUsers()
  }, [])

  async function handleToggle(targetUser: ManagedUser) {
    setUpdatingId(targetUser.id)
    setError('')
    try {
      const updated = await updateUserActivation(targetUser.id, !targetUser.is_active)
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)))
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update user activation.')
    } finally {
      setUpdatingId(null)
    }
  }

  return (
    <div className="paper-panel" style={{ marginTop: '20px' }}>
      <div className="panel-header">
        <div className="panel-title-group">
          <h2 className="panel-title">Administrator User Access Control</h2>
          <span className="panel-subtitle">Manage auditor accounts and activation status</span>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={loadUsers} disabled={loading}>
          Refresh Directory
        </button>
      </div>

      {error && (
        <div
          style={{
            padding: '10px 12px',
            backgroundColor: 'var(--semantic-error-bg)',
            border: '1px solid var(--semantic-error-border)',
            color: 'var(--semantic-error)',
            borderRadius: 'var(--radius-sm)',
            fontSize: '12px',
            marginBottom: '12px',
          }}
        >
          {error}
        </div>
      )}

      <div className="table-container">
        <table className="ledger-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Status</th>
              <th>Created</th>
              <th style={{ textAlign: 'right' }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: '24px' }}>
                  Loading user directory…
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: '24px' }}>
                  No users found.
                </td>
              </tr>
            ) : (
              users.map((u) => {
                const isSelf = u.id === currentUserId
                const isUpdating = updatingId === u.id
                return (
                  <tr key={u.id}>
                    <td style={{ fontWeight: 500 }}>
                      {u.name} {isSelf && <span className="format-pill">You</span>}
                    </td>
                    <td className="mono-cell">{u.email}</td>
                    <td>
                      <span className="format-pill">{u.role}</span>
                    </td>
                    <td>
                      <span className={`status-badge ${u.is_active ? 'processed' : 'failed'}`}>
                        {u.is_active ? 'ACTIVE' : 'INACTIVE'}
                      </span>
                    </td>
                    <td className="mono-cell">
                      {u.created_at ? new Date(u.created_at).toLocaleDateString('en-GB') : '—'}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className={`btn btn-sm ${u.is_active ? 'btn-secondary' : 'btn-primary'}`}
                        disabled={isUpdating || (isSelf && u.is_active)}
                        title={isSelf && u.is_active ? 'Administrators cannot deactivate themselves' : ''}
                        onClick={() => handleToggle(u)}
                      >
                        {isUpdating ? 'Updating…' : u.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
