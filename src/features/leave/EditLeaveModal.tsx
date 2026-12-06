import { useState } from 'react'
import {
  DURATION_FACTOR,
  DURATION_LABEL,
  useEditLeave,
  useLeaveTypes,
  type LeaveDuration,
  type LeaveRequestRow,
} from './hooks'
import { useToast } from '@/components/ui/toast-context'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Label } from '@/components/ui/Label'
import { Select } from '@/components/ui/Select'
import { Textarea } from '@/components/ui/Textarea'

/**
 * Edit a leave request: type (e.g. Paid → Unpaid), dates, duration, reason.
 * An approved request needs a remark; its leave balances follow the change.
 */
export function EditLeaveModal({
  request,
  onClose,
}: {
  request: LeaveRequestRow
  onClose: () => void
}) {
  const { data: types = [] } = useLeaveTypes()
  const edit = useEditLeave()
  const toast = useToast()
  const [leaveTypeId, setLeaveTypeId] = useState(request.leave_type_id)
  const [startDate, setStartDate] = useState(request.start_date)
  const [endDate, setEndDate] = useState(request.end_date)
  const [duration, setDuration] = useState<LeaveDuration>(
    (request.duration as LeaveDuration) ?? 'full_day',
  )
  const [reason, setReason] = useState(request.reason ?? '')
  const [remarks, setRemarks] = useState('')
  const approved = request.status === 'approved'
  const span =
    startDate && endDate && endDate >= startDate
      ? Math.round((Date.parse(endDate) - Date.parse(startDate)) / 86_400_000) + 1
      : 0
  const days = span * DURATION_FACTOR[duration]

  return (
    <Modal open onClose={onClose} title="Edit leave" testid="edit-leave-modal">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          edit.mutate(
            {
              id: request.id,
              leaveTypeId,
              startDate,
              endDate,
              duration,
              reason,
              remarks: remarks.trim() || undefined,
            },
            {
              onSuccess: () => {
                toast.success('Leave updated')
                onClose()
              },
              onError: (err) => toast.error('Could not update', (err as Error).message),
            },
          )
        }}
      >
        {request.requester && (
          <p className="text-sm text-slate-600">
            {request.requester.full_name || request.requester.email} · currently{' '}
            <span className="font-medium">{request.leave_type?.name}</span> ({request.status})
          </p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="el-type">Type</Label>
            <Select
              id="el-type"
              data-testid="edit-leave-type"
              value={leaveTypeId}
              onChange={(e) => setLeaveTypeId(e.target.value)}
            >
              {types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="el-duration">Duration</Label>
            <Select
              id="el-duration"
              data-testid="edit-leave-duration"
              value={duration}
              onChange={(e) => setDuration(e.target.value as LeaveDuration)}
            >
              {(Object.keys(DURATION_LABEL) as LeaveDuration[]).map((d) => (
                <option key={d} value={d}>
                  {DURATION_LABEL[d]}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="el-start">From</Label>
            <Input
              id="el-start"
              data-testid="edit-leave-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              required
            />
          </div>
          <div>
            <Label htmlFor="el-end">To</Label>
            <Input
              id="el-end"
              data-testid="edit-leave-end"
              type="date"
              value={endDate}
              min={startDate}
              onChange={(e) => setEndDate(e.target.value)}
              required
            />
          </div>
        </div>
        {days > 0 && (
          <p className="text-xs text-slate-500">
            Counts as <span className="font-semibold text-slate-700">{days}</span> day(s).
            {approved && ' The leave balances are updated to match.'}
          </p>
        )}
        <div>
          <Label htmlFor="el-reason">Reason</Label>
          <Textarea
            id="el-reason"
            data-testid="edit-leave-reason"
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        {approved && (
          <div>
            <Label htmlFor="el-remarks">Why is this approved leave changing?</Label>
            <Textarea
              id="el-remarks"
              data-testid="edit-leave-remarks"
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              required
            />
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" data-testid="save-leave-edit" loading={edit.isPending} disabled={!days}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  )
}
