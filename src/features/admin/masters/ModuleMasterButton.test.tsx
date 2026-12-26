import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { ModuleMasterButton } from './ModuleMasterButton'

const { hasPermission, mutate } = vi.hoisted(() => ({ hasPermission: vi.fn(), mutate: vi.fn() }))
vi.mock('@/features/rbac/profile-context', () => ({ useProfile: () => ({ hasPermission }) }))
vi.mock('@/components/ui/toast-context', () => ({ useToast: () => ({ error: vi.fn() }) }))
vi.mock('./hooks', () => ({
  useMasterItems: () => ({
    data: [{ id: '1', name: 'Existing', code: 'stable', sort_order: 2, is_active: true }],
  }),
  useSaveMasterItem: () => ({ mutate }),
}))

beforeEach(() => vi.clearAllMocks())
it.each([
  ['asset_conditions', 'assets.manage', 'Condition Master'],
  ['recruitment_sources', 'recruitment.manage', 'Source Master'],
] as const)(
  'lets a module manager create and rename entries in %s',
  async (kind, permission, label) => {
    hasPermission.mockImplementation((key) => key === permission)
    const user = userEvent.setup()
    render(<ModuleMasterButton kind={kind} />)
    await user.click(screen.getByRole('button', { name: label }))
    const input = screen.getByRole('textbox', { name: 'Name' })
    await user.type(input, 'New entry')
    await user.click(screen.getByRole('button', { name: 'Add' }))
    expect(mutate).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'New entry' }),
      expect.anything(),
    )
    await user.click(screen.getByRole('button', { name: 'Edit Existing' }))
    await user.clear(input)
    await user.type(input, 'Renamed')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(mutate).toHaveBeenLastCalledWith(
      expect.objectContaining({ name: 'Renamed', code: 'stable', id: '1', sort_order: 2 }),
      expect.anything(),
    )
  },
)
it('hides both master buttons for viewers', () => {
  hasPermission.mockReturnValue(false)
  render(
    <>
      <ModuleMasterButton kind="asset_conditions" />
      <ModuleMasterButton kind="recruitment_sources" />
    </>,
  )
  expect(screen.queryByRole('button')).toBeNull()
})
